import {createServerFn} from "@tanstack/react-start";
import {z} from "zod";
import {requireSupabaseAuth} from "@/integrations/supabase/auth-middleware";

type Draft={id:string;title:string;prize:string;description:string;opens_at:string;closes_at:string;draw_at:string;regulation:string;status:"draft";created_at:string};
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
const fields="id,title,prize,description,opens_at,closes_at,draw_at,regulation,status,created_at";
export const getRaffleAdminAccess=createServerFn({method:"GET"}).middleware([requireSupabaseAuth]).handler(async({context})=>{
 const {data,error}=await context.supabase.rpc("has_role",{_user_id:context.userId,_role:"admin"});
 if(error)throw new Error("Não foi possível verificar a permissão.");
 return {admin:data===true};
});
export const listRaffleDrafts=createServerFn({method:"GET"}).middleware([requireSupabaseAuth]).handler(async({context})=>{
 await requireAdmin(context);
 return d1<Draft>("SELECT "+fields+" FROM raffle_drafts ORDER BY created_at DESC LIMIT 100");
});
const draftSchema=z.object({title:z.string().trim().min(3).max(120),prize:z.string().trim().min(3).max(200),description:z.string().trim().max(2000),opensAt:z.string().datetime(),closesAt:z.string().datetime(),drawAt:z.string().datetime(),regulation:z.string().trim().max(10000)}).refine(d=>Date.parse(d.opensAt)<Date.parse(d.closesAt)&&Date.parse(d.closesAt)<=Date.parse(d.drawAt),{message:"Confira a ordem das datas."});
export const createRaffleDraft=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator((input)=>draftSchema.parse(input)).handler(async({context,data})=>{
 await requireAdmin(context);
 const id=crypto.randomUUID();
 const rows=await d1<Draft>("INSERT INTO raffle_drafts(id,title,prize,description,opens_at,closes_at,draw_at,regulation,created_by) VALUES(?,?,?,?,?,?,?,?,?) RETURNING "+fields,[id,data.title,data.prize,data.description,new Date(data.opensAt).toISOString(),new Date(data.closesAt).toISOString(),new Date(data.drawAt).toISOString(),data.regulation,context.userId]);
 if(rows.length!==1)throw new Error("Não foi possível salvar o rascunho.");
 return rows[0];
});

type OpenRaffle={id:string;title:string;prize:string;description:string;opens_at:string;closes_at:string;draw_at:string;certificate:string;regulation:string;confirmed:number;confirmed_count:number};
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
const openCondition="a.revoked_at IS NULL AND julianday(a.published_at)<=julianday('now') AND julianday(d.opens_at)<=julianday('now') AND julianday('now')<julianday(d.closes_at)";
export const listOpenRaffles=createServerFn({method:"GET"}).middleware([requireSupabaseAuth]).handler(async({context})=>{
 const eligible=await checkRaffleEligibility(context);
 const campaigns=await d1<OpenRaffle>("SELECT d.id,d.title,d.prize,d.description,d.opens_at,d.closes_at,d.draw_at,a.certificate,a.approved_rules AS regulation,EXISTS(SELECT 1 FROM raffle_entries e WHERE e.draft_id=d.id AND e.user_id=?) AS confirmed,(SELECT count(*) FROM raffle_entries e WHERE e.draft_id=d.id) AS confirmed_count FROM raffle_drafts d JOIN raffle_approvals a ON a.draft_id=d.id WHERE "+openCondition+" ORDER BY d.closes_at LIMIT 30",[context.userId]);
 return {eligible,campaigns};
});
export const confirmRafflePresence=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator((input)=>z.object({id:z.string().uuid(),acceptRules:z.literal(true)}).parse(input)).handler(async({context,data})=>{
 if(!await checkRaffleEligibility(context))throw Error("Participação exclusiva de assinantes ativos ou revendedores com créditos.");
 const open=await d1<{id:string}>("SELECT d.id FROM raffle_drafts d JOIN raffle_approvals a ON a.draft_id=d.id WHERE d.id=? AND "+openCondition,[data.id]);
 if(open.length!==1)throw Error("Este sorteio não está aberto.");
 // Unique constraint prevents duplicate presence; trigger independently checks the approved time window.
 await d1("INSERT INTO raffle_entries(id,draft_id,user_id) VALUES(?,?,?) ON CONFLICT(draft_id,user_id) DO NOTHING",[crypto.randomUUID(),data.id,context.userId]);
 return {confirmed:true};
});
// Only verified approvals inserted through a separate review process can open campaigns.
// No admin form can create an approval. Apuration and notifications remain disabled until
// the actual approved prize, rules, and selection method have been reviewed.

