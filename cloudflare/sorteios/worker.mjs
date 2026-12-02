const AUTH="https://yiwyfiaqehhmngqngxvx.supabase.co";
const json=(data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
const uuid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const str=(v,min,max)=>typeof v==="string"&&v.trim().length>=min&&v.trim().length<=max;
const open="a.cancelled_at IS NULL AND julianday(a.published_at)<=julianday('now') AND julianday(d.opens_at)<=julianday('now') AND julianday('now')<julianday(d.closes_at)";
async function identity(request){
 const authorization=request.headers.get("authorization")||"",apikey=request.headers.get("apikey")||"";
 if(!/^Bearer [A-Za-z0-9_.-]+$/.test(authorization)||authorization.length>8192||apikey.length<20||apikey.length>1024||apikey.startsWith("sb_secret_"))fail("Sessão necessária.",401);
 const headers={authorization,apikey,"Content-Type":"application/json"};
 async function get(path,body){
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),12000);
  let r;
  try{r=await fetch(AUTH+path,{headers,method:body===undefined?"GET":"POST",...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:"manual",signal:controller.signal});}
  catch(e){console.warn("raffle_auth_transport",e?.name);fail("Serviço de autenticação indisponível (AUTH_TRANSPORT).",503)}
  finally{clearTimeout(timer)}
  if(r.status>=300&&r.status<400)fail("Serviço de autenticação redirecionado (AUTH_REDIRECT).",503);

  if(!r.ok){console.warn("raffle_auth_upstream",path.split("?")[0],r.status);}
  if(!r.ok)fail(path==="/auth/v1/user"&&[401,403].includes(r.status)?"Sessão inválida.":"Não foi possível validar a conta.",path==="/auth/v1/user"&&[401,403].includes(r.status)?401:503);
  return r.json();
 }
 const user=await get("/auth/v1/user");
 if(!uuid(user?.id))fail("Sessão inválida.",401);
 const role=async r=>(await get("/rest/v1/rpc/has_role",{_user_id:user.id,_role:r}))===true;
 const profile=async()=> (await get("/rest/v1/profiles?id=eq."+user.id+"&select=full_name,is_reseller,credits&limit=1"))[0];
 const eligibility=async()=>{
  const subs=await get("/rest/v1/subscriptions?user_id=eq."+user.id+"&select=plan,status,expires_at");
  if(subs.some(s=>s.status==="active"&&["monthly","quarterly","yearly","basic","reseller","credits_10"].includes(s.plan)&&Date.parse(s.expires_at)>Date.now()))return true;
  const [p,w,r,s]=await Promise.all([profile(),get("/rest/v1/reseller_wallet?reseller_id=eq."+user.id+"&select=credits"),role("reseller"),role("sub_reseller")]);
  return !!((p?.is_reseller===true||r||s)&&Math.max(Number(p?.credits||0),Number(w[0]?.credits||0))>0);
 };
 return {id:user.id,role,profile,eligibility};
}
function displayName(name,id){
 const v=typeof name==="string"?name.trim().replace(/\s+/g," "):"";
 if(!v||/@|\d{4,}|https?:|[<>]/i.test(v))return "Participante "+id.slice(0,8);
 const p=v.split(" ");return (p[0]+(p.length>1?" "+p[p.length-1][0]+".":"")).slice(0,100);
}
function index(n){if(!Number.isSafeInteger(n)||n<1||n>4294967296)fail("Sem participantes.");const limit=Math.floor(4294967296/n)*n,b=new Uint32Array(1);do{crypto.getRandomValues(b)}while(b[0]>=limit);return b[0]%n;}
async function handle(request,env){
 try{
  const u=new URL(request.url);
  if(u.pathname==="/health"&&request.method==="GET"){
   const schema=await env.RAFFLES.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('raffle_drafts','raffle_publications','raffle_confirmations','raffle_results')").first();
   return json({service:"sorteios",databaseReady:schema?.n===4},schema?.n===4?200:503);
  }
  if(!["/v1/raffles","/api/sorteios"].includes(u.pathname)||request.method!=="POST")return json({error:"not_found"},404);
  const size=Number(request.headers.get("content-length")||0);if(size>150000)fail("Solicitação muito grande.",413);
  const raw=await request.text();if(raw.length>150000)fail("Solicitação muito grande.",413);
  let b;try{b=JSON.parse(raw)}catch{fail("Solicitação inválida.")}
  const action=b?.action,data=b?.data||{};
  const actions=["access","drafts","create","open","confirm","publish","cancel","history","draw"];
  if(!actions.includes(action))fail("Operação inválida.");
  const a=await identity(request);
  if(["drafts","create","publish","cancel","draw"].includes(action)&&!await a.role("admin"))fail("Acesso exclusivo da administração.",403);
  const q=async(sql,...params)=>{const stmt=env.RAFFLES.prepare(sql);return (await (params.length?stmt.bind(...params):stmt).all()).results;};
  if(action==="access")return json({admin:await a.role("admin")});
  if(action==="drafts")return json(await q("SELECT d.id,d.title,d.prize,d.description,d.opens_at,d.closes_at,d.draw_at,d.regulation,d.cover_image,d.created_at,CASE WHEN r.draft_id IS NOT NULL THEN 'drawn' WHEN p.cancelled_at IS NOT NULL THEN 'cancelled' WHEN p.draft_id IS NOT NULL THEN 'published' ELSE 'draft' END AS status,r.winner_display_name,(SELECT count(*) FROM raffle_confirmations e WHERE e.draft_id=d.id) AS confirmed_count FROM raffle_drafts d LEFT JOIN raffle_publications p ON p.draft_id=d.id LEFT JOIN raffle_results r ON r.draft_id=d.id ORDER BY d.created_at DESC LIMIT 30"));
  if(action==="create"){
   const {title,prize,description,regulation,opensAt,closesAt,drawAt,coverImage=""}=data;
   if(!str(title,3,120)||!str(prize,3,200)||!str(description,0,2000)||!str(regulation,10,10000)||![opensAt,closesAt,drawAt].every(v=>typeof v==="string"&&Number.isFinite(Date.parse(v)))||!(Date.parse(opensAt)<Date.parse(closesAt)&&Date.parse(closesAt)<=Date.parse(drawAt))||typeof coverImage!=="string"||coverImage.length>90000||coverImage&&!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(coverImage))fail("Confira os campos, datas e a capa.");
   const id=crypto.randomUUID();
   const rows=await q("INSERT INTO raffle_drafts(id,title,prize,description,opens_at,closes_at,draw_at,regulation,created_by,cover_image) VALUES(?,?,?,?,?,?,?,?,?,?) RETURNING id",id,title.trim(),prize.trim(),description.trim(),new Date(opensAt).toISOString(),new Date(closesAt).toISOString(),new Date(drawAt).toISOString(),regulation.trim(),a.id,coverImage);
   if(rows.length!==1)fail("Não foi possível salvar.",503);return json(rows[0]);
  }
  if(action==="open")return json({eligible:await a.eligibility(),campaigns:await q("SELECT d.id,d.title,d.prize,d.description,d.opens_at,d.closes_at,d.draw_at,d.cover_image,d.regulation,EXISTS(SELECT 1 FROM raffle_confirmations e WHERE e.draft_id=d.id AND e.user_id=?) AS confirmed,(SELECT count(*) FROM raffle_confirmations e WHERE e.draft_id=d.id) AS confirmed_count FROM raffle_drafts d JOIN raffle_publications a ON a.draft_id=d.id WHERE "+open+" ORDER BY d.closes_at LIMIT 15",a.id)});
  if(action==="history"){
   if(!Number.isInteger(data.page)||data.page<0||data.page>1000)fail("Página inválida.");
   return json(await q("SELECT d.id,d.title,d.prize,d.description,d.cover_image,d.closes_at,d.draw_at,(SELECT count(*) FROM raffle_confirmations e WHERE e.draft_id=d.id) AS confirmed_count,r.winner_display_name,r.recorded_at,CASE WHEN p.cancelled_at IS NOT NULL THEN 'cancelled' WHEN r.draft_id IS NOT NULL THEN 'drawn' WHEN julianday(d.draw_at)<=julianday('now') AND NOT EXISTS(SELECT 1 FROM raffle_confirmations e WHERE e.draft_id=d.id) THEN 'empty' ELSE 'awaiting' END AS status FROM raffle_drafts d JOIN raffle_publications p ON p.draft_id=d.id LEFT JOIN raffle_results r ON r.draft_id=d.id WHERE p.cancelled_at IS NOT NULL OR julianday(d.closes_at)<=julianday('now') ORDER BY d.draw_at DESC,d.id LIMIT 8 OFFSET ?",data.page*8));
  }
  if(!uuid(data.id))fail("Sorteio inválido.");
  if(action==="confirm"){
   if(data.acceptRules!==true||!await a.eligibility())fail("Participação exclusiva de clientes ativos.",403);
   if(!(await q("SELECT d.id FROM raffle_drafts d JOIN raffle_publications a ON a.draft_id=d.id WHERE d.id=? AND "+open,data.id)).length)fail("Sorteio não está aberto.");
   const id=crypto.randomUUID(),p=await a.profile();
   await q("INSERT INTO raffle_confirmations(id,draft_id,user_id,public_name) VALUES(?,?,?,?) ON CONFLICT(draft_id,user_id) DO NOTHING",id,data.id,a.id,displayName(p?.full_name,id));return json({confirmed:true});
  }
  if(action==="publish"){
   const rows=await q("INSERT INTO raffle_publications(draft_id,published_by) SELECT id,? FROM raffle_drafts WHERE id=? AND length(trim(regulation))>=10 AND julianday(closes_at)>julianday('now') ON CONFLICT(draft_id) DO NOTHING RETURNING draft_id",a.id,data.id);
   if(!rows.length)fail("Confira as datas e o regulamento; sorteio já publicado ou indisponível.");return json({published:true});
  }
  if(action==="cancel"){
   const rows=await q("UPDATE raffle_publications SET cancelled_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE draft_id=? AND cancelled_at IS NULL AND NOT EXISTS(SELECT 1 FROM raffle_results WHERE draft_id=?) RETURNING draft_id",data.id,data.id);
   if(!rows.length)fail("Sorteio indisponível para cancelamento.");return json({cancelled:true});
  }
  if(action==="draw"){
   const existing=await q("SELECT winner_display_name FROM raffle_results WHERE draft_id=?",data.id);
   if(existing.length)return json({winner:existing[0].winner_display_name,alreadyDrawn:true});
   const pool=await q("SELECT (SELECT count(*) FROM raffle_confirmations WHERE draft_id=d.id) AS n FROM raffle_drafts d JOIN raffle_publications p ON p.draft_id=d.id WHERE d.id=? AND p.cancelled_at IS NULL AND julianday(d.draw_at)<=julianday('now')",data.id);
   if(!pool.length)fail("Aguarde o horário da apuração.");
   const count=Number(pool[0].n);if(!count)fail("Sem participantes.");
   const [picked]=await q("SELECT id,public_name FROM raffle_confirmations WHERE draft_id=? ORDER BY id LIMIT 1 OFFSET ?",data.id,index(count));
   if(!picked)fail("Participante indisponível.",503);
   const winner=picked.public_name||"Participante "+picked.id.slice(0,8);
   const rows=await q("INSERT INTO raffle_results(draft_id,confirmation_id,winner_display_name,participant_count,recorded_by) VALUES(?,?,?,?,?) ON CONFLICT(draft_id) DO NOTHING RETURNING winner_display_name",data.id,picked.id,winner,count,a.id);
   if(rows.length)return json({winner:rows[0].winner_display_name,alreadyDrawn:false});
   const final=await q("SELECT winner_display_name FROM raffle_results WHERE draft_id=?",data.id);
   if(!final.length)fail("Resultado não confirmado.",503);return json({winner:final[0].winner_display_name,alreadyDrawn:true});
  }
  return json({error:"Operação inválida."},400);
 }catch(e){console.warn("raffle_request_failed",Number(e.status)||503);return json({error:e.status?e.message:"Não foi possível acessar o módulo de sorteios."},e.status||503)}
}

const allowedOrigin="https://streammonitor.site";
export default {async fetch(request,env){
 const origin=request.headers.get("Origin");
 const cors={"Access-Control-Allow-Origin":allowedOrigin,"Vary":"Origin","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Authorization, apikey, Content-Type","Access-Control-Max-Age":"600"};
 if(origin&&origin!==allowedOrigin)return json({error:"Origem não autorizada."},403);
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 const response=await handle(request,env);
 if(origin===allowedOrigin){const headers=new Headers(response.headers);for(const [key,value] of Object.entries(cors))headers.set(key,value);return new Response(response.body,{status:response.status,headers});}
 return response;
}};
