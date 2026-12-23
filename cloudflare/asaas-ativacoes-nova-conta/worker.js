import {cancelStaticPix} from "./cancel-static-pix.mjs";
import {annualApi,annualScheduled,reconcileAnnual} from "./annual-dns.mjs";
import {tvplusApi,handleTvplusWebhook,tvplusScheduled,reconcileTvplusPayment} from "./tvplus-express.mjs";
import {isMpPath,mpEnabled,mpPaymentCall,mpPing,mpBridge,asPayment,MP_QR,MP_PAY} from "./mp-adapter.mjs";
import {isLxPath,lynxLive,lynxKeyKind,lxPaymentCall,lynxPing,lynxSignatureOk,LX_QR} from "./lynx-adapter.mjs";
import {walletApi,walletScheduled,handleWalletWebhook,walletAdminEvents,acknowledgeWalletAdminEvent,walletEnabled,spendWallet,createTopup,reconcileWalletPayment} from "./wallet.mjs";
/**
 * Stream Monitor / AtiveAPP: NEW, dedicated Asaas account (payment rail).
 * No reuse of an existing Asaas integration or Stream Monitor subscription Pix.
 *
 * This build intentionally DOES NOT create customers, charges or activations.
 * A new third-party merchant must authorize use of their Asaas API key.
 * Configure independent secrets in Cloudflare:
 *   ASAAS_ATIVACOES_NOVA_API_KEY          (Secret, Asaas account's access token)
 *   ASAAS_ATIVACOES_NOVA_WEBHOOK_TOKEN    (Secret, Asaas webhook authToken)
 * These are not interchangeable. Sandbox is the default until authorized.
 *
 * The webhook records minimal event metadata for later reconciliation.
 * A webhook alone never proves payment: verification via Asaas GET /payments/id,
 * account/environment/amount/externalReference, and an idempotent order state
 * transition are necessary before any license activation.
 */
const json = (body,status=200) => new Response(JSON.stringify(body),{
  status, headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store",
    "x-content-type-options":"nosniff",
    "x-frame-options":"DENY","referrer-policy":"no-referrer",
    "content-security-policy":"default-src 'none'; frame-ancestors 'none'"}
});
function safeStr(v,max=128) {
  return typeof v==="string" && v.length>0 && v.length<=max &&
    /^[A-Za-z0-9_:.&-]+$/.test(v) ? v : null;
}
async function secureEquals(received, expected) {
  if(typeof received!=="string"||typeof expected!=="string"||expected.length<32) return false;
  const te=new TextEncoder();
  const [a,b]=await Promise.all([crypto.subtle.digest("SHA-256",te.encode(received)),
    crypto.subtle.digest("SHA-256",te.encode(expected))]);
  const aa=new Uint8Array(a),bb=new Uint8Array(b);
  let diff=received.length===expected.length?0:1;
  for(let i=0;i<aa.length;i++) diff|=aa[i]^bb[i];
  return diff===0;
}
async function probeProviderReadOnly(env) {
  if(!env.NEW_ASAAS_DB)return;
  const key=env.ASAAS_ATIVACOES_NOVA_API_KEY;
  const prefix=typeof key==="string" && key.startsWith("$aact_prod_")?"production":
    typeof key==="string" && key.startsWith("$aact_hmlg_")?"sandbox":"unknown";
  const base=prefix==="production"?"https://api.asaas.com/v3":
    prefix==="sandbox"?"https://api-sandbox.asaas.com/v3":null;
  const now=Date.now();
  const digest=typeof key==="string"&&key.length>30?
    await crypto.subtle.digest("SHA-256",new TextEncoder().encode(key)):null;
  const fingerprint=digest?
    [...new Uint8Array(digest)].slice(0,12).map(x=>x.toString(16).padStart(2,"0")).join(""):"unverified";
  // Never log or persist the key, body of account response or sensitive webhook fields.
  let apiStatus=0, webhookStatus=0, match=false, enabled=false, error="none";
  if(!base||!key)error="invalid_key_format";
  else{
    const headers={"access_token":key,"User-Agent":"StreamMonitor-Integracoes/1.0",
      "Accept":"application/json"};
    try{
      const [account,webhooks]=await Promise.all([
        fetch(base+"/myAccount/status/",{method:"GET",headers,signal:AbortSignal.timeout(9500),
          cf:{cacheTtl:0,cacheEverything:false}}),
        fetch(base+"/webhooks?limit=100",{method:"GET",headers,signal:AbortSignal.timeout(9500),
          cf:{cacheTtl:0,cacheEverything:false}})
      ]);
      apiStatus=account.status;
      webhookStatus=webhooks.status;
      if(webhooks.ok){
        const data=await webhooks.json().catch(()=>null);
        const rows=Array.isArray(data?.data)?data.data:
          Array.isArray(data?.items)?data.items:Array.isArray(data)?data:[];
        const targets=new Set([
          "https://streammonitor-asaas-ativacoes-nova-conta.victorsampaio133.workers.dev/webhooks/asaas/ativacoes",
          "https://pagamentos.streammonitor.site/eventos/pagamentos"
        ]);
        for(const row of rows){
          if(typeof row?.url==="string" && targets.has(row.url.trim())){
            match=true;
            enabled=enabled || row.enabled===true || row.enabled==="true";
          }
        }
      }
      if(!account.ok)error=account.status===401?"invalid_key":"account_api_error";
      else if(!webhooks.ok)error=webhooks.status===401?"invalid_key":"webhook_query_failed";
    }catch{error="connection_failed";}
  }
  const info={
    "provider_key_env_detected":prefix,
    "provider_account_http_status":String(apiStatus),
    "provider_webhook_list_http_status":String(webhookStatus),
    "provider_webhook_url_present":String(match),
    "provider_webhook_enabled":String(enabled),
    "provider_probe_result":error,
    "provider_checked_at_ms":String(now),
    "merchant_fingerprint":fingerprint
  };
  const statements=Object.entries(info).map(([k,v])=>
    env.NEW_ASAAS_DB.prepare(
      "INSERT INTO merchant_config(key,value,updated_at_ms) VALUES(?,?,?) "+
      "ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at_ms=excluded.updated_at_ms"
    ).bind(k,v,now)
  );
  await env.NEW_ASAAS_DB.batch(statements);
  const provider=await activeProvider(env);
  if(provider!=="asaas"){
    // Mercado Pago / LynxPix is the active rail: health flags describe it (ping every 5 min).
    const cfg=Object.fromEntries(((await env.NEW_ASAAS_DB.prepare("SELECT key,value FROM merchant_config WHERE key IN ('environment','mp_checked_at_ms','mp_ok','mp_provider_checked')").all()).results||[]).map(r=>[r.key,r.value]));
    const stale=now-Number(cfg.mp_checked_at_ms||0)>300000||cfg.mp_provider_checked!==provider;
    let ok=cfg.mp_ok==="true";
    if(stale)ok=provider==="lynxpix"?await lynxPing(env):await mpPing(env);
    const mp={"provider_key_env_detected":cfg.environment||"production","provider_account_http_status":ok?"200":"0",
      "provider_webhook_url_present":"true","provider_webhook_enabled":"true","provider_probe_result":ok?provider+"_ok":provider+"_unreachable",
      "mp_ok":String(ok),"mp_provider_checked":provider,"lynx_key_kind":lynxKeyKind(env),"mp_checked_at_ms":stale?String(now):String(cfg.mp_checked_at_ms)};
    await env.NEW_ASAAS_DB.batch(Object.entries(mp).map(([k,v])=>env.NEW_ASAAS_DB.prepare(
      "INSERT INTO merchant_config(key,value,updated_at_ms) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at_ms=excluded.updated_at_ms").bind(k,v,now)));
  }
}
/** Re-checks whichever order owns this provider QR id (activation, wallet, TV+ or annual). */
async function reconcileByQrId(env,qrId){
  const db=env.NEW_ASAAS_DB;
  const o=await db.prepare("SELECT * FROM pix_orders WHERE static_qr_id=?").bind(qrId).first();
  if(o){await locateStaticPayment(env,o);await reconcilePaidPayment(env,o.order_id);return;}
  const w=await db.prepare("SELECT id,qr_id FROM activation_wallet_topups WHERE qr_id=? AND status='awaiting_payment'").bind(qrId).first();
  if(w){
    const list=await paymentCall(env,"/payments?pixQrCodeId="+encodeURIComponent(qrId)+"&limit=10");
    const p=(list?.data||[]).find(x=>x.pixQrCodeId===qrId&&x.status==="RECEIVED");
    if(p)await reconcileWalletPayment(env,w.id,p.id,walletDependencies(env));
    return;
  }
  if(env.TVPLUS_DB){
    const t=await env.TVPLUS_DB.prepare("SELECT order_id FROM tvplus_orders WHERE static_qr_id=?").bind(qrId).first();
    if(t){await reconcileTvplusPayment(env,t.order_id,tvplusDependencies(env));return;}
  }
  const a=await db.prepare("SELECT order_id FROM annual_dns_orders WHERE static_qr_id=?").bind(qrId).first().catch(()=>null);
  if(a)await reconcileAnnual(env,a.order_id,annualDependencies(env));
}
/** Mercado Pago / LynxPix charges have no Asaas webhook: poll unpaid activation orders. */
async function reconcileMpActivations(env){
  const db=env.NEW_ASAAS_DB,now=Date.now();
  const rows=(await db.prepare("SELECT * FROM pix_orders WHERE status='awaiting_payment' AND (static_qr_id LIKE 'mpqr_%' OR static_qr_id LIKE 'lxqr_%') AND created_at_ms>? AND coalesce(last_payment_check_at_ms,0)<? ORDER BY coalesce(last_payment_check_at_ms,0) LIMIT 8").bind(now-2*86400000,now-60000).all()).results||[];
  for(const o of rows){
    const c=await db.prepare("UPDATE pix_orders SET last_payment_check_at_ms=? WHERE order_id=? AND coalesce(last_payment_check_at_ms,0)<?").bind(now,o.order_id,now-60000).run();
    if(!c.meta?.changes)continue;
    try{await locateStaticPayment(env,o);await reconcilePaidPayment(env,o.order_id);}catch{}
  }
}

const AUTH_URL="https://yiwyfiaqehhmngqngxvx.supabase.co/auth/v1/user";
const SITE_ORIGINS=new Set(["https://streammonitor.site","https://www.streammonitor.site"]);
function financialHeaders(origin){
  return SITE_ORIGINS.has(origin)?{
    "access-control-allow-origin":origin,
    "access-control-allow-methods":"GET,POST,OPTIONS",
    "access-control-allow-headers":"authorization,content-type,x-sm-public-key",
    "access-control-max-age":"600","vary":"Origin",
  }:{"vary":"Origin"};
}
function checkoutReply(body,status,origin){
  const response=json(body,status);
  for(const [k,v] of Object.entries(financialHeaders(origin)))response.headers.set(k,v);
  return response;
}
async function authenticatedAccount(request){
  const jwt=request.headers.get("authorization")||"";
  const key=request.headers.get("x-sm-public-key")||"";
  if(!/^Bearer [A-Za-z0-9._-]{30,8192}$/.test(jwt)||
    !/^[A-Za-z0-9._-]{15,4096}$/.test(key))return null;
  const res=await fetch(AUTH_URL,{method:"GET",headers:{"Authorization":jwt,"apikey":key},
    signal:AbortSignal.timeout(7000),cf:{cacheTtl:0,cacheEverything:false}});
  if(!res.ok)return null;
  const account=await res.json().catch(()=>null);
  return /^[a-f0-9-]{36}$/i.test(account?.id||"")?account:null;
}
async function authenticatedOwner(request){return (await authenticatedAccount(request))?.id??null;}
function uuid(value){return typeof value==="string"&&/^[a-f0-9-]{36}$/i.test(value);}
// Apps whose license is tied to the customer's Gmail instead of a device MAC.
// Keep in sync with src/lib/activation-identifier.ts.
const EMAIL_ID_APPS=new Set(["1704893723251x643314035887587760"]); // CLOUDDY
function activationEmail(value){
  if(typeof value!=="string")return null;
  const v=value.trim().toLowerCase();
  if(v.length<6||v.length>254||v.includes(".."))return null;
  return /^[a-z0-9._%+-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$/.test(v)?v:null;
}
function normalizeIboMac(value){
 if(typeof value!=="string"||value.length>64)return null;
 const v=value.trim();
 if(!/^([A-Za-z0-9]{2}:){5}[A-Za-z0-9]{2}$/.test(v)&&!/^([A-Za-z0-9]{2}-){5}[A-Za-z0-9]{2}$/.test(v)&&! /^[A-Za-z0-9]{12}$/.test(v))return null;
 const raw=v.replace(/[:-]/g,"");
 if(/^(0{12}|F{12})$/i.test(raw))return null;
 return (/^[0-9A-F]{12}$/i.test(raw)?raw.toUpperCase():raw).match(/.{2}/g).join(":");
}
function activationIdentifier(appId,value){
  return EMAIL_ID_APPS.has(appId)?activationEmail(value):appId==="1704893631925x176586575932592640"?normalizeIboMac(value):macAddress(value);
}
/** Gmail apps (CLOUDDY) also need the app account password. undefined = not needed, null = invalid/missing. */
function appPassword(appId,value){
  if(!EMAIL_ID_APPS.has(appId))return undefined;
  if(typeof value!=="string")return null;
  const v=value.trim();
  return v.length>=1&&v.length<=64&&!/[\u0000-\u001f\u007f]/.test(v)?v:null;
}
const b64=(u8)=>btoa(String.fromCharCode(...u8));
async function appSecretKey(env){
  const raw=typeof env.APP_LOGIN_AES_KEY==="string"?Uint8Array.from(atob(env.APP_LOGIN_AES_KEY),c=>c.charCodeAt(0)):null;
  if(!raw||raw.length!==32)throw new Error("app_secret_key_missing");
  return crypto.subtle.importKey("raw",raw,"AES-GCM",false,["encrypt"]);
}
/** Sealed with AES-256-GCM, bound to the order id; opened only by the activation worker and deleted after delivery. */
async function sealAppPassword(env,orderId,password){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const ct=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:new TextEncoder().encode(orderId)},
    await appSecretKey(env),new TextEncoder().encode(password)));
  await env.NEW_ASAAS_DB.prepare("INSERT OR REPLACE INTO activation_app_secrets(order_id,iv,ct,created_at_ms) VALUES(?,?,?,?)")
    .bind(orderId,b64(iv),b64(ct),Date.now()).run();
}
function macAddress(value){
  if(typeof value!=="string"||value.length>64)return null;
  const hex=value.trim().toUpperCase().replace(/[:-]/g,"");
  if(!/^[A-F0-9]{12}$/.test(hex)||/^(0{12}|F{12})$/.test(hex))return null;
  return hex.match(/.{2}/g).join(":");
}
function asaasHost(env){
  const key=env.ASAAS_ATIVACOES_NOVA_API_KEY;
  return typeof key==="string"&&key.startsWith("$aact_prod_")?
    "https://api.asaas.com/v3":
    typeof key==="string"&&key.startsWith("$aact_hmlg_")?
    "https://api-sandbox.asaas.com/v3":null;
}
/**
 * Provider router. Charges created while merchant_config.pix_provider='mercadopago'
 * carry "mpqr_"/"pay_mp" ids and are always answered by Mercado Pago; everything
 * else (including older Asaas orders still being reconciled) goes to Asaas.
 */
/** New charges: LynxPix when its LIVE key is configured, else Mercado Pago when enabled, else Asaas. */
async function activeProvider(env){
  if(lynxLive(env))return "lynxpix";
  return await mpEnabled(env)?"mercadopago":"asaas";
}
async function paymentCall(env, path, options={}){
  if(isMpPath(path))return mpPaymentCall(env,path,options);
  if(isLxPath(path))return lxPaymentCall(env,path,options);
  const method=options.method||"GET";
  const creating=(method==="GET"&&path.startsWith("/pix/addressKeys"))||(method==="POST"&&path==="/pix/qrCodes/static");
  if(creating){
    const provider=await activeProvider(env);
    if(provider==="lynxpix")return lxPaymentCall(env,path,options);
    if(provider==="mercadopago")return mpPaymentCall(env,path,options);
  }
  if(method==="GET"&&path.startsWith("/payments?externalReference=")&&await mpEnabled(env)){
    // Look in both providers (used by the "cancel unpaid Pix" safety check).
    const [a,b]=await Promise.all([asaasCall(env,path,options).catch(()=>null),mpPaymentCall(env,path,options)]);
    if(!a&&asaasHost(env))throw new Error("gateway_http_503");
    const data=[...(Array.isArray(a?.data)?a.data:[]),...b.data];
    return {data,hasMore:!!a?.hasMore,totalCount:data.length};
  }
  return asaasCall(env,path,options);
}
async function asaasCall(env, path, options={}){
  const base=asaasHost(env);
  if(!base)throw new Error("no_gateway");
  const res=await fetch(base+path,{
    method:options.method||"GET",
    headers:{"access_token":env.ASAAS_ATIVACOES_NOVA_API_KEY,"accept":"application/json",
      "User-Agent":"StreamMonitor-Integracoes/1.0",
      ...(options.body?{"content-type":"application/json"}:{})},
    body:options.body?JSON.stringify(options.body):undefined,
    signal:AbortSignal.timeout(12000),
    cf:{cacheTtl:0,cacheEverything:false},
  });
  const data=await res.json().catch(()=>null);
  if(!res.ok)throw new Error("gateway_http_"+res.status);
  return data;
}
async function isAuthorizedAdmin(request,userId){
  const jwt=request.headers.get("authorization")||"";
  const key=request.headers.get("x-sm-public-key")||"";
  if(!userId||!jwt.startsWith("Bearer ")||!key)return false;
  try{
    const res=await fetch("https://yiwyfiaqehhmngqngxvx.supabase.co/rest/v1/rpc/has_role",{
      method:"POST",headers:{"authorization":jwt,"apikey":key,"content-type":"application/json"},
      body:JSON.stringify({_user_id:userId,_role:"admin"}),
      signal:AbortSignal.timeout(6500),cf:{cacheTtl:0,cacheEverything:false},
    });
    return res.ok&&(await res.json())===true;
  }catch{return false;}
}
/**
 * A paid account (or reseller with funded credits) is required before
 * creating a NEW app-license Pix. Login alone, the legacy 1-hour trial and
 * promotional trial do NOT authorize license purchases.
 *
 * Verify live JWT-backed, RLS-filtered records with the same identity as the
 * checkout. Never trust browser-supplied plan/price or an editable JWT claim.
 */
async function hasPaidAppEntitlement(request,userId){
  const jwt=request.headers.get("authorization")||"";
  const key=request.headers.get("x-sm-public-key")||"";
  const root="https://yiwyfiaqehhmngqngxvx.supabase.co/rest/v1/";
  const headers={authorization:jwt,apikey:key,accept:"application/json"};
  const get=async path=>{
    const response=await fetch(root+path,{headers,signal:AbortSignal.timeout(7000),
      cf:{cacheTtl:0,cacheEverything:false}});
    if(!response.ok)throw Error("entitlement_unavailable");
    return response.json();
  };
  const subs=await get("subscriptions?select=plan,status,expires_at&user_id=eq."+encodeURIComponent(userId));
  if(Array.isArray(subs)&&subs.some(sub=>
    sub?.status==="active" &&
    ["monthly","quarterly","yearly","basic","reseller"].includes(sub.plan) &&
    Date.parse(sub.expires_at)>Date.now()))return true;

  const [reseller,subReseller]=await Promise.all(["reseller","sub_reseller"].map(async role=>{
    const res=await fetch(root+"rpc/has_role",{
      method:"POST",
      headers:{...headers,"content-type":"application/json"},
      body:JSON.stringify({_user_id:userId,_role:role}),
      signal:AbortSignal.timeout(7000),
      cf:{cacheTtl:0,cacheEverything:false}
    });
    if(!res.ok)throw Error("role_verification_unavailable");
    return (await res.json())===true;
  }));
  if(!reseller&&!subReseller)return false;
  const wallet=await get("reseller_wallet?select=credits&reseller_id=eq."+encodeURIComponent(userId));
  return Array.isArray(wallet)&&wallet.some(w=>Number(w.credits)>0);
}

// Free trial activation is switched off: app activations are for subscribers only.
const APP_TRIAL_ENABLED=false;
const APP_TRIAL_START=Date.parse("2026-11-25T03:00:00Z");
const APP_TRIAL_DURATION=86400000;
function canonicalTrialEmail(email){
 const v=String(email||"").trim().toLowerCase(),i=v.lastIndexOf("@");
 if(i<1||v.length>254)return null;
 let name=v.slice(0,i),domain=v.slice(i+1);
 if(domain==="gmail.com"||domain==="googlemail.com"){name=name.split("+")[0].replaceAll(".","");domain="gmail.com";}
 return name&&domain?name+"@"+domain:null;
}
async function trialHash(env,kind,value){
 const secret=env.SM_TELEGRAM_PIX_BRIDGE_SECRET;
 if(typeof secret!=="string"||secret.length<16)throw Error("trial_hash_unavailable");
 const enc=new TextEncoder();
 const key=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 return [...new Uint8Array(await crypto.subtle.sign("HMAC",key,enc.encode("activation-trial-v1:"+kind+":"+value)))].map(b=>b.toString(16).padStart(2,"0")).join("");
}

const TRIAL_APP_LIMIT=1;
// Reserve a slot for every issued or uncertain Pix; do not release a potentially
// payable order merely because a local clock elapsed. Only confirmed cancellations
// without a payment or supplier submission release a slot.
const TRIAL_ORDER_FILTER="owner_user_id=? AND created_at_ms>=? AND created_at_ms<? AND NOT (status='cancelled' AND paid_at_ms IS NULL AND asaas_payment_id IS NULL AND supplier_state='not_submitted')";
async function trialQuota(env,account,access){
 if(access.kind!=="trial")return access;
 const start=Date.parse(account.created_at),end=Date.parse(access.expiresAt);
 const count=await env.NEW_ASAAS_DB.prepare("SELECT COUNT(*) AS n FROM pix_orders WHERE "+TRIAL_ORDER_FILTER).bind(account.id,start,end).first();
 const used=Math.max(0,Number(count?.n||0)),remaining=Math.max(0,TRIAL_APP_LIMIT-used);
 return {...access,allowed:remaining>0,kind:remaining>0?"trial":"trial_limit",trialLimit:TRIAL_APP_LIMIT,trialUsed:used,trialRemaining:remaining,trialStartMs:start};
}

async function activationEntitlement(request,env,account,admin=false){
 if(admin||await hasPaidAppEntitlement(request,account.id))return {allowed:true,kind:"paid",expiresAt:null};
 if(account.app_metadata?.month_referral===true||String(account.user_metadata?.month_referral_code||"").startsWith("MES-"))return {allowed:false,kind:"inactive",expiresAt:null};
 const now=Date.now(),created=Date.parse(account.created_at),verified=Date.parse(account.email_confirmed_at);
 const expires=created+APP_TRIAL_DURATION;
 if(!APP_TRIAL_ENABLED)return {allowed:false,kind:"inactive",expiresAt:null};
 if(!Number.isFinite(created)||created<APP_TRIAL_START||created>now||now>=expires)
   return {allowed:false,kind:"inactive",expiresAt:null};
 if(!Number.isFinite(verified)||verified>now)return {allowed:false,kind:"email_unconfirmed",expiresAt:new Date(expires).toISOString()};
 const email=canonicalTrialEmail(account.email);
 if(!email)return {allowed:false,kind:"verification_required",expiresAt:null};
 const identity=await trialHash(env,"email",email);
 let claim=await env.NEW_ASAAS_DB.prepare("SELECT identity_hash,expires_at_ms FROM activation_trial_claims WHERE user_id=?").bind(account.id).first();
 if(claim)return claim.identity_hash===identity&&Number(claim.expires_at_ms)===expires&&now<expires?{allowed:true,kind:"trial",expiresAt:new Date(expires).toISOString()}:{allowed:false,kind:"verification_required",expiresAt:null};
 const ip=request.headers.get("CF-Connecting-IP");
 if(!ip||ip.length>64)return {allowed:false,kind:"verification_required",expiresAt:null};
 const network=await trialHash(env,"ip",ip);
 // Atomic single grant per normalized verified mailbox and a conservative shared-network quota.
 await env.NEW_ASAAS_DB.prepare("INSERT OR IGNORE INTO activation_trial_claims(user_id,identity_hash,network_hash,created_at_ms,expires_at_ms,claimed_at_ms) SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM activation_trial_claims WHERE network_hash=? AND claimed_at_ms>?)<3").bind(account.id,identity,network,created,expires,now,network,now-APP_TRIAL_DURATION).run();
 claim=await env.NEW_ASAAS_DB.prepare("SELECT identity_hash,expires_at_ms FROM activation_trial_claims WHERE user_id=?").bind(account.id).first();
 return claim&&claim.identity_hash===identity&&Number(claim.expires_at_ms)===expires?{allowed:true,kind:"trial",expiresAt:new Date(expires).toISOString()}:{allowed:false,kind:"verification_required",expiresAt:null};
}

const ACTIVATION_MAINTENANCE="🔧 Ativação de aplicativos em manutenção — voltamos já! Nenhuma cobrança foi criada.";
/** Activation-only kill switch (APP_DB activation_config.live_activations_enabled), shared with the catalog worker. */
async function activationsPaused(env){
  const r=await env.APP_DB?.prepare("SELECT value FROM activation_config WHERE key='live_activations_enabled'").first().catch(()=>null);
  return r?.value!=="true";
}
// Temporary override for direct app activation Pix only. Other products keep activeProvider.
const ACTIVATION_MP_ONLY=true;
async function probeActivationMp(env){
  if(!ACTIVATION_MP_ONLY)return;
  const now=Date.now();
  const cached=await env.NEW_ASAAS_DB.prepare("SELECT value,updated_at_ms FROM merchant_config WHERE key='activation_mp_health'").first();
  if(cached?.value==="ok" && now-Number(cached.updated_at_ms)<240000)return;
  const ok=await mpPing(env);
  await env.NEW_ASAAS_DB.prepare("INSERT INTO merchant_config(key,value,updated_at_ms) VALUES('activation_mp_health',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at_ms=excluded.updated_at_ms").bind(ok?"ok":"unreachable",now).run();
}
async function merchantReady(env,adminCanary=false,activationMp=false){
  if(!env.NEW_ASAAS_DB||!env.APP_DB||!env.ASAAS_ATIVACOES_NOVA_API_KEY||
     !env.ACTIVATION_SERVICE)return false;
  const r=await env.NEW_ASAAS_DB.prepare(
    "SELECT key,value FROM merchant_config WHERE key IN ("+
    "'merchant_authorized','merchant_verified','payment_creation_enabled',"+
    "'activation_auto_delivery_enabled','environment','provider_key_env_detected',"+
    "'provider_account_http_status','provider_webhook_url_present','provider_webhook_enabled','merchant_fingerprint','pix_canary_enabled')"
  ).all();
  const flags=Object.fromEntries((r.results||[]).map(x=>[x.key,x.value]));
  const gatewayHealthy=flags.environment===flags.provider_key_env_detected&&
    flags.provider_account_http_status==="200"&&flags.provider_webhook_url_present==="true"&&
    flags.provider_webhook_enabled==="true"&&
    !!flags.merchant_fingerprint&&flags.merchant_fingerprint!=="unverified";
  if(activationMp){
    if(flags.environment!=="production"||flags.provider_key_env_detected!==flags.environment||
       !/^[0-9a-f]{24}$/.test(flags.merchant_fingerprint||""))return false;
    const cached=await env.NEW_ASAAS_DB.prepare("SELECT value,updated_at_ms FROM merchant_config WHERE key='activation_mp_health'").first();
    if(cached?.value!=="ok"||Date.now()-Number(cached.updated_at_ms)>360000){
      if(!await mpPing(env))return false;
    }
  }else if(!gatewayHealthy)return false;
  // The admin-only canary permits testing the new Pix flow before activating
  // paid checkout for all customers. It still uses a REAL production merchant:
  // the admin must enter their own valid payment details.
  if(adminCanary&&flags.pix_canary_enabled==="true")return true;
  return flags.merchant_authorized==="true"&&flags.merchant_verified==="true"&&
    flags.payment_creation_enabled==="true"&&flags.activation_auto_delivery_enabled==="true";
}
function safeCents(v){return Number.isSafeInteger(v)&&v>=100&&v<=999999;}
function dueDate(){
  const current=new Date(Date.now()+24*60*60_000);
  const fields=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Fortaleza",year:"numeric",
    month:"2-digit",day:"2-digit"}).formatToParts(current);
  const part=k=>fields.find(p=>p.type===k)?.value||"";
  return part("year")+"-"+part("month")+"-"+part("day");
}
async function createCheckout(env,userId,input,adminCanary=false,trial=null,giftExpiresAt=0){
  if(!await merchantReady(env,adminCanary,ACTIVATION_MP_ONLY))return{status:503,body:{error:"checkout_indisponivel",charged:false}};
  if(!adminCanary&&await activationsPaused(env))return{status:503,body:{error:ACTIVATION_MAINTENANCE,charged:false}};
  const appId=typeof input?.appId==="string"&&/^[A-Za-z0-9_-]{5,90}$/.test(input.appId)?
    input.appId:null;
  const mac=appId?activationIdentifier(appId,input?.mac):null;
  const token=uuid(input?.requestId)?input.requestId:null;
  const password=appId?appPassword(appId,input?.appPassword):undefined;
  if(password===null)
    return {status:400,body:{error:"Informe a senha do aplicativo (a mesma usada junto com o Gmail).",charged:false}};
  // The logged-in account is established by authenticatedOwner; do not collect payer PII.
  if(!appId||!mac||!token||input?.acknowledged!==true)
    return {status:400,body:{error:"Confira o aplicativo e o MAC (ou Gmail) antes de gerar o Pix.",charged:false}};
  const db=env.NEW_ASAAS_DB;
  const merchant=await db.prepare(
    "SELECT value FROM merchant_config WHERE key='merchant_fingerprint'"
  ).first();
  const fingerprint=merchant?.value;
  if(!/^[0-9a-f]{24}$/.test(fingerprint||""))
    return{status:503,body:{error:"Recebedor não verificado.",charged:false}};
  let order=await db.prepare(
    "SELECT * FROM pix_orders WHERE owner_user_id=? AND idempotency_token=?"
  ).bind(userId,token).first();
  if(order){
    if(order.app_id!==appId||order.mac_normalized!==mac)
      return {status:409,body:{error:"Esta solicitação já foi usada para outros dados.",charged:false}};
    return {status:200,body:await summarizeOrder(env,order,true)};
  }
  const app=await env.APP_DB.prepare(
    "SELECT app_id,name,sale_price_cents AS cents FROM app_catalog WHERE app_id=? AND is_active=1 AND sale_price_cents>=100"
  ).bind(appId).first();
  if(!app||!safeCents(app.cents))
    return{status:404,body:{error:"Aplicativo sem preço válido.",charged:false}};
  const existing=await db.prepare(
    "SELECT * FROM pix_orders WHERE owner_user_id=? AND app_id=? AND mac_normalized=? "+
    "AND created_at_ms>? AND status IN('prepared','creating_customer','creating_payment',"+
    "'awaiting_payment','paid_pending_activation','activated','needs_review') "+
    "ORDER BY created_at_ms DESC LIMIT 1"
  ).bind(userId,appId,mac,Date.now()-30*60_000).first();
  if(existing)return{status:200,body:await summarizeOrder(env,existing,true)};
  const count=await db.prepare(
    "SELECT COUNT(*) AS n FROM pix_orders WHERE owner_user_id=? AND created_at_ms>?"
  ).bind(userId,Date.now()-3600_000).first();
  if(Number(count?.n||0)>=4)return{status:429,body:{error:"Limite de pedidos. Tente mais tarde.",charged:false}};
  // A unique customerless static Pix QR creates a payer on receipt (Asaas official flow).
  // Only use a registered ACTIVE key belonging to this authenticated merchant.
  let activePixKey;
  try{
    const keys=await (ACTIVATION_MP_ONLY?mpPaymentCall:paymentCall)(env,"/pix/addressKeys?status=ACTIVE&limit=100");
    const items=Array.isArray(keys?.data)?keys.data:[];
    const selected=items.find(x=>x?.status==="ACTIVE"&&typeof(x.key||x.addressKey)==="string"&&String(x.key||x.addressKey).length>=5);
    activePixKey=selected?.key||selected?.addressKey;
  }catch{return {status:503,body:{error:"Não foi possível consultar a chave Pix da conta recebedora. Tente novamente.",charged:false}};}
  if(!activePixKey)return {status:503,body:{error:"O recebedor ainda não está pronto para emitir o QR Code. Nenhuma cobrança foi criada.",charged:false}};
  const orderId=crypto.randomUUID(),now=Date.now();
  const environment=asaasHost(env).includes("sandbox")?"sandbox":"production";
  const baseInsert="INSERT OR IGNORE INTO pix_orders(order_id,activation_request_id,owner_user_id,app_id,"+
    "mac_normalized,amount_cents,asaas_environment,merchant_fingerprint,external_reference,"+
    "status,created_at_ms,updated_at_ms,idempotency_token,smartone_gift_eligible,smartone_gift_entitlement_until_ms) ";
  const args=[orderId,orderId,userId,appId,mac,app.cents,environment,fingerprint,orderId,"prepared",now,now,token,(!trial&&!adminCanary&&appId==="1704894303347x184932924313636160"&&giftExpiresAt>now)?1:0,Number.isSafeInteger(giftExpiresAt)?giftExpiresAt:0];
  let write;
  if(trial){
    const start=Number(trial.trialStartMs),end=Date.parse(trial.expiresAt);
    if(!Number.isFinite(start)||!Number.isFinite(end)||now<start||now>=end)
      return {status:403,body:{error:"Seu teste terminou. Ative a assinatura para continuar.",charged:false,requiresSubscription:true}};
    // D1 executes the count and insert as one atomic SQL statement, including concurrent requests.
    write=await db.prepare(baseInsert+"SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM pix_orders WHERE "+TRIAL_ORDER_FILTER+") < ?")
      .bind(...args,userId,start,end,TRIAL_APP_LIMIT).run();
    if(!write.meta?.changes){
      const same=await db.prepare("SELECT * FROM pix_orders WHERE owner_user_id=? AND idempotency_token=?").bind(userId,token).first();
      if(same&&same.app_id===appId&&same.mac_normalized===mac)return {status:200,body:await summarizeOrder(env,same,true)};
      return {status:403,body:{error:"Você já utilizou a ativação de teste. Ative sua assinatura para continuar. Pedidos Pix em aberto reservam uma vaga.",charged:false,requiresSubscription:true,trialLimit:TRIAL_APP_LIMIT}};
    }
  }else write=await db.prepare(baseInsert+"VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(...args).run();
  if(!write.meta?.changes)return{status:409,body:{error:"Pedido em andamento.",charged:false}};
  if(password!==undefined){
    try{await sealAppPassword(env,orderId,password);}
    catch{
      await db.prepare("UPDATE pix_orders SET status='failed',updated_at_ms=? WHERE order_id=? AND status='prepared'").bind(Date.now(),orderId).run();
      return {status:503,body:{error:"Não foi possível proteger a senha do aplicativo. Nenhuma cobrança foi criada.",charged:false}};
    }
  }
  try{
    await db.prepare("UPDATE pix_orders SET status='creating_payment',updated_at_ms=? WHERE order_id=? AND status='prepared'")
      .bind(Date.now(),orderId).run();
    const qr=await (ACTIVATION_MP_ONLY?mpPaymentCall:paymentCall)(env,"/pix/qrCodes/static",{method:"POST",body:{
      addressKey:activePixKey,description:"Ativação",
      value:app.cents/100,format:"ALL",expirationSeconds:1800,allowsMultiplePayments:false,
      externalReference:orderId
    }});
    const qrId=typeof qr?.id==="string"&&qr.id.length>=8&&qr.id.length<=120?qr.id:null;
    const payload=typeof qr?.payload==="string"&&qr.payload.length>=40&&qr.payload.length<=4096?qr.payload:null;
    if(!qrId||!payload)throw new Error("invalid_static_pix_response");
    const expiration=new Date(Date.now()+1800*1000).toISOString();
    const saved=await db.prepare(
      "UPDATE pix_orders SET status='awaiting_payment',static_qr_id=?,pix_payload=?,pix_expires_at=?,updated_at_ms=? "+
      "WHERE order_id=? AND status='creating_payment'"
    ).bind(qrId,payload,expiration,Date.now(),orderId).run();
    if(!saved.meta?.changes)throw new Error("unexpected_order_state");
    const current=await db.prepare("SELECT * FROM pix_orders WHERE order_id=?").bind(orderId).first();
    const output=await summarizeOrder(env,current,false);
    if(typeof qr.encodedImage==="string"&&qr.encodedImage.length<50000)output.qrImage=qr.encodedImage;
    return{status:201,body:output};
  }catch(e){
    // Unknown outcome: hold the order for manual review; never issue a second Pix for this id.
    await db.prepare(
      "UPDATE pix_orders SET status='needs_review',updated_at_ms=?,last_error_code=? WHERE order_id=? AND status!='awaiting_payment'"
    ).bind(Date.now(),String(e?.message||"pix_unknown").slice(0,60),orderId).run().catch(()=>{});
    return{status:503,body:{error:"Não foi possível gerar o Pix. O pedido está em análise; não repita a compra agora.",orderId,charged:false}};
  }
}
async function summarizeOrder(env,order,withQr=false){
  // Terminal financial/activation states take precedence over supplier progress.
  const status=["activated","refunded","cancelled","incorrect","failed"].includes(order.status)?order.status:
    order.supplier_state==="accepted"?"submitted":
    order.supplier_state==="needs_review"?"needs_review":order.status;
  const data={orderId:order.order_id,appId:order.app_id,mac:order.mac_normalized,
    amountCents:order.amount_cents,status,supplierState:order.supplier_state,paymentMethod:order.external_reference?.startsWith("wallet-order-")?"wallet":"pix",
    expiresAt:order.pix_expires_at||null,
    cancelPending:order.last_error_code==="pix_cancel_requested",pix:order.status==="awaiting_payment"&&order.last_error_code!=="pix_cancel_requested"?order.pix_payload||null:null};
  if(withQr&&order.status==="awaiting_payment"&&order.last_error_code!=="pix_cancel_requested"&&order.asaas_payment_id){
    try{
      const qr=await paymentCall(env,"/payments/"+encodeURIComponent(order.asaas_payment_id)+"/pixQrCode");
      data.pix=typeof qr?.payload==="string"?qr.payload:data.pix;
      data.qrImage=typeof qr?.encodedImage==="string"&&qr.encodedImage.length<50000?
        qr.encodedImage:null;
      data.expiresAt=qr?.expirationDate||data.expiresAt;
      if(data.pix&&!order.pix_payload)await env.NEW_ASAAS_DB.prepare(
        "UPDATE pix_orders SET pix_payload=?,pix_expires_at=?,updated_at_ms=? WHERE order_id=?"
      ).bind(data.pix,data.expiresAt||null,Date.now(),order.order_id).run();
    }catch{}
  }
  return data;
}
async function locateStaticPayment(env,o){
  if(!o?.static_qr_id||o.asaas_payment_id||o.status!=="awaiting_payment")return;
  const db=env.NEW_ASAAS_DB;
  const result=await paymentCall(env,"/payments?pixQrCodeId="+encodeURIComponent(o.static_qr_id)+"&limit=10");
  const rows=Array.isArray(result?.data)?result.data:[];
  const payment=rows.find(p=>p?.pixQrCodeId===o.static_qr_id &&
    typeof p?.id==="string" && p.id.startsWith("pay_") && p.billingType==="PIX" &&
    Math.round(Number(p.value)*100)===o.amount_cents);
  if(!payment)return;
  await db.prepare(
    "UPDATE pix_orders SET asaas_payment_id=?,asaas_customer_id=?,updated_at_ms=? "+
    "WHERE order_id=? AND static_qr_id=? AND asaas_payment_id IS NULL AND status='awaiting_payment'"
  ).bind(payment.id,typeof payment.customer==="string"?payment.customer:null,Date.now(),o.order_id,o.static_qr_id).run();
}
async function reconcilePaidPayment(env,orderId){
  const db=env.NEW_ASAAS_DB;
  const o=await db.prepare("SELECT * FROM pix_orders WHERE order_id=?").bind(orderId).first();
  if(!o||!o.asaas_payment_id||(!o.static_qr_id&&!o.asaas_customer_id))return;
  if(["activated","cancelled","refunded"].includes(o.status))return;
  const p=await paymentCall(env,"/payments/"+encodeURIComponent(o.asaas_payment_id));
  const currentMerchant=await db.prepare(
    "SELECT value FROM merchant_config WHERE key='merchant_fingerprint'"
  ).first();
  const matchedSource=o.static_qr_id
    ? p?.pixQrCodeId===o.static_qr_id && (!o.asaas_customer_id||p?.customer===o.asaas_customer_id) &&
      (!p?.externalReference||p.externalReference===o.external_reference)
    : p?.externalReference===o.external_reference&&p?.customer===o.asaas_customer_id;
  if(currentMerchant?.value!==o.merchant_fingerprint||
    p?.id!==o.asaas_payment_id||!matchedSource||p?.billingType!=="PIX"||
    Math.round(Number(p?.value)*100)!==o.amount_cents){
    await db.prepare(
      "UPDATE pix_orders SET status='needs_review',last_error_code='payment_mismatch',updated_at_ms=? WHERE order_id=?"
    ).bind(Date.now(),orderId).run();
    return;
  }
  if(p.status==="REFUNDED"||p.status==="CHARGEBACK_REQUESTED"){
    await db.prepare("UPDATE pix_orders SET status='needs_review',last_error_code='refunded_or_disputed',updated_at_ms=? WHERE order_id=?")
      .bind(Date.now(),orderId).run();return;
  }
  if(p.status!=="RECEIVED"&&p.status!=="CONFIRMED")return;
  if(o.supplier_state!=="not_submitted")return;
  const now=Date.now();
  await db.prepare(
    "UPDATE pix_orders SET status='paid_pending_activation',paid_at_ms=?,last_payment_check_at_ms=?,updated_at_ms=?"+
    " WHERE order_id=? AND status IN('awaiting_payment','confirmed','received') AND supplier_state='not_submitted'"
  ).bind(now,now,now,orderId).run();
  // Claim the one-and-only supplier submission before the external API call.
  const nonce=crypto.randomUUID();
  const claim=await db.prepare(
    "UPDATE pix_orders SET supplier_state='submitting',fulfill_nonce=?,updated_at_ms=?"+
    " WHERE order_id=? AND status='paid_pending_activation' AND supplier_state='not_submitted'"
  ).bind(nonce,Date.now(),orderId).run();
  if(!claim.meta?.changes)return;
  try{
    const res=await env.ACTIVATION_SERVICE.fetch("https://private.internal/internal/paid-activation",{
      method:"POST",
      headers:{"content-type":"application/json"},
      body:JSON.stringify({orderId,nonce}),
    });
    const body=await res.json().catch(()=>null);
    if(res.status===202 && body?.accepted===true){
      await db.prepare(
        "UPDATE pix_orders SET supplier_state='accepted',updated_at_ms=? WHERE order_id=?"
      ).bind(Date.now(),orderId).run();
    }else{
      await db.prepare(
        "UPDATE pix_orders SET supplier_state='needs_review',status='needs_review',last_error_code='supplier_not_accepted',updated_at_ms=? WHERE order_id=?"
      ).bind(Date.now(),orderId).run();
    }
  }catch{
    await db.prepare(
      "UPDATE pix_orders SET supplier_state='needs_review',status='needs_review',last_error_code='supplier_network_unknown',updated_at_ms=? WHERE order_id=?"
    ).bind(Date.now(),orderId).run();
  }
}

async function resumeVerifiedPendingActivations(env){
  if(!env.NEW_ASAAS_DB||!env.APP_DB)return;
  const pending=await env.NEW_ASAAS_DB.prepare(
    "SELECT order_id FROM pix_orders WHERE status='awaiting_payment' AND "+
    "supplier_state='not_submitted' AND paid_at_ms IS NOT NULL AND "+
    "last_error_code='pending_verified_retry' ORDER BY updated_at_ms LIMIT 3"
  ).all();
  for(const p of pending.results||[]){
    const existing=await env.APP_DB.prepare(
      "SELECT request_id FROM activation_requests WHERE request_id=?"
    ).bind(p.order_id).first();
    if(existing){
      await env.NEW_ASAAS_DB.prepare(
        "UPDATE pix_orders SET status='needs_review',last_error_code='activation_record_exists',updated_at_ms=? WHERE order_id=? AND status='awaiting_payment' AND last_error_code='pending_verified_retry'"
      ).bind(Date.now(),p.order_id).run();
      continue;
    }
    // Reconciliation confirms the real Asaas payment and uses an atomic claim.
    // Only then is the supplier called; there is no new Pix or extra charge.
    await reconcilePaidPayment(env,p.order_id);
    await env.NEW_ASAAS_DB.prepare(
      "UPDATE pix_orders SET last_error_code=NULL WHERE order_id=? AND supplier_state='accepted' AND last_error_code='pending_verified_retry'"
    ).bind(p.order_id).run();
  }
}
async function submitWalletOrder(env,orderId){
 const db=env.NEW_ASAAS_DB;
 if(!env.ACTIVATION_SERVICE)return;
 const nonce=crypto.randomUUID(),now=Date.now();
 // Atomically claim only a verified wallet-funded order with its matching debit.
 const claim=await db.prepare("UPDATE pix_orders SET supplier_state='submitting',fulfill_nonce=?,last_payment_check_at_ms=?,updated_at_ms=? WHERE order_id=? AND status='paid_pending_activation' AND supplier_state='not_submitted' AND external_reference='wallet-order-'||order_id AND EXISTS(SELECT 1 FROM activation_wallet_spends w JOIN activation_wallet_ledger l ON l.kind='activation' AND l.reference_id=w.order_id AND l.owner_user_id=w.owner_user_id AND l.delta_cents=-w.amount_cents WHERE w.order_id=pix_orders.order_id AND w.owner_user_id=pix_orders.owner_user_id AND w.amount_cents=pix_orders.amount_cents) AND NOT EXISTS(SELECT 1 FROM activation_wallet_holds h WHERE h.owner_user_id=pix_orders.owner_user_id)").bind(nonce,now,now,orderId).run();
 if(!claim.meta?.changes)return;
 try{
  const res=await env.ACTIVATION_SERVICE.fetch("https://private.internal/internal/paid-activation",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({orderId,nonce})});
  const result=await res.json().catch(()=>null);
  if(res.status===202&&result?.accepted===true){
   await db.prepare("UPDATE pix_orders SET supplier_state='accepted',updated_at_ms=? WHERE order_id=? AND supplier_state='submitting' AND fulfill_nonce=?").bind(Date.now(),orderId,nonce).run();
   return;
  }
 }catch{}
 await db.prepare("UPDATE pix_orders SET status='needs_review',supplier_state='needs_review',last_error_code='wallet_supplier_unconfirmed',updated_at_ms=? WHERE order_id=? AND supplier_state='submitting' AND fulfill_nonce=?").bind(Date.now(),orderId,nonce).run();
}
function walletDependencies(env){
 return {appPassword,sealAppPassword:(orderId,password)=>sealAppPassword(env,orderId,password),activationsPaused:()=>activationsPaused(env),authenticatedOwner,hasPaidEntitlement:async(request,owner)=>await isAuthorizedAdmin(request,owner)||await hasPaidAppEntitlement(request,owner),merchantReady:()=>merchantReady(env,false),asaasEnvironment:()=>{const host=asaasHost(env);return host?host.includes("sandbox")?"sandbox":"production":null},paymentCall:(path,options)=>paymentCall(env,path,options),macAddress,activationIdentifier,summarizeOrder:(order,withQr)=>summarizeOrder(env,order,withQr),submitWalletOrder:id=>submitWalletOrder(env,id)};
}
function annualDependencies(env){return {authenticatedOwner,hasPaidAppEntitlement,isAuthorizedAdmin,merchantReady,asaasHost,paymentCall:(path,opts)=>paymentCall(env,path,opts)};}
function tvplusDependencies(env) {
  return {authenticatedOwner,hasPaidAppEntitlement,merchantReady,asaasHost,dueDate,
    paymentCall:(path,opts)=>paymentCall(env,path,opts)};
}
export default {
  async scheduled(event,env,ctx){
    if(event?.cron==='*/1 * * * *'||event?.cron==='* * * * *'){
      ctx.waitUntil(probeProviderReadOnly(env).catch(()=>{}));
      ctx.waitUntil(resumeVerifiedPendingActivations(env).catch(()=>{}));
      ctx.waitUntil(annualScheduled(env,ctx,annualDependencies(env)).catch(()=>{}));
      ctx.waitUntil(walletScheduled(env,ctx,walletDependencies(env)).catch(()=>{}));
      ctx.waitUntil(probeActivationMp(env).catch(()=>{}));
      ctx.waitUntil(reconcileMpActivations(env).catch(()=>{}));
    }
    else ctx.waitUntil(probeProviderReadOnly(env).catch(()=>{}));
    if(env.TVPLUS_DB)ctx.waitUntil(tvplusScheduled(env,ctx,tvplusDependencies(env)).catch(()=>{}));
  },
  async fetch(request,env,ctx){
    const url=new URL(request.url);
    const origin=request.headers.get("origin")||"";
    if(request.method==="OPTIONS"){
      return SITE_ORIGINS.has(origin)?
        new Response(null,{status:204,headers:financialHeaders(origin)}):
        new Response(null,{status:403});
    }
    if(origin&&!SITE_ORIGINS.has(origin))return checkoutReply({error:"forbidden_origin"},403,origin);
    if(url.pathname==="/internal/telegram/pix/create" || url.pathname==="/internal/telegram/pix/status" || url.pathname==="/internal/telegram/pix/events" || url.pathname==="/internal/telegram/wallet/events" || url.pathname==="/internal/telegram/wallet/ack" || url.pathname==="/internal/telegram/wallet/spend" || url.pathname==="/internal/telegram/wallet/topup") {
      if(request.method!=="POST")return json({error:"method_not_allowed"},405);
      // Private service-to-service bridge; the user UUID comes only from the
      // linked Telegram chat resolved by our trusted Stream Monitor backend.
      const expected=env.SM_TELEGRAM_PIX_BRIDGE_SECRET;
      const supplied=request.headers.get("x-sm-telegram-bridge")||"";
      if(typeof expected!=="string"||expected.length<64||supplied.length!==expected.length)
        return json({error:"unauthorized"},401);
      const encoder=new TextEncoder();
      const [a,b]=await Promise.all([
        crypto.subtle.digest("SHA-256",encoder.encode(expected)),
        crypto.subtle.digest("SHA-256",encoder.encode(supplied))
      ]);
      const av=new Uint8Array(a),bv=new Uint8Array(b);
      let mismatch=0;for(let i=0;i<av.length;i++)mismatch|=av[i]^bv[i];
      if(mismatch!==0)return json({error:"unauthorized"},401);
      const raw=await request.text();
      if(raw.length>1400)return json({error:"request_too_large"},413);
      let data;try{data=JSON.parse(raw)}catch{return json({error:"invalid_json"},400)}
      if(url.pathname==="/internal/telegram/wallet/events")return json({items:await walletAdminEvents(env)},200);
      if(url.pathname==="/internal/telegram/wallet/ack"){
        const ok=await acknowledgeWalletAdminEvent(env,data?.topupId);
        return json({acknowledged:ok},ok?200:400);
      }
      if(url.pathname==="/internal/telegram/pix/events"){
        // Private read-only event feed; MAC is included solely for the owner-bound Telegram alert.
        // Pix payloads, customer PII and payment credentials are never exposed.
        const rows=await env.NEW_ASAAS_DB.prepare(
          "SELECT p.order_id AS orderId,p.owner_user_id AS ownerId,p.app_id AS appId,"+
          "p.mac_normalized AS mac,p.status,p.supplier_state AS supplierState,p.paid_at_ms AS paidAtMs,"+
          "p.updated_at_ms AS updatedAtMs,p.amount_cents AS amountCents,"+
          "CASE WHEN s.order_id IS NOT NULL AND l.id IS NOT NULL THEN 'wallet' WHEN p.external_reference NOT LIKE 'wallet-order-%' AND p.asaas_payment_id IS NOT NULL THEN 'pix' ELSE NULL END AS paymentMethod,"+
          "CASE WHEN l.id IS NOT NULL AND (SELECT count(*) FROM activation_wallet_ledger z WHERE z.owner_user_id=l.owner_user_id AND z.created_at_ms=l.created_at_ms)=1 THEN (SELECT sum(z.delta_cents) FROM activation_wallet_ledger z WHERE z.owner_user_id=l.owner_user_id AND z.created_at_ms<=l.created_at_ms) ELSE NULL END AS balanceAfterCents "+
          "FROM pix_orders p LEFT JOIN activation_wallet_spends s ON s.order_id=p.order_id AND s.owner_user_id=p.owner_user_id AND s.amount_cents=p.amount_cents "+
          "LEFT JOIN activation_wallet_ledger l ON l.kind='activation' AND l.reference_id=p.order_id AND l.owner_user_id=p.owner_user_id AND l.delta_cents=-p.amount_cents "+
          "WHERE p.paid_at_ms IS NOT NULL AND p.updated_at_ms>? "+
          "AND p.status IN('paid_pending_activation','activated','needs_review','refunded','failed') "+
          "ORDER BY p.updated_at_ms DESC LIMIT 200"
        ).bind(Date.now()-7*86400000).all();
        const items=rows.results||[];
        // Resolve catalog labels once per distinct app; fallback leaves receipt usable.
        const names=new Map();
        for(const id of new Set(items.map(o=>o.appId))){
          try{const app=await env.APP_DB.prepare("SELECT name FROM app_catalog WHERE app_id=?").bind(id).first();if(typeof app?.name==="string")names.set(id,app.name.slice(0,120));}catch{}
        }
        return json({items:items.map(o=>({...o,appName:names.get(o.appId)||null}))},200);
      }
      if(!uuid(data?.ownerId))return json({error:"owner_invalid"},400);
      if(url.pathname==="/internal/telegram/wallet/topup"){
        // Same bridge, same topup routine as the panel (Asaas static Pix, credited only by the verified webhook/reconcile).
        if(!await walletEnabled(env.NEW_ASAAS_DB))return json({error:"Carteira temporariamente indisponível."},503);
        return createTopup(env,data.ownerId,data,walletDependencies(env));
      }
      if(url.pathname==="/internal/telegram/wallet/spend"){
        // Only the authenticated private bridge reaches this branch. Its server-side caller rechecks paid entitlement and chat ownership before every spend.
        if(!await walletEnabled(env.NEW_ASAAS_DB))return json({error:"Carteira temporariamente indisponível."},503);
        return spendWallet(env,data.ownerId,data,walletDependencies(env),ctx);
      }
      if(url.pathname==="/internal/telegram/pix/status"){
        if(!uuid(data?.orderId))return json({error:"invalid_order"},400);
        const order=await env.NEW_ASAAS_DB.prepare(
          "SELECT * FROM pix_orders WHERE order_id=? AND owner_user_id=?"
        ).bind(data.orderId,data.ownerId).first();
        if(!order)return json({error:"not_found"},404);
        if(order.status==="awaiting_payment" &&
           Date.now()-Number(order.last_payment_check_at_ms||0)>45000){
          await env.NEW_ASAAS_DB.prepare(
            "UPDATE pix_orders SET last_payment_check_at_ms=? WHERE order_id=?"
          ).bind(Date.now(),order.order_id).run();
          if(ctx?.waitUntil)ctx.waitUntil((async()=>{
            if(order.static_qr_id&&!order.asaas_payment_id)await locateStaticPayment(env,order);
            await reconcilePaidPayment(env,order.order_id);
          })().catch(()=>{}));
        }
        const fresh=await env.NEW_ASAAS_DB.prepare(
          "SELECT * FROM pix_orders WHERE order_id=? AND owner_user_id=?"
        ).bind(data.orderId,data.ownerId).first();
        return json(await summarizeOrder(env,fresh,false),200);
      }
      const result=await createCheckout(env,data.ownerId,{
        appId:data.appId,mac:data.mac,appPassword:data.appPassword,requestId:data.requestId,acknowledged:data.acknowledged
      },false,null,data.giftEligible===true?Date.now()+31*60_000:0);
      return json(result.body,result.status);
    }
    if(url.pathname==="/v1/wallet/admin/courtesy"){
      if(request.method!=="POST")return checkoutReply({error:"Método não permitido."},405,origin);
      try{
        const actor=await authenticatedOwner(request);
        if(!actor)return checkoutReply({error:"Entre novamente."},401,origin);
        if(!await isAuthorizedAdmin(request,actor))return checkoutReply({error:"Acesso exclusivo do administrador."},403,origin);
        const raw=await request.text();if(raw.length>2000)return checkoutReply({error:"Solicitação inválida."},400,origin);
        let p;try{p=JSON.parse(raw);}catch{return checkoutReply({error:"Solicitação inválida."},400,origin);}
        const validUUID=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
        const email=typeof p?.email==="string"?p.email.trim().toLowerCase():"",reason=typeof p?.reason==="string"?p.reason.trim():"";
        if(!validUUID(p?.ownerId)||!validUUID(p?.requestId)||!Number.isSafeInteger(p?.amountCents)||p.amountCents<1||p.amountCents>50000||!email||email.length>254||!reason||reason.length>250||p.confirmed!==true)return checkoutReply({error:"Confira o cliente, valor (até R$ 500), motivo e confirmação."},400,origin);
        // Resolve the recipient again using the same admin-authorized live directory as the panel.
        const lookup=await fetch("https://yiwyfiaqehhmngqngxvx.supabase.co/rest/v1/rpc/get_admin_users_v2",{method:"POST",headers:{authorization:request.headers.get("authorization"),apikey:request.headers.get("x-sm-public-key"),"content-type":"application/json"},body:"{}",signal:AbortSignal.timeout(8000)});
        const users=await lookup.json().catch(()=>null);
        if(!lookup.ok||!Array.isArray(users))return checkoutReply({error:"Não foi possível confirmar o destinatário."},503,origin);
        if(users.filter(u=>u?.id===p.ownerId&&String(u.email||"").trim().toLowerCase()===email).length!==1)return checkoutReply({error:"Destinatário não confirmado. Atualize os usuários."},409,origin);
        const db=env.NEW_ASAAS_DB;
        await db.prepare("INSERT OR IGNORE INTO activation_wallet_courtesy_grants(id,owner_user_id,amount_cents,granted_by,reason,created_at_ms) SELECT ?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM activation_wallet_holds WHERE owner_user_id=?)").bind(p.requestId,p.ownerId,p.amountCents,actor,reason,Date.now(),p.ownerId).run();
        const entry=await db.prepare("SELECT g.owner_user_id,g.amount_cents,g.granted_by,g.reason,l.delta_cents,l.kind FROM activation_wallet_courtesy_grants g JOIN activation_wallet_ledger l ON l.reference_id=g.id AND l.kind='courtesy' AND l.owner_user_id=g.owner_user_id WHERE g.id=?").bind(p.requestId).first();
        if(!entry||entry.owner_user_id!==p.ownerId||entry.amount_cents!==p.amountCents||entry.delta_cents!==p.amountCents||entry.granted_by!==actor||entry.reason!==reason)return checkoutReply({error:"Crédito não confirmado. Confira o extrato antes de tentar novamente."},409,origin);
        const b=await db.prepare("SELECT coalesce(sum(delta_cents),0) balance FROM activation_wallet_ledger WHERE owner_user_id=?").bind(p.ownerId).first();
        return checkoutReply({ok:true,requestId:p.requestId,amountCents:p.amountCents,balanceCents:Number(b?.balance||0)},200,origin);
      }catch{return checkoutReply({error:"Não foi possível confirmar a cortesia. Confira o extrato antes de repetir."},503,origin);}
    }
    if(url.pathname.startsWith("/v1/wallet/")){
      let response;
      try{response=await walletApi(request,env,ctx,walletDependencies(env));}catch{return checkoutReply({error:"Não foi possível consultar a carteira. Nenhuma nova cobrança deve ser repetida sem conferir o histórico."},503,origin);}
      for(const [k,v] of Object.entries(financialHeaders(origin)))response.headers.set(k,v);
      return response;
    }
    if(url.pathname.startsWith("/v1/annual/")){
      let response;try{response=await annualApi(request,env,ctx,annualDependencies(env));}catch{response=json({error:"Não foi possível consultar o pedido anual."},503);}
      for(const [header,value] of Object.entries(financialHeaders(origin)))response.headers.set(header,value);
      return response;
    }
    if(url.pathname.startsWith("/v1/tvplus/")){
      const response=await tvplusApi(request,env,ctx,tvplusDependencies(env));
      for(const [header,value] of Object.entries(financialHeaders(origin)))
        response.headers.set(header,value);
      return response;
    }
    if(url.pathname.startsWith("/v1/pix/")){
      let account;
      try{account=await authenticatedAccount(request)}catch{return checkoutReply({error:"auth_unavailable"},503,origin)}
      if(!account)return checkoutReply({error:"Entre novamente na sua conta."},401,origin);
      const userId=account.id;
      if(request.method==="GET"&&url.pathname==="/v1/pix/access"){
        try{const a=await trialQuota(env,account,await activationEntitlement(request,env,account,await isAuthorizedAdmin(request,userId)));const {trialStartMs,...publicAccess}=a;return checkoutReply({...publicAccess,serverTime:new Date().toISOString()},200,origin);}catch{return checkoutReply({error:"Não foi possível validar seu acesso."},503,origin);}
      }
      if(request.method==="GET"&&url.pathname==="/v1/pix/ready"){
        const admin=await isAuthorizedAdmin(request,userId);
        return checkoutReply({ready:await merchantReady(env,admin,ACTIVATION_MP_ONLY),canary:admin},200,origin);
      }
      if(request.method==="POST"&&url.pathname==="/v1/pix/cancel-unpaid"){
        const data=await request.json().catch(()=>null);
        const result=await cancelStaticPix(env,userId,data,{uuid,merchantReady:()=>merchantReady(env,false,ACTIVATION_MP_ONLY),environment:()=>asaasHost(env)?.includes("sandbox")?"sandbox":"production",paymentCall:(path,options)=>paymentCall(env,path,options)});
        return checkoutReply(result.body,result.status,origin);
      }
      if(request.method==="POST"&&url.pathname==="/v1/pix/create"){
        const adminCanary=await isAuthorizedAdmin(request,userId);
        // Reject unpaid accounts BEFORE parsing payload, writing a payment
        // ledger entry or contacting the payment provider. Admin canary is
        // separately protected by a verified server-side role check.
        let trial=null;
        if(!adminCanary){
          let access;
          try{access=await trialQuota(env,account,await activationEntitlement(request,env,account));}
          catch{return checkoutReply({error:"Não foi possível validar seu acesso agora. Tente novamente.",charged:false},503,origin);}
          if(!access.allowed&&access.kind!=="trial_limit")return checkoutReply({error:access.kind==="email_unconfirmed"?"Confirme seu e-mail para usar o teste de 24 horas.":access.kind==="verification_required"?"Teste indisponível por segurança. Entre em contato com o suporte ou ative sua assinatura.":"A ativação de aplicativos é exclusiva para assinantes. Assine o Stream Monitor para continuar.",charged:false,requiresSubscription:true},403,origin);
          if(access.kind==="trial"||access.kind==="trial_limit")trial=access;
        }
        const data=await request.json().catch(()=>null);
        // Reuse the same server-side paid entitlement as normal app checkout.
        // Resellers with available credits qualify; trials and admin canaries do not.
        let giftExpiresAt=0;
        if(!trial&&!adminCanary&&data?.appId==="1704894303347x184932924313636160"){
          try{if(await hasPaidAppEntitlement(request,userId))giftExpiresAt=Date.now()+31*60_000;}catch{}
        }
        const result=await createCheckout(env,userId,data,adminCanary,trial,giftExpiresAt);
        return checkoutReply(result.body,result.status,origin);
      }
      if(request.method==="GET"&&url.pathname==="/v1/pix/orders"){
        const rows=await env.NEW_ASAAS_DB.prepare(
          "SELECT order_id AS orderId,app_id AS appId,mac_normalized AS mac,"+
          "amount_cents AS amountCents,status,supplier_state AS supplierState,"+
          "created_at_ms AS createdAt FROM pix_orders WHERE owner_user_id=?"+
          " ORDER BY created_at_ms DESC LIMIT 30"
        ).bind(userId).all();
        return checkoutReply({items:rows.results||[]},200,origin);
      }
      if(request.method==="GET"&&url.pathname==="/v1/pix/status"){
        const id=url.searchParams.get("orderId");
        if(!uuid(id))return checkoutReply({error:"Pedido inválido."},400,origin);
        const order=await env.NEW_ASAAS_DB.prepare(
          "SELECT * FROM pix_orders WHERE order_id=? AND owner_user_id=?"
        ).bind(id,userId).first();
        if(!order)return checkoutReply({error:"Pedido não encontrado."},404,origin);
        // Throttle paid status reconciliation. Never poll payment gateway every UI re-render.
        if(order.status==="awaiting_payment" &&
          Date.now()-Number(order.last_payment_check_at_ms||0)>45000){
          await env.NEW_ASAAS_DB.prepare(
            "UPDATE pix_orders SET last_payment_check_at_ms=? WHERE order_id=?"
          ).bind(Date.now(),id).run();
          if(ctx?.waitUntil)ctx.waitUntil((async()=>{
            if(order.static_qr_id&&!order.asaas_payment_id)await locateStaticPayment(env,order);
            await reconcilePaidPayment(env,id);
          })().catch(()=>{}));
        }
        const fresh=await env.NEW_ASAAS_DB.prepare(
          "SELECT * FROM pix_orders WHERE order_id=? AND owner_user_id=?"
        ).bind(id,userId).first();
        return checkoutReply(await summarizeOrder(env,fresh,true),200,origin);
      }
      return checkoutReply({error:"not_found"},404,origin);
    }
    if(url.pathname==="/health"&&request.method==="GET"){
      // Public probe must not reveal provider, credential status, environment or merchant data.
      return json({status:"ok"});
    }
    if(url.pathname==="/webhooks/lynxpix"){
      if(request.method!=="POST")return json({error:"method_not_allowed"},405);
      const raw=await request.text().catch(()=>"");
      if(raw.length>16000)return json({error:"payload_too_large"},413);
      // Signed when LYNXPIX_WEBHOOK_SECRET is set. Either way the hook is only a trigger:
      // the charge is re-read from LynxPix before anything changes.
      const sig=await lynxSignatureOk(env,raw,request.headers.get("x-lynx-signature"));
      if(sig===false)return json({error:"invalid_signature"},401);
      let body=null;try{body=JSON.parse(raw)}catch{return json({error:"invalid_json"},400)}
      const id=String(body?.data?.id||"");
      if(!/^[A-Za-z0-9_-]{3,80}$/.test(id)||!String(body?.event||"").startsWith("pixQrCode."))return json({received:true});
      try{await reconcileByQrId(env,LX_QR+id);return json({received:true});}
      catch{return json({error:"temporary_unavailable"},503);}
    }
    if(url.pathname==="/webhooks/mercadopago"){
      if(request.method!=="POST")return json({error:"method_not_allowed"},405);
      const raw=await request.text().catch(()=>"");
      if(raw.length>8000)return json({error:"payload_too_large"},413);
      let body=null;try{body=JSON.parse(raw)}catch{}
      const id=String(body?.data?.id??url.searchParams.get("data.id")??url.searchParams.get("id")??"");
      const type=String(body?.type??url.searchParams.get("type")??url.searchParams.get("topic")??"");
      if(!/^\d{1,30}$/.test(id)||(type&&type!=="payment"))return json({received:true});
      try{
        const c=await mpBridge(env,{action:"get",id});
        const pay=asPayment(c);
        if(!pay||!c.reference)return json({received:true});
        const qrId=MP_QR+id,ref=c.reference;
        if(ref.startsWith("tvplus-")&&env.TVPLUS_DB){
          const o=await env.TVPLUS_DB.prepare("SELECT order_id FROM tvplus_orders WHERE static_qr_id=? AND external_reference=?").bind(qrId,ref).first();
          if(o)await reconcileTvplusPayment(env,o.order_id,tvplusDependencies(env));
        }else if(ref.startsWith("wallet-")){
          await handleWalletWebhook(env,{eventId:"mp-"+id,eventType:"PAYMENT_UPDATED",paymentId:pay.id,reference:ref,qrId,status:pay.status},walletDependencies(env));
        }else{
          const o=await env.NEW_ASAAS_DB.prepare("SELECT * FROM pix_orders WHERE static_qr_id=? AND external_reference=?").bind(qrId,ref).first();
          if(o){await locateStaticPayment(env,o);await reconcilePaidPayment(env,o.order_id);}
          else{
            const a=await env.NEW_ASAAS_DB.prepare("SELECT order_id FROM annual_dns_orders WHERE static_qr_id=? AND order_id=?").bind(qrId,ref).first().catch(()=>null);
            if(a)await reconcileAnnual(env,a.order_id,annualDependencies(env));
          }
        }
        return json({received:true});
      }catch{return json({error:"temporary_unavailable"},503);}
    }
    const isWebhook=url.pathname==="/webhooks/asaas/ativacoes" ||
      url.pathname==="/eventos/pagamentos";
    if(isWebhook&&request.method==="POST"){
      if(!env.NEW_ASAAS_DB || !env.ASAAS_ATIVACOES_NOVA_WEBHOOK_TOKEN)
        return json({error:"webhook_not_configured"},503);
      const auth=request.headers.get("asaas-access-token")||"";
      if(!(await secureEquals(auth,env.ASAAS_ATIVACOES_NOVA_WEBHOOK_TOKEN)))
        return json({error:"unauthorized"},401);
      const len=Number(request.headers.get("content-length"));
      if(Number.isFinite(len) && len>32000)return json({error:"payload_too_large"},413);
      // Enforce a byte limit before buffering any untrusted webhook payload.
      let data;
      try{
        if(!request.body)return json({error:"invalid_body"},400);
        const reader=request.body.getReader(), chunks=[];
        let length=0;
        while(true){
          const next=await reader.read();
          if(next.done)break;
          length+=next.value.byteLength;
          if(length>32000){
            await reader.cancel().catch(()=>{});
            return json({error:"payload_too_large"},413);
          }
          chunks.push(next.value);
        }
        const body=new Uint8Array(length);
        let offset=0;
        for(const chunk of chunks){body.set(chunk,offset);offset+=chunk.byteLength;}
        data=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(body));
      }catch{return json({error:"invalid_json"},400)}
      const eventId=safeStr(data?.id,120);
      const eventType=safeStr(data?.event,100);
      const paymentId=safeStr(data?.payment?.id,120);
      const reference=safeStr(data?.payment?.externalReference,180);
      const status=safeStr(data?.payment?.status,100);
      const qrId=safeStr(data?.payment?.pixQrCodeId,120);
      const customerId=safeStr(data?.payment?.customer,120);
      if(!eventId||!eventType||!eventType.startsWith("PAYMENT_")||!paymentId)
        return json({error:"invalid_event"},400);
      // Only TV+ events use the new D1. A temporary TV+ issue must never
      // interrupt the EXISTING app-activation webhook path.
      const tvplusQrMatch=qrId&&env.TVPLUS_DB?await env.TVPLUS_DB.prepare("SELECT order_id FROM tvplus_orders WHERE static_qr_id=?").bind(qrId).first().catch(()=>null):null;
      if((typeof reference==="string" && reference.startsWith("tvplus-"))||tvplusQrMatch){
        if(!env.TVPLUS_DB)return json({error:"tvplus_webhook_unavailable"},503);
        try{
          const matched=await handleTvplusWebhook(env,{
            eventId,eventType,paymentId,reference,status,qrId
          },ctx,tvplusDependencies(env));
          if(!matched)return json({error:"tvplus_order_unmatched"},503);
          return json({received:true});
        }catch{return json({error:"tvplus_storage_unavailable"},503);}
      }
      // Route recharge payments only to the wallet ledger, never to an app order.
      try{
        const wallet=await handleWalletWebhook(env,{eventId,eventType,paymentId,reference,qrId,status},walletDependencies(env));
        if(wallet.matched)return json({received:wallet.ok},wallet.ok?200:503);
      }catch{
        // Only wallet-tagged events may be held for retry on a wallet failure.
        // This preserves the existing app Pix flow when the wallet is unavailable.
        if(typeof reference==="string"&&reference.startsWith("wallet-"))return json({error:"wallet_reconciliation_unavailable"},503);
      }
      // Minimal metadata only. Do not persist name, CPF/CNPJ, address or full webhook JSON.
      try{
        const order=await env.NEW_ASAAS_DB.prepare(
          "SELECT order_id,static_qr_id,status,last_error_code FROM pix_orders WHERE "+
          "(asaas_payment_id=? AND external_reference=?) OR "+
          "(static_qr_id=? AND (status IN('awaiting_payment','paid_pending_activation','activated','needs_review') OR (status='cancelled' AND last_error_code='pix_cancelled_by_user'))) LIMIT 1"
        ).bind(paymentId,reference||"",qrId||"").first();
        if(order?.static_qr_id&&qrId===order.static_qr_id){
          // Only a signed Asaas event can attach the payment id; verification fetches it again.
          await env.NEW_ASAAS_DB.prepare(
            "UPDATE pix_orders SET asaas_payment_id=COALESCE(asaas_payment_id,?),"+
            "asaas_customer_id=COALESCE(asaas_customer_id,?),updated_at_ms=? "+
            "WHERE order_id=? AND static_qr_id=? AND (asaas_payment_id IS NULL OR asaas_payment_id=?)"
          ).bind(paymentId,customerId||null,Date.now(),order.order_id,qrId,paymentId).run();
        }
        if(order&&["PAYMENT_RECEIVED","PAYMENT_CONFIRMED"].includes(eventType)){
          // A late signed receipt must go to manual reconciliation, never a second supplier call.
          await env.NEW_ASAAS_DB.prepare("UPDATE pix_orders SET status='needs_review',supplier_state='needs_review',last_error_code='late_pix_after_cancel',updated_at_ms=? WHERE order_id=? AND status='cancelled' AND last_error_code='pix_cancelled_by_user'").bind(Date.now(),order.order_id).run();
        }
        const result=await env.NEW_ASAAS_DB.prepare(
          "INSERT OR IGNORE INTO pix_webhook_events"+
          "(event_id,event_type,asaas_payment_id,external_reference,payment_status,received_at_ms,reconciliation_status,order_id) "+
          "VALUES(?,?,?,?,?,?,?,?)"
        ).bind(eventId,eventType,paymentId,reference,status,Date.now(),
          order?"pending":"unmatched",order?.order_id||null).run();
        if(order && ctx?.waitUntil && (eventType==="PAYMENT_RECEIVED"||
          eventType==="PAYMENT_CONFIRMED"))
          ctx.waitUntil(reconcilePaidPayment(env,order.order_id).catch(()=>{}));
        return json({received:true,duplicate:(result.meta?.changes||0)===0});
      }catch{
        return json({error:"temporary_storage_unavailable"},503);
      }
    }
    if(isWebhook)return json({error:"method_not_allowed"},405);

    return json({error:"not_found"},404);
  }
};
