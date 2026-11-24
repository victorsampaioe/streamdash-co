/**
 * Isolated, passwordless Cloudflare staging login.
 * Sessions use opaque random tokens, SHA-256 hashes in D1 and HTTP-only cookies.
 * It never reads passwords from the old backend and never touches billing.
 * Staging is disabled by default in migration_auth_staging_control.
 */
const SESSION_COOKIE="__Host-sm_staging";
const TTL_CHALLENGE_MS=10*60*1000;
const TTL_SESSION_MS=12*60*60*1000;
const H={"cache-control":"no-store, private","x-content-type-options":"nosniff","referrer-policy":"no-referrer","x-frame-options":"DENY","content-security-policy":"default-src 'none'; form-action 'self'; frame-ancestors 'none'"};
const reply=(status,payload,more={})=>new Response(JSON.stringify(payload),{status,headers:{"content-type":"application/json; charset=utf-8",...H,...more}});
const enc=new TextEncoder();
const hex=bytes=>[...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,"0")).join("");
const hash=async(value)=>hex(await crypto.subtle.digest("SHA-256",enc.encode(value)));
const randomToken=()=>btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
const normalizeEmail=value=>typeof value==="string"&&value.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())?value.trim().toLowerCase():null;
const cookieValue=request=>{
  const raw=request.headers.get("cookie")||"";
  const found=raw.split(";").map(x=>x.trim()).find(x=>x.startsWith(SESSION_COOKIE+"="));
  const t=found?.slice(SESSION_COOKIE.length+1)||"";
  return /^[A-Za-z0-9_-]{43}$/.test(t)?t:null;
};
const allowedOrigin=request=>{
 const origin=request.headers.get("origin");
 const target=new URL(request.url);
 // Same-origin navigation can carry Origin: null under a no-referrer policy.
 const site=request.headers.get("sec-fetch-site");
 if(site==="cross-site"||site==="same-site")return false;
 if(origin===target.origin)return true;
 return (!origin||origin==="null")&&site==="same-origin";
};
async function readLimited(request,limit){
 const reader=request.body?.getReader();if(!reader)return "";
 const decoder=new TextDecoder();let raw="",size=0;
 while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;
 if(size>limit){await reader.cancel();return null;}raw+=decoder.decode(value,{stream:true});}
 return raw+decoder.decode();
}
async function staged(env){
 if(!env.MIGRATION_DB)return false;
 const [auth,cutover]=await Promise.all([
  env.MIGRATION_DB.prepare("SELECT enabled FROM migration_auth_staging_control WHERE id=1").first(),
  env.MIGRATION_DB.prepare("SELECT enabled FROM migration_cutover_control WHERE id=1").first()
 ]);
 return auth?.enabled===1&&cutover?.enabled===0;
}
export async function verifyOpaqueSession(request,env,now=Date.now()){
 if(!env.MIGRATION_DB||!await staged(env))return null;
 const value=cookieValue(request);
 if(!value)return null;
 const key=await hash(value);
 const session=await env.MIGRATION_DB.prepare(
  "SELECT s.user_id,s.expires_at,a.disabled FROM migration_auth_sessions_stage s "+
  "JOIN migration_auth_accounts_stage a ON a.user_id=s.user_id "+
  "JOIN migration_auth_pilot_allowlist l ON l.user_id=a.user_id "+
  "WHERE s.refresh_token_hash=? AND s.revoked_at IS NULL"
 ).bind(key).first();
 if(!session||session.disabled!==0||!Number.isFinite(Date.parse(session.expires_at))||Date.parse(session.expires_at)<=now)return null;
 return {userId:session.user_id};
}
async function rateLimit(db,key,now,max){
 const window=new Date(Math.floor(now/900000)*900000).toISOString();
 const row=await db.prepare(
   "INSERT INTO migration_auth_attempts_stage(identity_hash,window_start,attempt_count) "+
   "VALUES(?,?,1) ON CONFLICT(identity_hash,window_start) DO UPDATE SET "+
   "attempt_count=attempt_count+1 RETURNING attempt_count"
 ).bind(key,window).first();
 return Number(row?.attempt_count||max+1)<=max;
}
async function sendMagicLink(request,env){
 if(!allowedOrigin(request))return reply(403,{error:"forbidden"});
 const type=(request.headers.get("content-type")||"").split(";")[0].trim();
 if(type!=="application/json"&&type!=="application/x-www-form-urlencoded")return reply(415,{error:"invalid_content_type"});
 const raw=await readLimited(request,512);if(raw===null)return reply(413,{error:"payload_too_large"});
 let value;
 try{value=type==="application/json"?JSON.parse(raw):{email:new URLSearchParams(raw).get("email")}}catch{return reply(400,{error:"invalid_request"})}
 const form=type==="application/x-www-form-urlencoded";
 const done=(generic)=>form?new Response('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Acesso Stream Monitor</title><body><h1>Stream Monitor</h1><p>Se o e-mail estiver habilitado, você receberá um link de teste.</p><a href="/auth/login">Voltar</a></body></html>',{status:202,headers:{"content-type":"text/html; charset=utf-8",...H}}):reply(202,generic);
 const email=normalizeEmail(value?.email);
 if(!email)return reply(400,{error:"invalid_email"});
 const now=Date.now(),ip=request.headers.get("cf-connecting-ip")||"unknown";
 const [emailAllowed,ipAllowed]=await Promise.all([
  rateLimit(env.MIGRATION_DB,await hash("email:"+email),now,4),
  rateLimit(env.MIGRATION_DB,await hash("ip:"+ip),now,24)
 ]);
 const generic={ok:true,message:"Se o endereço estiver habilitado, enviaremos um link de acesso."};
 if(!emailAllowed||!ipAllowed)return done(generic);
 const account=await env.MIGRATION_DB.prepare(
  "SELECT a.user_id,a.email FROM migration_auth_accounts_stage a JOIN migration_auth_pilot_allowlist l ON l.user_id=a.user_id WHERE a.email=? COLLATE NOCASE AND a.disabled=0"
 ).bind(email).first();
 if(!account)return done(generic);
 const token=randomToken(),digest=await hash(token);
 await env.MIGRATION_DB.prepare(
  "INSERT INTO migration_auth_challenges_stage(token_hash,user_id,created_at_ms,expires_at_ms,send_status) VALUES(?,?,?,?,?)"
 ).bind(digest,account.user_id,now,now+TTL_CHALLENGE_MS,"pending").run();
 const link=new URL("/auth/consume",request.url);
 link.searchParams.set("token",token);
 try {
  if(!env.EMAIL)throw Error("email_binding_missing");
  await env.EMAIL.send({
    from:"acesso@notify.streammonitor.site",
    to:account.email,
    subject:"Acesso de teste — Stream Monitor",
    text:"Este é um acesso à versão de testes do Stream Monitor. Link válido por 10 minutos: "+link.toString()+"\nSe você não solicitou, ignore.",
  });
  await env.MIGRATION_DB.prepare(
   "UPDATE migration_auth_challenges_stage SET send_status='sent' WHERE token_hash=? AND send_status='pending'"
  ).bind(digest).run();
 }catch{
  await env.MIGRATION_DB.prepare(
   "UPDATE migration_auth_challenges_stage SET send_status='failed' WHERE token_hash=?"
  ).bind(digest).run();
 }
 return done(generic);
}
function confirmPage(request,url){
 const token=url.searchParams.get("token")||"";
 if(!/^[A-Za-z0-9_-]{43}$/.test(token))return reply(400,{error:"invalid_link"});
 // Link scanners may GET email links automatically; never consume on GET.
 // A deliberate POST from the recipient is required.
 const html='<!doctype html><html lang="pt-BR"><meta charset="utf-8">'+
 '<meta name="referrer" content="no-referrer"><title>Confirmar acesso</title>'+
 '<body><main><h1>Stream Monitor</h1><p>Confirme seu acesso à versão de testes.</p>'+
 '<form action="/auth/consume" method="POST">'+
 '<input type="hidden" name="token" value="'+token+'">'+
 '<button type="submit">Confirmar acesso</button></form></main></body></html>';
 return new Response(html,{status:200,headers:{"content-type":"text/html; charset=utf-8",...H}});
}
async function consume(request,env){
 if(!allowedOrigin(request))return reply(403,{error:"forbidden"});
 const contentType=(request.headers.get("content-type")||"").split(";")[0];
 if(contentType!=="application/x-www-form-urlencoded")return reply(415,{error:"invalid_content_type"});
 const raw=await readLimited(request,180);if(raw===null)return reply(413,{error:"payload_too_large"});
 const token=new URLSearchParams(raw).get("token")||"";
 if(!/^[A-Za-z0-9_-]{43}$/.test(token))return reply(400,{error:"invalid_link"});
 const digest=await hash(token),now=Date.now();
 const sessionToken=randomToken(),sessionHash=await hash(sessionToken);
 const sessionId=crypto.randomUUID(),expiresAt=new Date(now+TTL_SESSION_MS).toISOString();
 // D1 batch is atomic. Create only from an unused, delivered challenge for a currently allowed account.
 const results=await env.MIGRATION_DB.batch([
  env.MIGRATION_DB.prepare(
   "INSERT INTO migration_auth_sessions_stage(session_id,user_id,refresh_token_hash,created_at,expires_at,rotation_counter) "+
   "SELECT ?,c.user_id,?,?,?,0 FROM migration_auth_challenges_stage c "+
   "JOIN migration_auth_accounts_stage a ON a.user_id=c.user_id JOIN migration_auth_pilot_allowlist l ON l.user_id=a.user_id "+
   "WHERE c.token_hash=? AND c.consumed_at_ms IS NULL AND c.send_status='sent' AND c.expires_at_ms>? AND a.disabled=0"
  ).bind(sessionId,sessionHash,new Date(now).toISOString(),expiresAt,digest,now),
  env.MIGRATION_DB.prepare(
   "UPDATE migration_auth_challenges_stage SET consumed_at_ms=? WHERE token_hash=? AND consumed_at_ms IS NULL "+
   "AND EXISTS (SELECT 1 FROM migration_auth_sessions_stage s WHERE s.session_id=? AND s.user_id=migration_auth_challenges_stage.user_id)"
  ).bind(now,digest,sessionId)
 ]);
 if(results[0]?.meta?.changes!==1||results[1]?.meta?.changes!==1)return reply(401,{error:"expired_or_used_link"});
 return new Response(null,{status:303,headers:{
   ...H,
   location:new URL("/auth/welcome",request.url).toString(),
   "set-cookie":SESSION_COOKIE+"="+sessionToken+"; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age="+Math.floor(TTL_SESSION_MS/1000)
 }});
}
async function logout(request,env){
 if(!allowedOrigin(request))return reply(403,{error:"forbidden"});
 const t=cookieValue(request);
 if(t)await env.MIGRATION_DB.prepare(
  "UPDATE migration_auth_sessions_stage SET revoked_at=? WHERE refresh_token_hash=? AND revoked_at IS NULL"
 ).bind(new Date().toISOString(),await hash(t)).run();
 return reply(200,{ok:true},{'set-cookie':SESSION_COOKIE+'=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0'});
}
function loginPage(){
 const html='<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="referrer" content="no-referrer">'+
 '<title>Login de teste - Stream Monitor</title><body><main><h1>Stream Monitor</h1>'+
 '<p>Login de teste na Cloudflare. Os clientes continuam usando o site oficial.</p>'+
 '<form method="POST" action="/auth/request"><label>E-mail de administrador <input type="email" name="email" required autocomplete="email"></label>'+
 '<button type="submit">Enviar link de acesso</button></form></main></body></html>';
 return new Response(html,{status:200,headers:{"content-type":"text/html; charset=utf-8",...H}});
}
export async function handleStageAuth(request,env,url){
 const path=url.pathname,method=request.method;
 if(!["/auth/login","/auth/request","/auth/consume","/auth/me","/auth/csrf","/auth/logout","/auth/welcome"].includes(path))return null;
 if(!await staged(env))return reply(503,{error:"staging_auth_disabled"});
 try{
  if(path==="/auth/login"&&method==="GET")return loginPage();
  if(path==="/auth/request"&&method==="POST")return await sendMagicLink(request,env);
  if(path==="/auth/consume"&&method==="GET")return confirmPage(request,url);
  if(path==="/auth/consume"&&method==="POST")return await consume(request,env);
  if(path==="/auth/me"&&method==="GET"){
   const s=await verifyOpaqueSession(request,env);
   if(!s)return reply(401,{error:"authentication_required"});
   const profile=await env.MIGRATION_DB.prepare(
    "SELECT user_id,username,email,display_name FROM migration_users_stage WHERE user_id=?"
   ).bind(s.userId).first();
   if(!profile)return reply(401,{error:"authentication_required"});
   const roles=await env.MIGRATION_DB.prepare("SELECT role FROM migration_roles_stage WHERE user_id=? ORDER BY role").bind(s.userId).all();
   if(roles.success!==true)return reply(503,{error:"roles_unavailable"});
   return reply(200,{ok:true,staging:true,profile,user:{id:s.userId,email:profile.email},roles:(roles.results||[]).map(r=>r.role).filter(r=>typeof r==="string")});
  }
  if(path==="/auth/csrf"&&method==="GET"){
   const s=await verifyOpaqueSession(request,env),t=cookieValue(request);
   if(!s||!t)return reply(401,{error:"authentication_required"});
   return reply(200,{ok:true,csrf:await hash("streammonitor:staging:csrf:v1:"+t)});
  }
  if(path==="/auth/logout"&&method==="POST"){
   if((request.headers.get("content-type")||"").split(";")[0]==="application/json"){
    const t=cookieValue(request),provided=request.headers.get("x-csrf-token")||"";
    if(!t||!await verifyOpaqueSession(request,env)||!/^[a-f0-9]{64}$/.test(provided))return reply(403,{error:"csrf_invalid"});
    const expected=await hash("streammonitor:staging:csrf:v1:"+t);
    let diff=0;for(let i=0;i<64;i++)diff|=expected.charCodeAt(i)^provided.charCodeAt(i);
    if(diff!==0)return reply(403,{error:"csrf_invalid"});
   }
   return await logout(request,env);
  }
  if(path==="/auth/welcome"&&method==="GET"){
   const s=await verifyOpaqueSession(request,env);
   return new Response(s?"Sessão de testes Cloudflare ativa.":"Sessão não autenticada.",{status:s?200:401,headers:{"content-type":"text/plain; charset=utf-8",...H}});
  }
  return reply(405,{error:"method_not_allowed"});
 }catch{
  return reply(503,{error:"auth_staging_unavailable"});
 }
}

/** Delete only expired, revocable staging authentication artifacts. */
export async function pruneStageAuth(db,now=Date.now()){
 const ancient=now-24*60*60*1000;
 const sessionAncient=new Date(now-7*24*60*60*1000).toISOString();
 const checks=await db.batch([
  db.prepare("DELETE FROM migration_auth_challenges_stage WHERE expires_at_ms<?").bind(ancient),
  db.prepare("DELETE FROM migration_auth_attempts_stage WHERE window_start<?").bind(new Date(ancient).toISOString()),
  db.prepare("DELETE FROM migration_auth_sessions_stage WHERE expires_at<?").bind(sessionAncient)
 ]);
 return {ok:true,statements:checks.length};
}
