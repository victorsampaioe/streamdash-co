import {supabaseAdmin} from "@/integrations/supabase/client.server";
import {evaluate,paidAccess,RADAR_SOURCE,type Track,type Sample} from "./radar-network-alert-policy";
const db=supabaseAdmin as any;
const CHECKPOINT="radar_network_alert_checkpoint_v1";
const esc=(s:string)=>s.replace(/[<>&]/g,c=>({"<":"&lt;",">":"&gt;","&":"&amp;"}[c]!));
export async function radarPaidOwners(ids:string[]){
 const eligible=new Set<string>();
 for(let i=0;i<ids.length;i+=100){
  const group=ids.slice(i,i+100);
  const [s,p,w,r]=await Promise.all([db.from("subscriptions").select("user_id,plan,status,expires_at").in("user_id",group).eq("status","active").gt("expires_at",new Date().toISOString()),db.from("profiles").select("id,is_reseller,credits").in("id",group),db.from("reseller_wallet").select("reseller_id,credits").in("reseller_id",group),db.from("user_roles").select("user_id,role").in("user_id",group)]);
  if([s,p,w,r].some(x=>x.error))throw Error("radar_entitlement_lookup_failed");
  for(const id of group)if(paidAccess((s.data??[]).filter((x:any)=>x.user_id===id),(p.data??[]).find((x:any)=>x.id===id),(w.data??[]).find((x:any)=>x.reseller_id===id),(r.data??[]).filter((x:any)=>x.user_id===id)))eligible.add(id);
 }
 return eligible;
}
export async function radarRecipientStillActive(channelId:string|null,target:string,event:string|null){
 const slot=Number(event?.split(":")[0]);
 if(!channelId||!Number.isSafeInteger(slot)||Date.now()-slot*300000>3600000||slot*300000>Date.now())return false;
 const {data:ch,error}=await db.from("alert_channels").select("owner_id,target,enabled,kind").eq("id",channelId).maybeSingle();
 if(error)throw Error("radar_channel_lookup_failed");
 if(!ch||!ch.enabled||ch.kind!=="telegram"||ch.target.trim()!==target.trim())return false;
 return (await radarPaidOwners([ch.owner_id])).has(ch.owner_id);
}
export async function enqueueRadarNetworkAlerts(){
 const r=await fetch("https://streammonitor-radar-br-probes.victorsampaio133.workers.dev/snapshot",{cache:"no-store",signal:AbortSignal.timeout(6000)});
 if(!r.ok)return;
 const snap=await r.json(),time=Date.parse(snap.asOf??"");
 if(snap.ok!==true||snap.target!=="streammonitor.site"||snap.kind!=="reference_ping"||snap.collectorStatus!=="finished"||!Number.isFinite(time)||Date.now()-time>420000||time>Date.now()||!Array.isArray(snap.rows)||snap.rows.length>10)return;
 const slot=Math.floor(time/300000);
 const {data:state,error}=await db.from("app_settings").select("value").eq("key",CHECKPOINT).maybeSingle();
 if(error)throw Error("radar_checkpoint_lookup_failed");
 const previous=(state?.value??{}) as Record<string,Track>;
 const rows=(snap.rows as Sample[]).filter(x=>x&&typeof x.city==="string"&&x.city.length<=100&&typeof x.region==="string"&&x.region.length<=40);
 const {next,events}=evaluate(rows,previous,slot);
 if(!Object.keys(next).some(k=>next[k]!==previous[k]))return;
 if(events.length){
  const channels:any[]=[];
  for(let offset=0;offset<10000;offset+=250){
   const {data,error}=await db.from("alert_channels").select("id,owner_id,target").eq("enabled",true).eq("kind","telegram").order("id").range(offset,offset+249);
   if(error)throw Error("radar_recipients_lookup_failed");
   channels.push(...(data??[]));if((data??[]).length<250)break;if(offset===9750)throw Error("radar_recipient_limit");
  }
  const active=await radarPaidOwners([...new Set<string>(channels.map(c=>c.owner_id))]);
  const selected=new Map<string,any>(),seen=new Set<string>();
  const ownersByChat=new Map<string,Set<string>>();
  for(const c of channels){const chat=String(c.target??"").trim();if(!/^[1-9][0-9]{4,15}$/.test(chat))continue;const owners=ownersByChat.get(chat)??new Set<string>();owners.add(c.owner_id);ownersByChat.set(chat,owners);}
  for(const c of channels){const chat=String(c.target??"").trim();if(!active.has(c.owner_id)||seen.has(c.owner_id)||!/^[1-9][0-9]{4,15}$/.test(chat)||selected.has(chat)||ownersByChat.get(chat)?.size!==1)continue;selected.set(chat,c);seen.add(c.owner_id);}
  const message=["⚠️ <b>RADAR BRASIL — Possível instabilidade de conexão</b>","",...events.map(e=>"🌐 "+esc(e.name)+" · "+esc(e.city)+" / "+esc(e.region)+"\nPerda de pacotes: "+e.loss+"% na última amostra."),"","Duas rodadas consecutivas registraram perda no caminho até streammonitor.site, enquanto outras redes responderam. Isso não confirma queda de toda a operadora nem dos canais.","Acompanhe: https://streammonitor.site/app/radar-bloqueios"].join("\n");
  const key=events.map(e=>e.key+":"+e.episode).sort().join("|");
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(key)))).map(v=>v.toString(16).padStart(2,"0")).join("");
  const queue=[...selected.values()].map(c=>({idempotency_key:RADAR_SOURCE+":"+digest+":"+c.owner_id,source:RADAR_SOURCE,target:c.target,text:message,status:"pending",attempts:0,max_attempts:5,next_attempt_at:new Date().toISOString(),channel_id:c.id,alert_event:slot+":"+digest}));
  for(let i=0;i<queue.length;i+=100){const {error}=await db.from("telegram_outbox").upsert(queue.slice(i,i+100),{onConflict:"idempotency_key",ignoreDuplicates:true});if(error)throw Error("radar_enqueue_failed");}
 }
 const {error:save}=await db.from("app_settings").upsert({key:CHECKPOINT,value:next,updated_at:new Date().toISOString()},{onConflict:"key"});if(save)throw Error("radar_checkpoint_write_failed");
}
