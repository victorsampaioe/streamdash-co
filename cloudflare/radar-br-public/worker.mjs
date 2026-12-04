// Independent public-reference measurements. Never send customers' DNS to Globalping.
const TARGET="streammonitor.site",API="https://api.globalping.io/v1/measurements";
const CITIES={"ji parana":"Norte","formoso do araguaia":"Norte","fortaleza":"Nordeste","teresina":"Nordeste","feira de santana":"Nordeste","camacari":"Nordeste","sinop":"Centro-Oeste","goiatuba":"Centro-Oeste","sao paulo":"Sudeste","campinas":"Sudeste","porto alegre":"Sul","campo mourao":"Sul","itajai":"Sul","maceio":"Nordeste","maringa":"Sul","iturama":"Sudeste","rio de janeiro":"Sudeste","londrina":"Sul","sao jose do rio preto":"Sudeste","sao carlos":"Sudeste","cotia":"Sudeste","jundiai":"Sudeste","blumenau":"Sul","florianopolis":"Sul","curitiba":"Sul","bento goncalves":"Sul"};
// Five geographic reference tests + five targeted access-network probes (10 max per round).
// No Oi/Brisanet probe observed in the current inventory. V.tal is NOT treated as Oi.
export const locations=[
 ...["Ji Parana","Fortaleza","Sinop","Sao Paulo","Porto Alegre"].map(city=>({country:"BR",city,limit:1})),
 {country:"BR",city:"Maceio",asn:28573,limit:1},
 {country:"BR",city:"Sao Paulo",asn:27699,limit:1},
 {country:"BR",city:"Campo Mourao",asn:26615,limit:1},
 {country:"BR",city:"Maringa",asn:8167,limit:1},
 {country:"BR",city:"Iturama",asn:53006,limit:1}
];
const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"};
const safe=(v,n=100)=>typeof v==="string"?v.replace(/[\u0000-\u001f\u007f]/g,"").slice(0,n):"";
const normalize=v=>safe(v).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[-']/g," ").replace(/\s+/g," ").trim();
export function summarize(payload){
 if(payload?.status!=="finished"||!Array.isArray(payload.results))return null;
 const groups=new Map();
 for(const x of payload.results.slice(0,10)){
  const p=x.probe?.location??x.probe,r=x.result,s=r?.stats;
  if(p?.country!=="BR")continue;
  const city=safe(p.city),region=CITIES[normalize(city)],network=safe(p.network),asn=Number(p.asn);
  if(!region||!network||!Number.isSafeInteger(asn)||asn<=0)continue;
  const valid=r?.status==="finished"&&Number.isFinite(s?.loss)&&s.loss>=0&&s.loss<=100&&Number.isInteger(s?.total)&&s.total>0&&Number.isInteger(s?.rcv)&&s.rcv>=0&&s.rcv<=s.total;
  const loss=valid?Math.round(s.loss*10)/10:null,latency=valid&&s.rcv>0&&Number.isFinite(s.avg)&&s.avg>=0?Math.round(s.avg*10)/10:null;
  const k=region+"|"+normalize(city)+"|"+asn;const a=groups.get(k)??{region,city,network,asn,tests:0,answered:0,lossSum:0,lossN:0,latencySum:0,latencyN:0};
  a.tests++;if(valid&&s.rcv>0)a.answered++;if(loss!==null){a.lossSum+=loss;a.lossN++;}if(latency!==null){a.latencySum+=latency;a.latencyN++;}groups.set(k,a);
 }
 return [...groups.values()].map(({lossSum,lossN,latencySum,latencyN,...a})=>({...a,lossPct:lossN?Math.round(10*lossSum/lossN)/10:null,latencyMs:latencyN?Math.round(10*latencySum/latencyN)/10:null,validTests:lossN}));
}
async function run(env,now=Date.now()){
 const slot=Math.floor(now/300000);
 const lock=await env.DNS_DB.prepare("INSERT OR IGNORE INTO radar_br_public_ping(slot,started_ms,status) VALUES(?,?,'pending')").bind(slot,now).run();
 if(lock.meta.changes!==1)return;
 let status="error",rows=null;
 try{
  const r=await fetch(API,{method:"POST",redirect:"manual",headers:{"Content-Type":"application/json",Accept:"application/json","User-Agent":"StreamMonitor/1.0 (https://streammonitor.site)"},body:JSON.stringify({type:"ping",target:TARGET,locations,measurementOptions:{packets:4}}),signal:AbortSignal.timeout(8000)});
  if(r.status===429){status="rate_limited";return;}
  if(!r.ok){status="provider_http_"+r.status;return;}
  const j=await r.json();if(typeof j.id!=="string"||! /^[A-Za-z0-9_-]{8,80}$/.test(j.id))return;
  for(let i=0;i<5;i++){
   await new Promise(resolve=>setTimeout(resolve,2200));
   const q=await fetch(API+"/"+encodeURIComponent(j.id),{headers:{Accept:"application/json"},redirect:"manual",signal:AbortSignal.timeout(5000)});
   if(!q.ok){status="provider_http_"+q.status;break;}
   const p=await q.json();rows=summarize(p);if(rows!==null){status="finished";break;}
  }
  if(rows===null&&status==="error")status="timeout";
 }catch{status="provider_unavailable";}
 finally{await env.DNS_DB.prepare("UPDATE radar_br_public_ping SET status=?,payload=?,finished_ms=? WHERE slot=?").bind(status,rows===null?null:JSON.stringify(rows),Date.now(),slot).run();await env.DNS_DB.prepare("DELETE FROM radar_br_public_ping WHERE slot<?").bind(slot-288).run();}
}
export default {async scheduled(event,env,ctx){ctx.waitUntil(run(env,event.scheduledTime));},async fetch(request,env){
 const u=new URL(request.url),origin=request.headers.get("Origin");
 if(origin&&!["https://streammonitor.site","https://www.streammonitor.site"].includes(origin))return new Response(null,{status:403,headers});
 const h={...headers,...(origin?{"Access-Control-Allow-Origin":origin,Vary:"Origin"}:{})};
 if(u.pathname!=="/snapshot"||u.search||request.method!=="GET")return new Response(null,{status:404,headers:h});
 try{
  const now=Date.now();const latest=await env.DNS_DB.prepare("SELECT status,finished_ms,payload FROM radar_br_public_ping WHERE status='finished' AND finished_ms BETWEEN ? AND ? ORDER BY slot DESC LIMIT 1").bind(now-900000,now).first();
  const last=await env.DNS_DB.prepare("SELECT status FROM radar_br_public_ping ORDER BY slot DESC LIMIT 1").first();
  return Response.json({ok:true,target:TARGET,kind:"reference_ping",asOf:latest?new Date(latest.finished_ms).toISOString():null,rows:latest?JSON.parse(latest.payload):[],collectorStatus:last?.status??"awaiting_first_run",intervalMinutes:5},{headers:h});
 }catch{return Response.json({ok:false,error:"unavailable"},{status:503,headers:h});}
}};
