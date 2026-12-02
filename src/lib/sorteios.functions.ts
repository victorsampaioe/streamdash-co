import {createServerFn} from "@tanstack/react-start";
import {z} from "zod";
import {requireSupabaseAuth} from "@/integrations/supabase/auth-middleware";

type Draft={id:string;title:string;prize:string;description:string;opens_at:string;closes_at:string;draw_at:string;regulation:string;status:"draft"|"published"|"cancelled"|"drawn";winner_display_name:string|null;created_at:string;cover_image:string;confirmed_count:number};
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
 return d1<Draft>("SELECT d.id,d.title,d.prize,d.description,d.opens_at,d.closes_at,d.draw_at,d.regulation,d.cover_image,d.created_at,CASE WHEN r.draft_id IS NOT NULL THEN 'drawn' WHEN p.cancelled_at IS NOT NULL THEN 'cancelled' WHEN p.draft_id IS NOT NULL THEN 'published' ELSE 'draft' END AS status,r.winner_display_name,(SELECT count(*) FROM raffle_confirmations e WHERE e.draft_id=d.id) AS confirmed_count FROM raffle_drafts d LEFT JOIN raffle_publications p ON p.draft_id=d.id LEFT JOIN raffle_results r ON r.draft_id=d.id ORDER BY d.created_at DESC LIMIT 30");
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

type RaffleHistory={id:string;title:string;prize:string;description:string;cover_image:string;closes_at:string;draw_at:string;confirmed_count:number;winner_display_name:string|null;recorded_at:string|null;status:"cancelled"|"drawn"|"awaiting"|"empty"};
export const listRaffleHistory=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator(input=>z.object({page:z.number().int().min(0).max(1000)}).parse(input)).handler(async({data})=>{
 return d1<RaffleHistory>("SELECT d.id,d.title,d.prize,d.description,d.cover_image,d.closes_at,d.draw_at,(SELECT count(*) FROM raffle_confirmations e WHERE e.draft_id=d.id) AS confirmed_count,r.winner_display_name,r.recorded_at,CASE WHEN p.cancelled_at IS NOT NULL THEN 'cancelled' WHEN r.draft_id IS NOT NULL THEN 'drawn' WHEN julianday(d.draw_at)<=julianday('now') AND NOT EXISTS(SELECT 1 FROM raffle_confirmations e WHERE e.draft_id=d.id) THEN 'empty' ELSE 'awaiting' END AS status FROM raffle_drafts d JOIN raffle_publications p ON p.draft_id=d.id LEFT JOIN raffle_results r ON r.draft_id=d.id WHERE p.cancelled_at IS NOT NULL OR julianday(d.closes_at)<=julianday('now') ORDER BY d.draw_at DESC,d.id LIMIT 8 OFFSET ?",[String(data.page*8)]);
});
function uniformIndex(count:number){
 if(!Number.isSafeInteger(count)||count<1||count>0x100000000)throw Error("Quantidade de participantes inválida.");
 const limit=Math.floor(0x100000000/count)*count;
 const buffer=new Uint32Array(1);
 do{crypto.getRandomValues(buffer)}while(buffer[0]>=limit);
 return buffer[0]%count;
}
function publicWinnerName(fullName:unknown,confirmationId:string){
 // Do not publish e-mail, telephone, documents, or full account identifiers.
 const safe=typeof fullName==="string"?fullName.trim().replace(/\s+/g," "):"";
 if(!safe||/@|\d{4,}|https?:|[<>]/i.test(safe))return "Participante "+confirmationId.slice(0,8);
 const parts=safe.split(" ");
 return (parts[0]+(parts.length>1?" "+parts[parts.length-1].slice(0,1)+".":"")).slice(0,100);
}
export const drawRaffle=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator(input=>campaignId.parse(input)).handler(async({context,data})=>{
 await requireAdmin(context);
 const existing=await d1<{winner_display_name:string}>("SELECT winner_display_name FROM raffle_results WHERE draft_id=?",[data.id]);
 if(existing.length)return {winner:existing[0].winner_display_name,alreadyDrawn:true};
 const pool=await d1<{n:number}>("SELECT (SELECT count(*) FROM raffle_confirmations e WHERE e.draft_id=d.id) AS n FROM raffle_drafts d JOIN raffle_publications p ON p.draft_id=d.id WHERE d.id=? AND p.cancelled_at IS NULL AND julianday(d.draw_at)<=julianday('now')",[data.id]);
 if(pool.length!==1)throw Error("A apuração só pode ocorrer após a data definida, em sorteio não cancelado.");
 const count=Number(pool[0].n);
 if(!count)throw Error("Não há participantes confirmados.");
 const picked=await d1<{id:string;user_id:string}>("SELECT id,user_id FROM raffle_confirmations WHERE draft_id=? ORDER BY id LIMIT 1 OFFSET ?",[data.id,String(uniformIndex(count))]);
 if(picked.length!==1)throw Error("Não foi possível conferir o participante.");
 const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
 const {data:profile,error}=await supabaseAdmin.from("profiles").select("full_name").eq("id",picked[0].user_id).maybeSingle();
 if(error)throw Error("Não foi possível conferir o nome do ganhador.");
 const winner=publicWinnerName(profile?.full_name,picked[0].id);
 const rows=await d1<{winner_display_name:string}>("INSERT INTO raffle_results(draft_id,confirmation_id,winner_display_name,participant_count,recorded_by) VALUES(?,?,?,?,?) ON CONFLICT(draft_id) DO NOTHING RETURNING winner_display_name",[data.id,picked[0].id,winner,String(count),context.userId]);
 if(rows.length)return {winner:rows[0].winner_display_name,alreadyDrawn:false};
 const final=await d1<{winner_display_name:string}>("SELECT winner_display_name FROM raffle_results WHERE draft_id=?",[data.id]);
 if(!final.length)throw Error("Resultado não confirmado.");
 return {winner:final[0].winner_display_name,alreadyDrawn:true};
});
