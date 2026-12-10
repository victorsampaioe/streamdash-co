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

/* ---- Automatic player cutout for the "Cards com jogador" art (TheSportsDB, key only in this worker) ---- */
const TSDB="https://www.thesportsdb.com/api/v1/json/";
const norm=v=>String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const canon=v=>norm(v).replace(/\b(fc|ec|sc|cf|ac|afc|cd|ca|se|football club|futebol clube|clube)\b/g," ").replace(/\s+/g," ").trim();
// Fixture names arrive in Portuguese; TheSportsDB searches by its own (English) names.
const PT_EN={"inter de milao":"Inter Milan","internazionale":"Inter Milan","milan":"AC Milan","atletico de madrid":"Atletico Madrid","atl de madrid":"Atletico Madrid","bayern de munique":"Bayern Munich","bayern munique":"Bayern Munich","olympique de marselha":"Marseille","marselha":"Marseille","monaco":"Monaco","porto":"FC Porto","sporting":"Sporting CP","psv":"PSV Eindhoven","leipzig":"RB Leipzig","rb leipzig":"RB Leipzig","psg":"Paris SG","paris saint germain":"Paris SG","tottenham":"Tottenham Hotspur","newcastle":"Newcastle United","west ham":"West Ham United","wolves":"Wolverhampton Wanderers","eintr frankfurt":"Eintracht Frankfurt","atletico mineiro":"Atletico Mineiro","atletico mg":"Atletico Mineiro","athletico pr":"Athletico Paranaense","athletico paranaense":"Athletico Paranaense","vasco":"Vasco da Gama","bragantino":"Red Bull Bragantino","red bull bragantino":"Red Bull Bragantino","sport":"Sport Recife","remo":"Clube do Remo","inter":"Internacional","al ahli":"Al-Ahli","al nassr":"Al-Nassr","al hilal":"Al-Hilal","al ittihad":"Al-Ittihad","al taawoun":"Al-Taawoun","fenerbahce":"Fenerbahce","besiktas":"Besiktas"};
const tsdbHost=u=>{try{return /(^|\.)thesportsdb\.com$/.test(new URL(u).hostname);}catch{return false;}};
async function tsdb(env,path){
 const r=await fetch(TSDB+encodeURIComponent(String(env.THESPORTSDB_API_KEY).trim())+"/"+path,{redirect:"follow",signal:AbortSignal.timeout(9000),headers:{accept:"application/json","user-agent":"StreamMonitor/1.0"}});
 if(!tsdbHost(r.url))throw Error("tsdb redirect");
 if(!r.ok)throw Error("tsdb "+r.status);
 const t=await r.text();try{return JSON.parse(t);}catch{throw Error("tsdb non-json "+t.slice(0,60).replace(/\d{6,}/g,"#"));}
}
async function diag(env,step,e){try{await env.ASSETS.put("players/v1/diag.json",JSON.stringify({at:new Date().toISOString(),step,error:String(e?.message||e).slice(0,200)}),{httpMetadata:{contentType:"application/json"}});}catch{}}
const SPORTS={soccer:{api:"Soccer",prefix:"players/v1/team/"},basketball:{api:"Basketball",prefix:"players/v1/team-bkb/"}};
const imgUrl=(u,kind)=>typeof u==="string"&&new RegExp("^https:\\/\\/(r2\\.|www\\.)?thesportsdb\\.com\\/images\\/media\\/player\\/"+kind+"\\/").test(u)?u:"";
async function rosterFor(env,team,sport="soccer"){
 const S=SPORTS[sport]||SPORTS.soccer;
 const k=S.prefix+canon(team).replace(/ /g,"-").slice(0,80)+".json";
 const hit=await env.ASSETS.get(k);
 if(hit){const v=await hit.json().catch(()=>null);if(v&&v.v===2&&Date.now()-v.at<24*3600e3)return v.players;}
 const names=[...new Set([PT_EN[norm(team)],PT_EN[canon(team)],team,norm(team)].filter(Boolean))];
 let found=null;
 for(const q of names){
  const r=await tsdb(env,"searchteams.php?t="+encodeURIComponent(q));
  const list=(r.teams||[]).filter(t=>t.strSport===S.api);
  const want=canon(q);
  found=list.find(t=>[t.strTeam,t.strTeamAlternate,t.strTeamShort].some(v=>v&&String(v).split(",").some(x=>canon(x)===want)))||(list.length===1?list[0]:null);
  if(found)break;
 }
 let players=[];
 if(found&&/^\d+$/.test(String(found.idTeam))){
  const r=await tsdb(env,"lookup_all_players.php?id="+found.idTeam);
  players=(r.player||[]).map(p=>({id:String(p.idPlayer),name:String(p.strPlayer||""),pos:String(p.strPosition||""),num:String(p.strNumber||""),loved:Number(p.intLoved)||0,cutout:imgUrl(p.strCutout,"cutout"),render:imgUrl(p.strRender,"render")}))
   .filter(p=>(p.cutout||p.render)&&!/manager|coach|goalkeeper/i.test(p.pos));
 }
 await env.ASSETS.put(k,JSON.stringify({v:2,at:Date.now(),team:found?.strTeam||null,players}),{httpMetadata:{contentType:"application/json"}});
 return players;
}
// "Main player": attackers first, then shirt numbers 10/9/7/11, then fan likes on TheSportsDB.
function playerScore(p,sport){
 const pos=p.pos.toLowerCase();
 if(sport==="basketball")return (/forward|guard/.test(pos)?20:/center/.test(pos)?12:0)+Math.min(40,p.loved*4)+(p.render?5:0);
 return (/forward|striker|attacker|winger/.test(pos)?40:/attacking midfield/.test(pos)?25:/midfield/.test(pos)?10:0)
  +({"10":22,"9":20,"7":16,"11":12}[p.num]||0)+Math.min(30,p.loved*3);
}
const pickKey=(h,a,sport,kind)=>"players/v1/pick/"+(sport==="soccer"&&kind==="cutout"?"":sport+"-"+kind+"/")+[h,a].map(t=>canon(t).replace(/ /g,"-").slice(0,60)).join("__")+".json";
async function idSet(env,name){const o=await env.ASSETS.get("players/v1/"+name+".json");const v=o?await o.json().catch(()=>[]):[];return new Set(Array.isArray(v)?v.map(String):[]);}
async function playerImage(env,home,away,reject,sport="soccer",kind="cutout"){
 if(!env.THESPORTSDB_API_KEY)return {status:503,error:"Chave do TheSportsDB não configurada."};
 if(!SPORTS[sport])sport="soccer";if(kind!=="render")kind="cutout";
 const teams=[home,away].map(v=>String(v||"").trim().slice(0,80)).filter(v=>v.length>=2);
 if(teams.length!==2)return {status:400,error:"Times inválidos."};
 // An image reported as unusable by the renderer ("head only", tiny render) is never used again, for anybody.
 const setName=kind==="render"?"badrender":"headonly";
 const bad=await idSet(env,setName);
 if(reject&&/^\d{1,12}$/.test(reject)&&!bad.has(reject)){bad.add(reject);await env.ASSETS.put("players/v1/"+setName+".json",JSON.stringify([...bad].slice(-3000)),{httpMetadata:{contentType:"application/json"}});}
 const pk=pickKey(teams[0],teams[1],sport,kind);
 let all=[],complete=true;
 for(const [i,t] of teams.entries()){
  try{for(const p of await rosterFor(env,t,sport))all.push({...p,sc:playerScore(p,sport)+(i===0?1:0)});}
  catch(e){complete=false;await diag(env,"roster "+t,e);}
 }
 all=all.filter(p=>p[kind]&&!bad.has(p.id)).sort((x,y)=>y.sc-x.sc||x.id.localeCompare(y.id));
 // Same game → same player every time: the first good choice is saved.
 let best=null;
 const saved=await env.ASSETS.get(pk);
 if(saved){const v=await saved.json().catch(()=>null);best=all.find(p=>p.id===String(v?.id))||null;}
 if(!best)best=all[0]||null;
 if(!best)return {status:404,error:"Nenhum jogador com foto para este jogo."};
 if(complete)await env.ASSETS.put(pk,JSON.stringify({id:best.id,name:best.name,at:Date.now()}),{httpMetadata:{contentType:"application/json"}});
 const ik="players/v1/img/"+best.id.replace(/\D/g,"")+(kind==="render"?"-render":"")+".png";
 let obj=await env.ASSETS.get(ik);
 if(!obj){
  const r=await fetch(best[kind],{redirect:"follow",signal:AbortSignal.timeout(12000)});
  if(!tsdbHost(r.url)){await diag(env,"image",Error("redirect "+r.url));return {status:502,error:"Foto indisponível."};}
  const type=(r.headers.get("content-type")||"").split(";")[0];
  if(!r.ok||!/^image\/(png|webp)$/.test(type)){await diag(env,"image",Error(r.status+" "+type));return {status:502,error:"Foto indisponível."};}
  const buf=await r.arrayBuffer();if(buf.byteLength>4e6)return {status:502,error:"Foto muito grande."};
  await env.ASSETS.put(ik,buf,{httpMetadata:{contentType:type}});
  obj=await env.ASSETS.get(ik);
 }
 return {obj,name:best.name,id:best.id};
}
async function playerResponse(env,req,h){
 const u=new URL(req.url),q=u.searchParams;
 const r=await playerImage(env,q.get("home"),q.get("away"),q.get("reject")||"",q.get("sport")||"soccer",q.get("kind")||"cutout");
 if(!r.obj)return Response.json({error:r.error},{status:r.status,headers:h});
 return new Response(r.obj.body,{headers:{...h,"content-type":r.obj.httpMetadata?.contentType||"image/png","x-player":encodeURIComponent(r.name),"x-player-id":r.id,"Access-Control-Expose-Headers":"x-player, x-player-id"}});
}
export default {async fetch(req,env){
 const origin=req.headers.get("origin")||"";const h={"Access-Control-Allow-Origin":origins.has(origin)?origin:"https://streammonitor.site","Access-Control-Allow-Methods":"GET, PUT, OPTIONS","Access-Control-Allow-Headers":"authorization, apikey, content-type","Vary":"Origin","Cache-Control":"private, no-store"};
 const reply=(v,status=200)=>Response.json(v,{status,headers:h});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});
 if(origin&&!origins.has(origin))return reply({error:"Origem não permitida."},403);
 try{
 if(req.method==="GET"&&await waAuthorized(req)){
  if(new URL(req.url).pathname==="/player")return playerResponse(env,req,h);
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
  let allowed=Array.isArray(subscriptions)&&subscriptions.length===1&&subscriptions[0].status==="active"&&["monthly","quarterly","yearly","basic","reseller"].includes(subscriptions[0].plan)&&Date.parse(subscriptions[0].expires_at)>Date.now();
  if(!allowed){
   const roleOf=async(_role)=>{const r=await fetch(root+"/rest/v1/rpc/has_role",{method:"POST",headers:{...headers,"content-type":"application/json"},body:JSON.stringify({_user_id:user.id,_role}),signal:AbortSignal.timeout(6000)});return r.ok&&await r.json()===true;};
   const [reseller,subReseller,wallet]=await Promise.all([roleOf("reseller"),roleOf("sub_reseller"),get("/rest/v1/reseller_wallet?select=credits&reseller_id=eq."+uid+"&limit=2")]);
   if(!wallet.ok)return reply({error:"Não foi possível confirmar saldo."},503);
   const wallets=await wallet.json();allowed=(reseller||subReseller)&&Array.isArray(wallets)&&wallets.length===1&&Number(wallets[0].credits)>0;
  }
  if(!allowed)return reply({error:"Assinatura ativa necessária."},403);
 }

 const u=new URL(req.url),theme=u.pathname.slice(1);
 if(req.method==="GET"&&u.pathname==="/player")return playerResponse(env,req,h);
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