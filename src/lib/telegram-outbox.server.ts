import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { billingReminderKeyboard,isPaidReminderPhase } from "./telegram-billing-policy";
import { nextBackoffSeconds, outboxKey, SEND_STARTED, DELIVERY_UNCERTAIN, telegramFailureAction } from "./telegram-outbox";

export class TelegramSendError extends Error {
  constructor(public status:number,public retryAfter:number|null,message:string,public confirmedRejected=false){super(message);}
}
function resolveTarget(target:string){
  let token=process.env.TELEGRAM_BOT_TOKEN??"";
  let chat=target.trim();
  if(chat.includes(":")){const [specific,chatId]=chat.split(":");token=specific;chat=chatId;}
  return {token,chat};
}
const RAFFLE_PRESENCE_EVENT="raffle_presence_reminder_20261202";
export async function rawTelegramSend(target:string,text:string,rafflePresenceButton=false,billingButton=false){
  const {token,chat}=resolveTarget(target);
  if(!token||!chat)throw new TelegramSendError(400,null,"telegram_configuration_missing",true);
  if(billingButton&&!/^[1-9][0-9]{4,15}$/.test(chat))throw new TelegramSendError(400,null,"billing_private_chat_required",true);
  const response=await fetch(`https://api.telegram.org/bot${token}/sendMessage`,{
    method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({chat_id:chat,text,parse_mode:"HTML",disable_web_page_preview:true,...(rafflePresenceButton?{reply_markup:{inline_keyboard:[[{text:"🎁 Confirmar presença",url:"https://streammonitor.site/app/sorteios"}]]}}:billingButton?{reply_markup:billingReminderKeyboard()}:{})}),
    signal:AbortSignal.timeout(10000)
  });
  const info=await response.json().catch(()=>null);
  if(!response.ok||info?.ok!==true){
    const status=Number.isInteger(info?.error_code)?info.error_code:response.ok?502:response.status;
    throw new TelegramSendError(status,
      Number.isFinite(Number(info?.parameters?.retry_after))?Number(info.parameters.retry_after):null,
      `telegram_http_${status}`,info?.ok===false&&Number.isInteger(info?.error_code));
  }
}
/**
 * Single, approved institutional launch. The media URL is constant and
 * same-site; subscribers are selected from their enabled Telegram channels.
 * Do not allow arbitrary URLs supplied in a queue payload.
 */
const BANNER_RELEASE_EVENT="vitrine_banner_release_20261115";
const BANNER_RELEASE_PHOTO="https://streamdash-co.lovable.app/examples/vitrine-banner-lancamento-20261115.jpg";
async function sendBannerReleasePhoto(target:string,caption:string){
  const {token,chat}=resolveTarget(target);
  if(!token||!chat)throw new TelegramSendError(400,null,"telegram_configuration_missing",true);
  const response=await fetch(`https://api.telegram.org/bot${token}/sendPhoto`,{
    method:"POST",
    headers:{"content-type":"application/json"},
    body:JSON.stringify({
      chat_id:chat,photo:BANNER_RELEASE_PHOTO,
      caption:caption.slice(0,900),parse_mode:"HTML",
    }),
    signal:AbortSignal.timeout(15000),
  });
  const info=await response.json().catch(()=>null);
  if(!response.ok||info?.ok!==true){
    throw new TelegramSendError(response.status,
      Number.isFinite(Number(info?.parameters?.retry_after))?Number(info.parameters.retry_after):null,
      `telegram_photo_http_${response.status}`,info?.ok===false&&Number.isInteger(info?.error_code));
  }
}
export type TelegramRetryMeta={
  idempotencyKey?:string; serverId?:string; incidentId?:string;
  channelId?:string; alertEvent?:string;
};
/** Idempotent per incident, event and recipient. Never treats queued as delivered. */
export async function enqueueTelegramRetry(
  target:string,text:string,err:unknown,source="alert",meta:TelegramRetryMeta={}
){
  const status=err instanceof TelegramSendError?err.status:0;
  const retryAfter=err instanceof TelegramSendError?err.retryAfter:null;
  const key=meta.idempotencyKey || await outboxKey(target,text);
  const action=err==null?"retry":telegramFailureAction(status,err instanceof TelegramSendError&&err.confirmedRejected,true,false);
  const dead=action!=="retry";
  const {error}=await supabaseAdmin.from("telegram_outbox" as any).upsert({
    idempotency_key:key.slice(0,200),target,text,source:source.slice(0,60),
    status:dead?"dead":"pending",attempts:err==null?0:1,max_attempts:7,
    last_error:action==="uncertain"?DELIVERY_UNCERTAIN:err==null?null:status?`telegram_http_${status}`:"telegram_transport_error",
    next_attempt_at:new Date(Date.now()+(err==null?0:nextBackoffSeconds(1,retryAfter)*1000)).toISOString(),
    server_id:meta.serverId??null,incident_id:meta.incidentId??null,
    channel_id:meta.channelId??null,alert_event:meta.alertEvent??null
  },{onConflict:"idempotency_key",ignoreDuplicates:true});
  if(error)throw new Error("telegram_retry_queue_write_failed");
  return {queued:!dead};
}
type OutboxItem={
  id:string;idempotency_key:string;source:string;target:string;text:string;attempts:number;max_attempts:number;
  server_id:string|null;incident_id:string|null;channel_id:string|null;alert_event:string|null;last_error:string|null;
};
/** Atomic claim avoids concurrent workers processing the same pending item. */
export async function processTelegramOutbox(limit=12){
  const {data,error}=await (supabaseAdmin as any).rpc("claim_telegram_outbox",{_limit:Math.max(1,Math.min(limit,20))});
  if(error)throw new Error("telegram_queue_claim_failed");
  const messages=(data??[]) as OutboxItem[];
  let sent=0,failed=0,dead=0;
  for(const item of messages){
    let sendStarted=false,accepted=false;
    // Compare the attempt number to avoid writing over a newer claim.
    const updateClaim=async(values:Record<string,unknown>)=>{
      const {data,error}=await (supabaseAdmin as any).from("telegram_outbox").update(values).eq("id",item.id).eq("status","processing").eq("attempts",item.attempts).select("id");
      if(error||data?.length!==1)throw Error("telegram_queue_claim_lost");
    };
    try{
      // A stale processing claim may have reached Telegram before the old worker stopped.
      if(item.last_error===SEND_STARTED||item.last_error===DELIVERY_UNCERTAIN){
        await updateClaim({status:"dead",last_error:DELIVERY_UNCERTAIN,updated_at:new Date().toISOString()});dead++;continue;
      }
      // Never send a time-sensitive offer after its advertised deadline.
      if(item.source==="promo_annual_20261119" && Date.now()>=Date.parse("2026-11-20T03:00:00Z")){
        const {error:expireError}=await supabaseAdmin.from("telegram_outbox" as any)
          .update({status:"dead",last_error:"promotion_expired",updated_at:new Date().toISOString()})
          .eq("id",item.id);
        if(expireError)throw new Error("telegram_promotion_expiry_write_failed");
        dead++;
        continue;
      }
      // A queued catalogue update must respect disconnection or opt-out after enqueue.
      if(item.source===RAFFLE_PRESENCE_EVENT && Date.now()>=Date.parse("2026-12-05T15:00:00Z")){
        const {error:expireError}=await supabaseAdmin.from("telegram_outbox" as any).update({status:"dead",last_error:"raffle_registration_closed",updated_at:new Date().toISOString()}).eq("id",item.id);
        if(expireError)throw new Error("telegram_raffle_expiry_write_failed");
        dead++;continue;
      }
      if(item.source==="iptv_catalog_update"||item.source===RAFFLE_PRESENCE_EVENT){
        const {data:channel,error:channelError}=await supabaseAdmin.from("alert_channels")
          .select("owner_id,enabled,kind,target").eq("id",item.channel_id!).maybeSingle();
        if(channelError)throw new Error("telegram_channel_lookup_failed");
        if(!channel||!channel.enabled||channel.kind!=="telegram"||channel.target.trim()!==item.target.trim()){
          const {error:saveError}=await supabaseAdmin.from("telegram_outbox" as any)
            .update({status:"dead",last_error:"channel_disabled_or_changed",updated_at:new Date().toISOString()}).eq("id",item.id);
          if(saveError)throw new Error("telegram_queue_state_write_failed");
          dead++;continue;
        }
      }
      if(item.source==="radar_br_network_alert"){
        const {radarRecipientStillActive}=await import("./radar-network-alerts.server");
        if(!await radarRecipientStillActive(item.channel_id,item.target,item.alert_event)){
          const {error}=await supabaseAdmin.from("telegram_outbox" as any).update({status:"dead",last_error:"radar_recipient_inactive_or_expired",updated_at:new Date().toISOString()}).eq("id",item.id);
          if(error)throw Error("telegram_queue_state_write_failed");dead++;continue;
        }
      }
      const paidBilling=item.source==="billing_reminder"&&(isPaidReminderPhase(item.alert_event)||/^billing:sub:/.test(item.idempotency_key||""));
      if(paidBilling){
        const {paidBillingReminderStillValid}=await import("./telegram-billing.server");
        if(!await paidBillingReminderStillValid(item)){
          await updateClaim({status:"dead",last_error:"billing_reminder_obsolete",updated_at:new Date().toISOString()});dead++;continue;
        }
      }
      // Durable marker BEFORE the network call. If a worker crashes, the next claim will not resend.
      await updateClaim({last_error:SEND_STARTED,updated_at:new Date().toISOString()});
      sendStarted=true;
      if(item.source===BANNER_RELEASE_EVENT){
        await sendBannerReleasePhoto(item.target,item.text);
      }else{
        await rawTelegramSend(item.target,item.text,item.source===RAFFLE_PRESENCE_EVENT,paidBilling);
      }
      accepted=true;
      await updateClaim({status:"sent",delivered_at:new Date().toISOString(),last_error:null,updated_at:new Date().toISOString()});
      sent++;
      // Follow-up logging is separate: a log failure cannot reopen a delivered message.
      try{
      if(item.server_id && item.alert_event){
        await supabaseAdmin.from("notifications_log").insert({
          server_id:item.server_id,incident_id:item.incident_id??null,
          channel_id:item.channel_id??null,event:item.alert_event,
          ok:true,response:"telegram_retry_delivered"
        });
      }
      if(item.incident_id && item.alert_event?.includes("offline")){
        await supabaseAdmin.from("incidents").update({alert_sent:true}).eq("id",item.incident_id);
      }
      }catch{console.error("[telegram-outbox] post-delivery log failed");}
    }catch(err){
      const status=err instanceof TelegramSendError?err.status:0;
      const retries=item.attempts;
      if(item.last_error===SEND_STARTED||item.last_error===DELIVERY_UNCERTAIN||(!sendStarted&&err instanceof Error&&err.message==="telegram_queue_claim_lost")){failed++;continue;}
      const action=telegramFailureAction(status,err instanceof TelegramSendError&&err.confirmedRejected,sendStarted,accepted);
      const isDead=action!=="retry"||retries>=Math.max(1,item.max_attempts||7);
      const delay=nextBackoffSeconds(retries,err instanceof TelegramSendError?err.retryAfter:null);
      try{await updateClaim({status:isDead?"dead":"pending",last_error:action==="uncertain"?DELIVERY_UNCERTAIN:status?`telegram_http_${status}`:"telegram_pre_send_error",next_attempt_at:new Date(Date.now()+delay*1000).toISOString(),updated_at:new Date().toISOString()});}catch{console.error("[telegram-outbox] claim state write failed");}
      if(isDead)dead++;else failed++;
    }
    // Prevent a burst if many alerts share the same Telegram bot.
    await new Promise(resolve=>setTimeout(resolve,1000));
  }
  return {picked:messages.length,sent,failed,dead};
}
