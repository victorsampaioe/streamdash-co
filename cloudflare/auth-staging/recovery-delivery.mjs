import {sha256,normalizeEmail} from "./auth-core.mjs";
// Explicitly isolated: only a configured HTTPS staging origin is accepted. Never point at production.
export function recoveryEnabled(env,origin){
 if(env.RECOVERY_DELIVERY_ENABLED!=="true"||!env.EMAIL||typeof env.EMAIL.send!=="function"||!env.RECOVERY_ORIGIN)return false;
 try{const target=new URL(env.RECOVERY_ORIGIN);return target.protocol==="https:"&&target.origin===env.RECOVERY_ORIGIN&&target.origin===origin&&target.hostname!=="streammonitor.site"&&target.hostname!=="www.streammonitor.site"&&String(env.ALLOWED_ORIGINS??"").split(",").map(x=>x.trim().toLowerCase()).includes(origin.toLowerCase())}catch{return false}
}
export async function sendRecovery({auth,store,env,email,ip,origin,now=Date.now()}){
 if(!recoveryEnabled(env,origin))return {status:503,body:{error:"recovery_delivery_not_configured"}};
 const generic={status:202,body:{ok:true}};
 if(typeof email!=="string"||email.length>254||!ip)return generic;
 const normalized=normalizeEmail(email);
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized))return generic;
 const window=Math.floor(now/900000)*900000;
 const [a,b]=await Promise.all([store.recoveryRate(await sha256("recovery-email:"+normalized),window),store.recoveryRate(await sha256("recovery-ip:"+ip),window)]);
 if(a>3||b>20)return generic;
 const result=await auth.requestRecovery(normalized);
 if(!result._deliver)return generic;
 const token=result._deliver.token;
 const link=new URL("/auth/recover/form",origin);
 link.hash="token="+token;
 try{
  await env.EMAIL.send({from:"acesso@notify.streammonitor.site",to:normalized,subject:"Recuperação de senha — Stream Monitor (teste)",text:"Link de teste válido por 30 minutos: "+link.toString()+"\nIgnore se não solicitou. Isso não altera a senha do site principal."});
 }catch{await store.invalidateRecovery(await sha256(token),now);}
 return generic;
}
export function recoveryForm(){
 // The token is in the fragment, never in a GET request or server log. No external assets.
 const nonce=crypto.randomUUID().replaceAll("-","");
 const html='<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="referrer" content="no-referrer"><title>Redefinir senha de teste</title><body><main><h1>Redefinir senha de teste</h1><p>Não altera sua senha no site principal.</p><form id="reset"><label>Nova senha <input id="password" type="password" required minlength="8" maxlength="1024" autocomplete="new-password"></label><label>Confirme a senha <input id="confirmation" type="password" required minlength="8" maxlength="1024" autocomplete="new-password"></label><button>Salvar</button></form><p id="message" role="status"></p></main><script nonce="'+nonce+'">const token=new URLSearchParams(location.hash.slice(1)).get("token")||"";history.replaceState(null,"",location.pathname);const form=document.getElementById("reset"),message=document.getElementById("message"),password=document.getElementById("password"),confirmation=document.getElementById("confirmation");if(!/^[A-Za-z0-9_-]{43}$/.test(token)){form.hidden=true;message.textContent="Link inválido."}form.addEventListener("submit",async e=>{e.preventDefault();if(password.value!==confirmation.value){message.textContent="As senhas são diferentes.";return}const button=form.querySelector("button");button.disabled=true;try{const c=await fetch("/auth/csrf",{cache:"no-store",credentials:"same-origin"});if(!c.ok)throw Error();const {csrf}=await c.json();const r=await fetch("/auth/recover/complete",{method:"POST",headers:{"content-type":"application/json","x-csrf-token":csrf},credentials:"same-origin",body:JSON.stringify({token,password:password.value})});if(!r.ok)throw Error();form.hidden=true;message.textContent="Senha de teste atualizada. Entre novamente."}catch{message.textContent="Não foi possível redefinir a senha. Solicite um novo link."}finally{password.value="";confirmation.value="";button.disabled=false}});</script></body></html>';
 return new Response(html,{headers:{"content-type":"text/html; charset=utf-8","cache-control":"private, no-store","referrer-policy":"no-referrer","x-content-type-options":"nosniff","x-frame-options":"DENY","content-security-policy":"default-src 'none'; script-src 'nonce-"+nonce+"'; connect-src 'self'; form-action 'none'; frame-ancestors 'none'","x-robots-tag":"noindex,nofollow"}});
}
