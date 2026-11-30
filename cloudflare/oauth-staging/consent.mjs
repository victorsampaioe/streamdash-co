// Native OAuth consent pilot. Protocol validation and token issuance belong to
// Cloudflare Workers OAuth Provider, not to a homemade OAuth implementation.
import {handleAccessRead} from "../core-api-staging/access-read.mjs";
const uuid=v=>typeof v==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const handleValid=v=>typeof v==="string"&&v.length>=16&&v.length<=1024&&/^[a-zA-Z0-9_.~-]+$/.test(v);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>"&#"+c.charCodeAt(0)+";");
const H={"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Content-Security-Policy":"default-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"};
const error=(message,status)=>new Response(message,{status,headers:{...H,"Content-Type":"text/plain; charset=utf-8"}});
export const writeEnabled=(env,owner)=>uuid(owner)&&env.MIGRATION_MCP_DNS_WRITE_PILOT==="true"&&String(env.MIGRATION_MCP_DNS_WRITE_TEST_OWNERS||"").split(",").includes(owner);
const scopesOk=s=>Array.isArray(s)&&s.includes("mcp:read")&&new Set(s).size===s.length&&s.every(x=>["mcp:read","mcp:write"].includes(x));
const allowed=(s,env,owner)=>scopesOk(s)&&(!s.includes("mcp:write")||writeEnabled(env,owner));
const sameScopes=(a,b)=>scopesOk(a)&&scopesOk(b)&&a.length===b.length&&a.every(x=>b.includes(x));
const digest=async v=>[...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v)))].map(x=>x.toString(16).padStart(2,"0")).join("");
export function renderConsent(details,handle,email){
 if(!scopesOk(details.scope)||!handleValid(handle))throw Error("scope_unavailable");
 return '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Autorizar integração · Stream Monitor</title><main><h1>Autorizar '+esc(details.clientName||"aplicativo")+'?</h1><p>Conta: '+esc(email||"conta autenticada")+'</p><p>Destino da autorização: <strong>'+esc(details.redirectHost)+'</strong></p><p>Domínio verificado: '+esc(details.clientDomain||"não informado")+'</p>'+(details.redirectIsLoopback?'<p>Atenção: o destino é um aplicativo local.</p>':'')+'<p>Permissão solicitada: consultar seus dados de monitoramento.</p>'+(details.scope.includes("mcp:write")?'<p>Permissão adicional: cadastrar, editar e retirar registros sintéticos .test em homologação. Não altera servidores reais, pagamentos ou assinaturas.</p>':'<p>Somente leitura. Não permite alterações.</p>')+'<form method="post"><input type="hidden" name="handle" value="'+esc(handle)+'"><button name="decision" value="deny">Negar</button> <button name="decision" value="approve">Autorizar</button></form></main></html>';
}
async function session(request,env){
 const u=new URL(request.url);
 const r=await env.CORE.fetch(new Request(new URL("/auth/me",u.origin),{headers:{cookie:request.headers.get("cookie")||"",accept:"application/json"}}));
 if(!r.ok)return null;
 const data=await r.json();
 if(!uuid(data?.user?.id))return null;
 return data.user;
}
export async function eligible(env,owner){
 if(!uuid(owner)||!String(env.MIGRATION_OAUTH_TEST_OWNERS||"").split(",").includes(owner))return false;
 const gate=await env.MIGRATION_DB.prepare("SELECT enabled FROM migration_cutover_control WHERE id=1").first();
 if(gate?.enabled!==0)return false;
 const access=await handleAccessRead(env.MIGRATION_DB,owner,Date.now(),"premium");
 return access.status===200&&["admin","subscription_active","reseller_credits"].includes(access.body.state);
}
export async function nativeConsent(request,env,oauth,{readSession=session,checkEligibility=eligible}={}){
 const u=new URL(request.url);
 if(env.MIGRATION_OAUTH_PILOT!=="true"||u.origin!=="https://staging.streammonitor.site"||!env.CORE||!env.MIGRATION_DB)return error("Integração em homologação fechada.",503);
 if(!["GET","POST"].includes(request.method))return error("Método inválido.",405);
 const user=await readSession(request,env);
 if(!user)return error("Entre no painel de homologação e reabra a autorização.",401);
 if(!await checkEligibility(env,user.id))return error("Conta não autorizada para este teste.",403);
 const db=env.MIGRATION_DB;
 if(request.method==="GET"){
  const authRequest=await oauth.parseAuthRequest(request);
  const details=await oauth.describeConsent(authRequest);
  if(!allowed(details.scope,env,user.id))return error("Permissão não disponível no piloto.",400);
  const consent=await oauth.beginConsent(authRequest);
  if(!handleValid(consent.handle))return error("Autorização inválida.",503);
  const key=await digest(consent.handle);
  const r=await db.prepare("INSERT INTO migration_oauth_consent_pilot(handle_hash,owner_id,expires_at_ms,scope_json) VALUES(?,?,?,?)").bind(key,user.id,Date.now()+600000,JSON.stringify(details.scope)).run();
  if(!r.success)return error("Não foi possível iniciar autorização.",503);
  const h=new Headers(consent.headers);
  for(const [k,v] of Object.entries(H))h.set(k,v);
  h.set("Content-Type","text/html; charset=utf-8");
  return new Response(renderConsent(details,consent.handle,user.email),{headers:h});
 }
 if(request.headers.get("origin")!==u.origin||request.headers.get("sec-fetch-site")==="cross-site")return error("Origem não permitida.",403);
 if(!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded"))return error("Formulário inválido.",415);
 const reader=request.body?.getReader();if(!reader)return error("Formulário inválido.",400);
 const decoder=new TextDecoder();let raw="",size=0;
 for(;;){const p=await reader.read();if(p.done)break;size+=p.value.byteLength;if(size>4096){await reader.cancel();return error("Formulário inválido.",413);}raw+=decoder.decode(p.value,{stream:true});}
 const form=new URLSearchParams(raw+decoder.decode());
 const handle=form.get("handle"),decision=form.get("decision");
 if(form.size!==2||form.getAll("handle").length!==1||!handleValid(handle)||!["approve","deny"].includes(decision))return error("Autorização inválida.",400);
 // Bind one-time consent to the authenticated user, even if another account
 // signs in in the same browser while the approval page is open.
 const consumed=await db.prepare("DELETE FROM migration_oauth_consent_pilot WHERE handle_hash=? AND owner_id=? AND expires_at_ms>? RETURNING owner_id,scope_json").bind(await digest(handle),user.id,Date.now()).first();
 if(consumed?.owner_id!==user.id)return error("Autorização expirada ou sessão alterada.",403);
 if(decision==="deny"){
  const denied=await oauth.denyConsent(request,handle);
  const h=new Headers(denied.headers);for(const [k,v] of Object.entries(H))h.set(k,v);return new Response(null,{status:302,headers:h});
 }
 let scope;try{scope=JSON.parse(consumed.scope_json);}catch{return error("Permissão inválida.",400);}
 if(!allowed(scope,env,user.id))return error("Permissão não disponível.",403);
 const approved=await oauth.approveConsent(request,handle,{scope});
 if(!sameScopes(approved.request.scope,scope))return error("Permissão inválida.",400);
 if(!await checkEligibility(env,user.id))return error("Conta não autorizada.",403);
 const completed=await oauth.completeAuthorization({request:approved.request,userId:user.id,metadata:{},scope,props:{userId:user.id},revokeExistingGrants:false});
 const h=new Headers(approved.headers);for(const [k,v] of Object.entries(H))h.set(k,v);
 h.set("Location",completed.redirectTo);
 return new Response(null,{status:302,headers:h});
}

export async function pilotAccountStatus(request,env){
 const u=new URL(request.url);
 if(u.origin!=="https://staging.streammonitor.site"||u.pathname!=="/oauth-pilot/account"||u.search||request.method!=="GET")return error("Consulta inválida.",400);
 if(env.MIGRATION_OAUTH_PILOT!=="true"||!env.CORE||!env.MIGRATION_DB)return error("Integração indisponível.",503);
 const user=await session(request,env);
 if(!user)return error("Sessão necessária.",401);
 if(!await eligible(env,user.id))return error("Conta não autorizada para este teste.",403);
 return Response.json({mode:"STAGING_PILOT",available:true,endpoint:"https://staging.streammonitor.site/mcp-pilot",syntheticWrites:writeEnabled(env,user.id)},{headers:H});
}
