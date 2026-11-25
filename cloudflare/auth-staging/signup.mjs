// Isolated verified registration. Not an import path for existing customer identities.
// Delivery must be explicitly enabled on a dedicated test origin and database.
import {normalizeEmail,sha256,randomToken,hashPassword} from "./auth-core.mjs";
const validEmail=e=>typeof e==="string"&&e.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const validToken=t=>typeof t==="string"&&/^[A-Za-z0-9_-]{43}$/.test(t);
const validPassword=p=>typeof p==="string"&&p.length>=8&&p.length<=1024;
const TTL=30*60*1000;
export function signupEnabled(env,origin){
 if(env.SIGNUP_ENABLED!=="true"||env.TRANSFER_ENABLED==="true"||env.SIGNUP_ISOLATED_DATABASE!=="true"||!env.EMAIL||typeof env.EMAIL.send!=="function")return false;
 try{const target=new URL(env.SIGNUP_ORIGIN);return target.protocol==="https:"&&target.origin===env.SIGNUP_ORIGIN&&target.origin===origin&&target.hostname!=="streammonitor.site"&&target.hostname!=="www.streammonitor.site"&&String(env.ALLOWED_ORIGINS??"").split(",").map(x=>x.trim()).includes(origin)}catch{return false}
}
const allowed=(env,email)=>String(env.STAGING_ALLOWED_EMAILS??"").split(",").map(x=>x.trim().toLowerCase()).includes(email);
export async function requestSignup({env,store,origin,email,ip,now=Date.now()}){
 if(!signupEnabled(env,origin))return {status:503,body:{error:"signup_disabled"}};
 const generic={status:202,body:{ok:true}};
 if(typeof email!=="string"||email.length>254||!ip)return generic;
 email=normalizeEmail(email);if(!validEmail(email))return generic;
 const window=Math.floor(now/900000)*900000;
 const [a,b]=await Promise.all([store.recoveryRate(await sha256("signup-email:"+email),window),store.recoveryRate(await sha256("signup-ip:"+ip),window)]);
 if(a>3||b>20||!allowed(env,email)||await store.getUserByEmail(email))return generic;
 // No password is accepted before mailbox ownership is proved.
 const token=randomToken(),id=await sha256(token);
 await store.insertSignup({id,email,expires_at:now+TTL,created_at:now});
 const link=new URL("/auth/signup/form",origin);link.hash="token="+token;
 try{await env.EMAIL.send({from:"acesso@notify.streammonitor.site",to:email,subject:"Confirmar cadastro — Stream Monitor (teste)",text:"Confirme seu cadastro no ambiente de teste em até 30 minutos: "+link.toString()+"\nSe não solicitou, ignore."});}
 catch{await store.invalidateSignup(id,now);}
 return generic;
}
export async function completeSignup({env,store,origin,token,password,now=Date.now()}){
 if(!signupEnabled(env,origin))return {status:503,body:{error:"signup_disabled"}};
 const invalid={status:400,body:{error:"invalid_signup"}};
 if(!validToken(token)||!validPassword(password))return invalid;
 const id=await sha256(token),challenge=await store.getSignup(id);
 if(!challenge||challenge.used_at!==null||challenge.expires_at<=now||!allowed(env,challenge.email))return invalid;
 const userId=crypto.randomUUID(),passwordHash=await hashPassword(password);
 const ok=await store.completeSignup(id,userId,passwordHash,now);
 return ok?{status:200,body:{ok:true}}:invalid;
}
export function signupForm(){
 const nonce=crypto.randomUUID().replaceAll("-","");
 const html='<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="referrer" content="no-referrer"><title>Confirmar cadastro de teste</title><body><main><h1>Confirmar cadastro de teste</h1><p>Crie a senha somente após receber este link. Nenhum acesso ao site principal será criado.</p><form id="signup"><label>Senha <input id="password" type="password" required minlength="8" maxlength="1024" autocomplete="new-password"></label><label>Confirme a senha <input id="confirmation" type="password" required minlength="8" maxlength="1024" autocomplete="new-password"></label><button>Confirmar cadastro</button></form><p id="message" role="status"></p></main><script nonce="'+nonce+'">const token=new URLSearchParams(location.hash.slice(1)).get("token")||"";history.replaceState(null,"",location.pathname);const form=document.getElementById("signup"),message=document.getElementById("message"),password=document.getElementById("password"),confirmation=document.getElementById("confirmation");if(!/^[A-Za-z0-9_-]{43}$/.test(token)){form.hidden=true;message.textContent="Link inválido."}form.addEventListener("submit",async e=>{e.preventDefault();if(password.value!==confirmation.value){message.textContent="As senhas são diferentes.";return}const button=form.querySelector("button");button.disabled=true;try{const c=await fetch("/auth/csrf",{cache:"no-store",credentials:"same-origin"});if(!c.ok)throw Error();const {csrf}=await c.json();const r=await fetch("/auth/signup/complete",{method:"POST",headers:{"content-type":"application/json","x-csrf-token":csrf},credentials:"same-origin",body:JSON.stringify({token,password:password.value})});if(!r.ok)throw Error();form.hidden=true;message.textContent="Cadastro de teste confirmado. Entre com sua senha."}catch{message.textContent="Não foi possível confirmar o cadastro. Solicite outro link."}finally{password.value="";confirmation.value="";button.disabled=false}});</script></body></html>';
 return new Response(html,{headers:{"content-type":"text/html; charset=utf-8","cache-control":"private, no-store","referrer-policy":"no-referrer","x-content-type-options":"nosniff","x-frame-options":"DENY","content-security-policy":"default-src 'none'; script-src 'nonce-"+nonce+"'; connect-src 'self'; form-action 'none'; frame-ancestors 'none'","x-robots-tag":"noindex,nofollow"}});
}
