import {createServerFn} from "@tanstack/react-start";
import {z} from "zod";
import {requireSupabaseAuth} from "@/integrations/supabase/auth-middleware";

type Draft={id:string;title:string;prize:string;description:string;opens_at:string;closes_at:string;draw_at:string;regulation:string;status:"draft"|"published"|"cancelled";created_at:string;cover_image:string;confirmed_count:number};
const database="a4cc41c6-2f67-4eab-8217-4ca889b108e6";
async function requireAdmin(context:{userId:string;supabase:any}){
 const {data,error}=await context.supabase.rpc("has_role",{_user_id:context.userId,_role:"admin"});
 if(error||data!==true)throw new Error("Acesso exclusivo da administração.");
}
async function d1<T>(sql:string,params:string[]=[]):Promise<T[]>{
 const account=process.env.CLOUDFLARE_ACCOUNT_ID;
 // Dedicated scoped D1 token is preferred. Reuse existing server credential only if configured.
 const token=process.env.SORTEIOS_D1_TOKEN||process.env.CLOUDFLARE_API_TOKEN;
 if(!account||!token)throw new Error("Conexão do módulo de sorteios ainda não configurada.");
 const r=await fetch("https://api.cloudflare.com/client/v4/accounts/"+encodeURIComponent(account)+"/d1/database/"+database+"/query",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({sql,params}),signal:AbortSignal.timeout(10000)});
 const body=await r.json().catch(()=>null);
 if(!r.ok||body?.success!==true||body?.result?.[0]?.success!==true)throw new Error("Não foi possível acessar o banco dos sorteios.");
 return body.result[0].results as T[];
}
const fields="id,title,prize,description,opens_at,closes_at,draw_at,regulation,status,created_at,cover_image";
export const getRaffleAdminAccess=createServerFn({method:"GET"}).middleware([requireSupabaseAuth]).handler(async({context})=>{
 const {data,error}=await context.supabase.rpc("has_role",{_user_id:context.userId,_role:"admin"});
 if(error)throw new Error("Não foi possível verificar a permissão.");
 return {admin:data===true};
});
export const listRaffleDrafts=createServerFn({method:"GET"}).middleware([requireSupabaseAuth]).handler(async({context})=>{
 await requireAdmin(context);
 return d1<Draft>("SELECT d.id,d.title,d.prize,d.description,d.opens_at,d.closes_at,d.draw_at,d.regulation,d.cover_image,d.created_at,CASE WHEN p.cancelled_at IS NOT NULL THEN 'cancelled' WHEN p.draft_id IS NOT NULL THEN 'published' ELSE 'draft' END AS status,(SELECT count(*) FROM raffle_confirmations e WHERE e.draft_id=d.id) AS confirmed_count FROM raffle_drafts d LEFT JOIN raffle_publications p ON p.draft_id=d.id ORDER BY d.created_at DESC LIMIT 30");
});
const draftSchema=z.object({title:z.string().trim().min(3).max(120),prize:z.string().trim().min(3).max(200),description:z.string().trim().max(2000),opensAt:z.string().datetime(),closesAt:z.string().datetime(),drawAt:z.string().datetime(),regulation:z.string().trim().min(10).max(10000),coverImage:z.string().max(180000).refine(v=>v===""||/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(v),"Capa inválida").default("")}).refine(d=>Date.parse(d.opensAt)<Date.parse(d.closesAt)&&Date.parse(d.closesAt)<=Date.parse(d.drawAt),{message:"Confira a ordem das datas."});
export const createRaffleDraft=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator((input)=>draftSchema.parse(input)).handler(async({context,data})=>{
 await requireAdmin(context);
 const id=crypto.randomUUID();
 const rows=await d1<Draft>("INSERT INTO raffle_drafts(id,title,prize,description,opens_at,closes_at,draw_at,regulation,created_by,cover_image) VALUES(?,?,?,?,?,?,?,?,?,?) RETURNING "+fields,[id,data.title,data.prize,data.description,new Date(data.opensAt).toISOString(),new Date(data.closesAt).toISOString(),new Date(data.drawAt).toISOString(),data.regulation,context.userId,data.coverImage]);
 if(rows.length!==1)throw new Error("Não foi possível salvar o rascunho.");
 return rows[0];
});

type OpenRaffle={id:string;title:string;prize:string;description:string;opens_at:string;closes_at:string;draw_at:string;cover_image:string;regulation:string;confirmed:number;confirmed_count:number};
async function checkRaffleEligibility(context:{userId:string;supabase:any}){
 const db=context.supabase,id=context.userId;
 const [s,p,w,r,sr]=await Promise.all([
  db.from("subscriptions").select("plan,status,expires_at").eq("user_id",id).maybeSingle(),
  db.from("profiles").select("is_reseller,credits").eq("id",id).maybeSingle(),
  db.from("reseller_wallet").select("credits").eq("reseller_id",id).maybeSingle(),
  db.rpc("has_role",{_user_id:id,_role:"reseller"}),
  db.rpc("has_role",{_user_id:id,_role:"sub_reseller"})
 ]);
 if([s,p,w,r,sr].some(x=>x.error))throw Error("Não foi possível verificar sua elegibilidade.");
 const paid=s.data?.status==="active"&&["monthly","quarterly","yearly","basic","reseller"].includes(s.data.plan)&&Date.parse(s.data.expires_at)>Date.now();
 const reseller=p.data?.is_reseller===true||r.data===true||sr.data===true;
 const credits=Math.max(Number(p.data?.credits||0),Number(w.data?.credits||0));
 return paid||(reseller&&Number.isFinite(credits)&&credits>0);
}
const openCondition="a.cancelled_at IS NULL AND julianday(a.published_at)<=julianday('now') AND julianday(d.opens_at)<=julianday('now') AND julianday('now')<julianday(d.closes_at)";
export const listOpenRaffles=createServerFn({method:"GET"}).middleware([requireSupabaseAuth]).handler(async({context})=>{
 const eligible=await checkRaffleEligibility(context);
 const campaigns=await d1<OpenRaffle>("SELECT d.id,d.title,d.prize,d.description,d.opens_at,d.closes_at,d.draw_at,d.cover_image,d.regulation,EXISTS(SELECT 1 FROM raffle_confirmations e WHERE e.draft_id=d.id AND e.user_id=?) AS confirmed,(SELECT count(*) FROM raffle_confirmations e WHERE e.draft_id=d.id) AS confirmed_count FROM raffle_drafts d JOIN raffle_publications a ON a.draft_id=d.id WHERE "+openCondition+" ORDER BY d.closes_at LIMIT 30",[context.userId]);
 return {eligible,campaigns};
});
export const confirmRafflePresence=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator((input)=>z.object({id:z.string().uuid(),acceptRules:z.literal(true)}).parse(input)).handler(async({context,data})=>{
 if(!await checkRaffleEligibility(context))throw Error("Participação exclusiva de assinantes ativos ou revendedores com créditos.");
 const open=await d1<{id:string}>("SELECT d.id FROM raffle_drafts d JOIN raffle_publications a ON a.draft_id=d.id WHERE d.id=? AND "+openCondition,[data.id]);
 if(open.length!==1)throw Error("Este sorteio não está aberto.");
 // Unique constraint prevents duplicate presence; trigger independently checks the published time window.
 await d1("INSERT INTO raffle_confirmations(id,draft_id,user_id) VALUES(?,?,?) ON CONFLICT(draft_id,user_id) DO NOTHING",[crypto.randomUUID(),data.id,context.userId]);
 return {confirmed:true};
});

const campaignId=z.object({id:z.string().uuid()});
export const publishRaffle=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator(input=>campaignId.parse(input)).handler(async({context,data})=>{
 await requireAdmin(context);
 const rows=await d1<{draft_id:string}>("INSERT INTO raffle_publications(draft_id,published_by) SELECT id,? FROM raffle_drafts WHERE id=? AND length(trim(regulation))>=10 AND julianday(closes_at)>julianday('now') ON CONFLICT(draft_id) DO NOTHING RETURNING draft_id",[context.userId,data.id]);
 if(rows.length!==1)throw Error("Confira as datas e o regulamento; o sorteio não foi publicado ou já foi publicado.");
 return {published:true};
});
export const cancelRaffle=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator(input=>campaignId.parse(input)).handler(async({context,data})=>{
 await requireAdmin(context);
 const rows=await d1<{draft_id:string}>("UPDATE raffle_publications SET cancelled_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE draft_id=? AND cancelled_at IS NULL RETURNING draft_id",[data.id]);
 if(rows.length!==1)throw Error("Sorteio não disponível para cancelamento.");
 return {cancelled:true};
});
