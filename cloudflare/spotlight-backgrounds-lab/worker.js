const origins=new Set(["https://streammonitor.site","https://www.streammonitor.site","https://staging.streammonitor.site","https://streamdash-co.lovable.app","https://streammonitor-cloudflare-preview.pages.dev"]);
const themes=new Set(["red","black","blue","purple"]);const root="https://yiwyfiaqehhmngqngxvx.supabase.co";
// WhatsApp daily-art renderer: short-lived token signed by the WhatsApp worker (ECDSA P-256), read-only.
const WA_PUBLIC_JWK={kty:"EC",crv:"P-256",x:"1Dy8pwhlDnaAtX9Q3OKH9KJ7lwwTD-jQbZaTQpMcO0o",y:"wWBXVp_6_X8jmjiZg1h9akRLy5XNOZRX4NJTuhJEDK0"};
async function waAuthorized(request){
  const bearer=request.headers.get("authorization")||"";
  const m=/^([A-Za-z0-9_-]{10,800})\.([a-f0-9]{128})$/i.exec(request.headers.get("x-wa-auth")||(bearer.startsWith("WA ")?bearer.slice(3):""));
  if(!m)return false;
  try{
    const key=await crypto.subtle.importKey("jwk",{...WA_PUBLIC_JWK,ext:true},{name:"ECDSA",namedCurve:"P-256"},false,["verify"]);
    const sig=new Uint8Array(m[2].match(/.{2}/g).map(h=>parseInt(h,16)));
    if(!await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},key,sig,new TextEncoder().encode(m[1])))return false;
    const b=m[1].replace(/-/g,"+").replace(/_/g,"/");
    const p=JSON.parse(atob(b+"===".slice((b.length+3)%4)));
    return Number.isFinite(p?.exp)&&p.exp>Date.now()&&p.exp<Date.now()+3600000;
  }catch{return false;}
}
export default {async fetch(req,env){
 const origin=req.headers.get("origin")||"";const h={"Access-Control-Allow-Origin":origins.has(origin)?origin:"https://streammonitor.site","Access-Control-Allow-Methods":"GET, PUT, OPTIONS","Access-Control-Allow-Headers":"authorization, apikey, content-type","Vary":"Origin","Cache-Control":"private, no-store"};
 const reply=(v,status=200)=>Response.json(v,{status,headers:h});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});
 if(origin&&!origins.has(origin))return reply({error:"Origem não permitida."},403);
 try{
 if(req.method==="GET"&&await waAuthorized(req)){
  const t=new URL(req.url).pathname.slice(1);if(!themes.has(t))return reply({error:"Tema inválido."},404);
  const o=await env.ASSETS.get("spotlight-lab/v1/"+t);if(!o)return reply({error:"Fundo ainda não cadastrado."},404);
  return new Response(o.body,{headers:{...h,"content-type":o.httpMetadata?.contentType||"image/jpeg"}});
 }
 const auth=req.headers.get("authorization"),key=req.headers.get("apikey");
 if(!auth?.startsWith("Bearer ")||!key)return reply({error:"Sessão necessária."},401);
 const headers={authorization:auth,apikey:key};
 const session=await fetch(root+"/auth/v1/user",{headers,signal:AbortSignal.timeout(6000)});
 if(!session.ok)return reply({error:"Sessão inválida."},401);
 const user=await session.json();if(!user.id)return reply({error:"Sessão inválida."},401);
 const role=await fetch(root+"/rest/v1/rpc/has_role",{method:"POST",headers:{...headers,"content-type":"application/json"},body:JSON.stringify({_user_id:user.id,_role:"admin"}),signal:AbortSignal.timeout(6000)});
 const admin=role.ok&&await role.json()===true;
 if(!role.ok)return reply({error:"Não foi possível confirmar acesso."},503);
 if(!admin){
  if(req.method!=="GET")return reply({error:"Apenas administradores."},403);
  const uid=encodeURIComponent(user.id);
  const get=async(path)=>fetch(root+path,{headers,signal:AbortSignal.timeout(6000)});
  const sub=await get("/rest/v1/subscriptions?select=plan,status,expires_at&user_id=eq."+uid+"&limit=2");
  if(!sub.ok)return reply({error:"Não foi possível confirmar assinatura."},503);
  const subscriptions=await sub.json();
  let allowed=Array.isArray(subscriptions)&&subscriptions.length===1&&subscriptions[0].status==="active"&&["monthly","yearly","basic","reseller"].includes(subscriptions[0].plan)&&Date.parse(subscriptions[0].expires_at)>Date.now();
  if(!allowed){
   const roleOf=async(_role)=>{const r=await fetch(root+"/rest/v1/rpc/has_role",{method:"POST",headers:{...headers,"content-type":"application/json"},body:JSON.stringify({_user_id:user.id,_role}),signal:AbortSignal.timeout(6000)});return r.ok&&await r.json()===true;};
   const [reseller,subReseller,wallet]=await Promise.all([roleOf("reseller"),roleOf("sub_reseller"),get("/rest/v1/reseller_wallet?select=credits&reseller_id=eq."+uid+"&limit=2")]);
   if(!wallet.ok)return reply({error:"Não foi possível confirmar saldo."},503);
   const wallets=await wallet.json();allowed=(reseller||subReseller)&&Array.isArray(wallets)&&wallets.length===1&&Number(wallets[0].credits)>0;
  }
  if(!allowed)return reply({error:"Assinatura ativa necessária."},403);
 }

 const u=new URL(req.url),theme=u.pathname.slice(1);
 if(!themes.has(theme))return reply({error:"Tema inválido."},404);
 const objectKey="spotlight-lab/v1/"+theme;
 if(req.method==="GET"){const obj=await env.ASSETS.get(objectKey);if(!obj)return reply({error:"Fundo ainda não cadastrado."},404);return new Response(obj.body,{headers:{...h,"content-type":obj.httpMetadata?.contentType||"image/jpeg"}});}
 if(req.method!=="PUT")return reply({error:"Método inválido."},405);
 const max=8*1024*1024;if(Number(req.headers.get("content-length")||0)>max)return reply({error:"Máximo de 8 MB."},413);
 const reader=req.body?.getReader();if(!reader)return reply({error:"Imagem vazia."},400);
 let size=0;const chunks=[];while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();return reply({error:"Máximo de 8 MB."},413);}chunks.push(value);}
 const data=new Uint8Array(size);let offset=0;for(const chunk of chunks){data.set(chunk,offset);offset+=chunk.byteLength;}
 const str=(a,b)=>String.fromCharCode(...data.slice(a,b));const type=data[0]===255&&data[1]===216&&data[2]===255?"image/jpeg":[137,80,78,71,13,10,26,10].every((x,i)=>data[i]===x)&&str(12,16)==="IHDR"?"image/png":str(0,4)==="RIFF"&&str(8,12)==="WEBP"?"image/webp":null;
 if(!type||size<32)return reply({error:"Formato de imagem inválido."},400);
 await env.ASSETS.put(objectKey,data,{httpMetadata:{contentType:type}});return reply({ok:true,bytes:size});
 }catch{return reply({error:"Não foi possível acessar os fundos."},502);}
}};