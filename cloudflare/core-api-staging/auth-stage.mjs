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
  "WHERE s.refresh_token_hash=? AND s.revoked_at IS NULL AND NOT EXISTS (SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table IN ('auth_users','profiles') AND t.source_id=a.user_id) AND a.email_confirmed=1 AND (SELECT count(*) FROM migration_module_audit WHERE module IN ('auto_shadow_auth_users','auto_shadow_profiles','auto_shadow_roles') AND status='metadata_synced' AND last_checked_at>=datetime('now','-30 minutes'))=3"
 ).bind(key).first();
 if(!session||session.disabled!==0||!Number.isFinite(Date.parse(session.expires_at))||Date.parse(session.expires_at)<=now)return null;
 return {userId:session.user_ --- TRUNCATED --- 19,386 chars