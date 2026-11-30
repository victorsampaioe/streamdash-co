import {refreshPublicServerStatus} from "./public-server-status.mjs";
import {refreshAchievements} from "./achievement-snapshot.mjs";
import {refreshRanking} from "./ranking-snapshot.mjs";
import {refreshPublicResellerPages} from "./public-reseller-pages.mjs";
/**
 * Stream Monitor migration read-only drift monitor.
 * This Worker DOES NOT perform database cutover, authenticate customers,
 * decrypt credentials, submit payments, or deliver notifications.
 */
const HEADERS={"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer"};
const KEYS=["profiles","auth_users","roles","servers","subscriptions","payments","alert_channels","telegram_outbox","credentialed_servers","active_pg_cron","storage_objects"];
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:HEADERS});
async function authorized(request,env){
 const auth=/^Bearer ([a-f0-9]{64})$/.exec(request.headers.get("authorization")||"");
 if(!auth||!/^[a-f0-9]{64}$/.test(env.MIGRATION_RECONCILE_TOKEN||""))return false;
 const enc=new TextEncoder();
 const [a,b]=await Promise.all([
  crypto.subtle.digest("SHA-256",enc.encode(auth[1])),
  crypto.subtle.digest("SHA-256",enc.encode(env.MIGRATION_RECONCILE_TOKEN))
 ]);
 let mismatch=0;
 const x=new Uint8Array(a),y=new Uint8Array(b);
 for(let i=0;i<32;i++)mismatch|=x[i]^y[i];
 return mismatch===0;
}
function valid(body){
 if(!body||typeof body!=="object"||Array.isArray(body))return false;
 if(Object.keys(body).sort().join(",")!=="counts,schema_version,source_time_ms")return false;
 if(body.schema_version!==1||!Number.isSafeInteger(body.source_time_ms)||
  Math.abs(Date.now()-body.source_time_ms)>600_000)return false;
 if(!body.counts||typeof body.counts!=="object"||Array.isArray(body.counts)||
   Object.keys(body.counts).sort().join(",")!==KEYS.slice().sort().join(","))return false;
 return KEYS.every(k=>Number.isSafeInteger(body.counts[k])&&body.counts[k]>=0&&body.counts[k]<=1e10);
}
const SNAPSHOT_V2_KEYS=[
  "profiles","auth_users","roles","servers","subscriptions","payments",
  "alert_channels","telegram_outbox","credentialed_servers",
];
const SNAPSHOT_V2_PATH="/api/public/migration/snapshot";
const SNAPSHOT_PUBLIC_JWK={kty:"EC",crv:"P-256",x:"DLVOgguEOh3SHzTZJhJye_J8bj1ajUJIlGSlZjC8n_4",y:"GOVjeYwpDcwXAi9dA8pfZ-mpSsrT78YhDoSL4TyVoo0"};
const SNAPSHOT_V2_ORIGIN="https://streammonitor.site";
const hex=bytes=>[...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,"0")).join("");
/**
 * Periodic read-only count reconciliation. Dedicated ECDSA private key lives
 * ONLY in Cloudflare Worker secret binding. The source route knows only its
 * public key. No row-level customer data, hashes, Pix tokens or IPTV credentials
 * cross this bridge.
 */
async function refreshSignedSourceCounts(env) {
 if(!env.MIGRATION_DB||!env.MIGRATION_SNAPSHOT_SIGNING_JWK)throw Error("snapshot_signer_not_configured");
 const control=await env.MIGRATION_DB.prepare(
   "SELECT (SELECT enabled FROM migration_cutover_control WHERE id=1) AS cutover,"+
   "(SELECT enabled FROM migration_alert_dispatch_control WHERE id=1) AS dispatch"
 ).first();
 if(control?.cutover!==0||control?.dispatch!==0)throw Error("staging_gate_locked");
 const timestamp=String(Date.now());
 const message=["streammonitor-migration-snapshot-v2",timestamp,"GET",SNAPSHOT_V2_PATH].join("\n");
 const jwk=JSON.parse(env.MIGRATION_SNAPSHOT_SIGNING_JWK);
 if(jwk.kty!=="EC"||jwk.crv!=="P-256"||!jwk.d)throw Error("signing_key_invalid");
 if(jwk.x!==SNAPSHOT_PUBLIC_JWK.x||jwk.y!==SNAPSHOT_PUBLIC_JWK.y)throw Error("source_signer_key_mismatch");
 const key=await crypto.subtle.importKey(
   "jwk",jwk,{name:"ECDSA",namedCurve:"P-256"},false,["sign"]
 );
 const signed=await crypto.subtle.sign(
   {name:"ECDSA",hash:"SHA-256"},key,new TextEncoder().encode(message)
 );
 const verificationKey=await crypto.subtle.importKey("jwk",SNAPSHOT_PUBLIC_JWK,{name:"ECDSA",namedCurve:"P-256"},false,["verify"]);
 const selfVerified=await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},verificationKey,signed,new TextEncoder().encode(message));
 if(!selfVerified)throw Error("signature_self_check_failed");
 const res=await fetch(SNAPSHOT_V2_ORIGIN+SNAPSHOT_V2_PATH,{
   method:"GET",redirect:"manual",cache:"no-store",
   headers:{
     "accept":"application/json",
     "x-sm-migration-time":timestamp,
     "x-sm-migration-signature":hex(signed),
   },
   signal:AbortSignal.timeout(15000),
 });
 if(res.status>=300 && res.status<400)throw Error("source_redirect_refused_"+res.status);
 if(!res.ok)throw Error("source_unavailable_"+res.status);
 if(!(res.headers.get("content-type")||"").toLowerCase().startsWith("application/json"))
   throw Error("source_content_type_invalid");
 const body=await res.text();
 if(body.length>3200)throw Error("source_response_too_large");
 const parsed=JSON.parse(body);
 if(parsed?.ok!==true||parsed.schema_version!==2||
    parsed.authority!=="lovable-cloud"||parsed.migration_mode!=="READ_ONLY"||
    !Number.isSafeInteger(parsed.source_time_ms)||
    Math.abs(Date.now()-parsed.source_time_ms)>120000||
    !parsed.counts||typeof parsed.counts!=="object"||Array.isArray(parsed.counts)||
    Object.keys(parsed.counts).sort().join(",")!==SNAPSHOT_V2_KEYS.slice().sort().join(",")||
    !SNAPSHOT_V2_KEYS.every(k=>Number.isSafeInteger(parsed.counts[k])&&parsed.counts[k]>=0&&parsed.counts[k]<=10_000_000))
    throw Error("invalid_source_counts");
 const stage=await stageCounts(env.MIGRATION_DB);
 const drift={};
 for(const key of SNAPSHOT_V2_KEYS)drift[key]=parsed.counts[key]-stage[key];
 drift.auth_password_envelopes_missing=parsed.counts.auth_users-stage.auth_secrets;
 drift.encrypted_server_credentials_missing=parsed.counts.credentialed_servers-stage.encrypted_server_credentials;
 const critical=Object.values(drift).some(v=>v!==0);
 const saved=await env.MIGRATION_DB.prepare(
   "INSERT OR IGNORE INTO migration_readonly_source_counts(source_time_ms,received_at_ms,source_counts_json,"+
   "stage_counts_json,drift_json,has_critical_drift,mode) VALUES(?,?,?,?,?,?,'READ_ONLY')"
 ).bind(parsed.source_time_ms,Date.now(),JSON.stringify(parsed.counts),
   JSON.stringify(stage),JSON.stringify(drift),critical?1:0).run();
 if(saved?.meta?.changes===0)throw Error("source_snapshot_duplicate");
 await env.MIGRATION_DB.prepare("DELETE FROM migration_readonly_source_counts WHERE received_at_ms<?")
   .bind(Date.now()-30*86400_000).run();
 // The migration remains blocked until encrypted secrets, payments, storage,
 // auth and restore checks are all independently verified.
}


/**
 * Optional shadow-only profile pull. Disabled unless explicitly enabled in
 * Cloudflare Worker bindings after the signed source route is published.
 * Uses the existing ECDSA key. Never changes production auth or deletes records.
 */
async function refreshSignedProfiles(env) {
  if(env.MIGRATION_SHADOW_PROFILES_ENABLED!=="true")return {skipped:true};
  if(!env.MIGRATION_DB||!env.MIGRATION_SNAPSHOT_SIGNING_JWK)throw Error("profile_sync_unconfigured");
  const flags=await env.MIGRATION_DB.prepare(
    "SELECT (SELECT enabled FROM migration_cutover_control WHERE id=1) cutover,"+
    "(SELECT enabled FROM migration_alert_dispatch_control WHERE id=1) dispatch"
  ).first();
  if(flags?.cutover!==0||flags?.dispatch!==0)throw Error("shadow_gate_locked");
  const jwk=JSON.parse(env.MIGRATION_SNAPSHOT_SIGNING_JWK);
  if(jwk.kty!=="EC"||jwk.crv!=="P-256"||!jwk.d||
     jwk.x!==SNAPSHOT_PUBLIC_JWK.x||jwk.y!==SNAPSHOT_PUBLIC_JWK.y)
    throw Error("profile_signer_mismatch");
  const key=await crypto.subtle.importKey(
    "jwk",jwk,{name:"ECDSA",namedCurve:"P-256"},false,["sign"]
  );
  const path="/api/public/migration/shadow-profiles";
  const start=Date.now(),seen=new Set(),snapshot="signed-profile-"+start;
  let pages=0;
  const profileWrites=[];
  for(let page=0;page<100;page++){
    const timestamp=String(Date.now());
    const signedText=["streammonitor-shadow-profiles-v1",timestamp,"GET",path,String(page)].join("\n");
    const signature=await crypto.subtle.sign(
      {name:"ECDSA",hash:"SHA-256"},key,new TextEncoder().encode(signedText)
    );
    const response=await fetch(SNAPSHOT_V2_ORIGIN+path+"?page="+page,{
      method:"GET",redirect:"manual",cache:"no-store",
      headers:{"accept":"application/json","x-sm-migration-time":timestamp,
               "x-sm-migration-signature":hex(signature)},
      signal:AbortSignal.timeout(15000)
    });
    if(response.status>=300&&response.status<400)throw Error("shadow_source_redirect");
    if(!response.ok)throw Error("shadow_source_http_"+response.status);
    if(!(response.headers.get("content-type")||"").toLowerCase().startsWith("application/json"))
      throw Error("shadow_source_content_type");
    const body=await response.text();
    if(body.length>125000)throw Error("shadow_response_limit");
    const data=JSON.parse(body);
    if(data?.ok!==true||data.schema_version!==1||data.mode!=="SHADOW_ONLY"||
       data.resource!=="profiles"||data.page!==page||data.page_size!==100||
       !Array.isArray(data.records)||data.records.length>100||
       typeof data.has_more!=="boolean"||
       !Number.isSafeInteger(data.source_time_ms)||
       Math.abs(Date.now()-data.source_time_ms)>120000)
      throw Error("shadow_schema_invalid");
    const records=data.records;
    if(data.has_more&&records.length!==100)throw Error("shadow_pagination_inconsistent");
    const clean=[];
    for(const item of records){
      if(!item||typeof item.user_id!=="string"||
         !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(item.user_id)||
         !Number.isSafeInteger(Number(item.credits||0))||
         Number(item.credits||0)<0)throw Error("shadow_record_invalid");
      const columns=["username","email","display_name","parent_id","owner_account_id","source_updated_at"];
      if(columns.some(k=>item[k]!=null&&(typeof item[k]!=="string"||item[k].length>1000)))
        throw Error("shadow_field_invalid");
      if(seen.has(item.user_id))throw Error("shadow_snapshot_changed");
      seen.add(item.user_id);
      clean.push({
        user_id:item.user_id,
        username:item.username??null,
        email:item.email??null,
        display_name:item.display_name??null,
        parent_id:item.parent_id??null,
        owner_account_id:item.owner_account_id??null,
        credits:item.credits??0,
        source_updated_at:item.source_updated_at??null
      });
    }
    if(clean.length){
      profileWrites.push(env.MIGRATION_DB.prepare(
        "INSERT INTO migration_users_stage(user_id,username,email,display_name,parent_id,owner_account_id,"+
        "credits,source_updated_at,imported_at,source_snapshot_id) "+
        "SELECT json_extract(value,'$.user_id'),json_extract(value,'$.username'),"+
        "json_extract(value,'$.email'),json_extract(value,'$.display_name'),"+
        "json_extract(value,'$.parent_id'),json_extract(value,'$.owner_account_id'),"+
        "json_extract(value,'$.credits'),json_extract(value,'$.source_updated_at'),"+
        "datetime('now'),? FROM json_each(?) WHERE 1=1 "+
        "ON CONFLICT(user_id) DO UPDATE SET username=excluded.username,email=excluded.email,"+
        "display_name=excluded.display_name,parent_id=excluded.parent_id,"+
        "owner_account_id=excluded.owner_account_id,credits=excluded.credits,"+
        "source_updated_at=excluded.source_updated_at,imported_at=excluded.imported_at,"+
        "source_snapshot_id=excluded.source_snapshot_id"
      ).bind(snapshot,JSON.stringify(clean)));
    }
    pages++;
    if(!data.has_more)break;
    if(page===99)throw Error("shadow_page_limit");
  }
  // Only tombstone after successful complete signed scan, never delete profile rows.
  if(profileWrites.length>98)throw Error("profile_snapshot_requires_bounded_transaction");
  await env.MIGRATION_DB.batch([
    ...profileWrites,
    env.MIGRATION_DB.prepare("INSERT INTO migration_shadow_tombstones(source_table,source_id,first_seen_missing_at,last_verified_at,source_snapshot_id) SELECT 'profiles',user_id,datetime('now'),datetime('now'),? FROM migration_users_stage WHERE source_snapshot_id IS NOT ? ON CONFLICT(source_table,source_id) DO UPDATE SET last_verified_at=excluded.last_verified_at,source_snapshot_id=excluded.source_snapshot_id").bind(snapshot,snapshot),
    env.MIGRATION_DB.prepare("DELETE FROM migration_shadow_tombstones WHERE source_table='profiles' AND source_id IN (SELECT user_id FROM migration_users_stage WHERE source_snapshot_id=?)").bind(snapshot)
  ]);
  const state=await env.MIGRATION_DB.prepare("SELECT COUNT(*) AS n FROM migration_users_stage WHERE user_id NOT IN (SELECT source_id FROM migration_shadow_tombstones WHERE source_table='profiles')").first();
  if(Number(state?.n)!==seen.size)throw Error("shadow_profiles_count_drift");
  await env.MIGRATION_DB.prepare(
    "INSERT INTO migration_module_audit(module,status,source_count,edge_count,blocker,last_checked_at) "+
    "VALUES('auto_shadow_profiles','metadata_synced',?,?,?,datetime('now')) "+
    "ON CONFLICT(module) DO UPDATE SET status=excluded.status,"+
    "source_count=excluded.source_count,edge_count=excluded.edge_count,"+
    "blocker=excluded.blocker,last_checked_at=datetime('now')"
  ).bind(seen.size,Number(state.n),"Read-only source, staged metadata; Auth and cutover remain blocked").run();
  return {profiles:seen.size,pages};
}



/** Signed read-only staging mirror for non-secret metadata. Never touches production. */
const SHADOW_METADATA_RESOURCES = [
  "auth_users","roles","servers","subscriptions","payments","alert_channels","telegram_outbox","reseller_wallet","reseller_credit_history","credit_history","payment_finance","telegram_registry"
];
const SHADOW_METADATA_SPEC = {
  mcp_incidents:{table:"migration_mcp_incidents_stage",columns:["id","server_id","started_at","ended_at","incident_type"],pk:["id"],id:"id"},
  video_models:{table:"migration_video_models_stage",columns:["id","title","description","storage_path","duration_seconds","width","height","size_bytes","active","sort_order","created_at"],pk:["id"],id:"id"},
  reseller_site:{table:"migration_reseller_site_stage",columns:["owner_id","slug","display_name","tagline","intro","logo_url","primary_color","accent_color","whatsapp","telegram","show_servers","show_dns","show_novidades","published"],pk:["owner_id"],id:"owner_id"},
  reseller_status:{table:"migration_reseller_status_stage",columns:["owner_id","slug","display_name","description","is_public"],pk:["owner_id"],id:"owner_id"},
  reseller_help:{table:"migration_reseller_help_stage",columns:["owner_id","slug","display_name","tagline","logo_url","whatsapp","enabled"],pk:["owner_id"],id:"owner_id"},
  reseller_help_links:{table:"migration_reseller_help_links_stage",columns:["owner_id","server_id","link_id"],pk:["link_id"],id:"link_id"},
  reseller_server_public:{table:"migration_reseller_server_public_stage",columns:["id","owner_id","name","public_display_name","public_dns_label","show_on_reseller_page"],pk:["id"],id:"id"},
  vitrine_history:{table:"migration_vitrine_history_stage",columns:["id","owner_id","title","format","created_at","storage_path"],pk:["id"],id:"id"},
  vitrine_quota:{table:"migration_vitrine_quota_stage",columns:["quota_id","owner_id","quota_day","used_count"],pk:["quota_id"],id:"quota_id"},
  visual_audit:{table:"migration_visual_audit_stage",columns:["id","owner_id","label","target_url","status","http_status","duration_ms","checked_at","diagnostic","probe_mode","has_capture"],pk:["id"],id:"id"},
  vitrine_brands:{table:"migration_vitrine_brands_stage",columns:["owner_id","name","logo_url","whatsapp","color"],pk:["owner_id"],id:"owner_id"},
  auth_users:{table:"migration_auth_accounts_stage",columns:["user_id","email","email_confirmed","disabled"],pk:["user_id"],id:"user_id",extras:{imported_at:"datetime('now')"}},
  roles:{table:"migration_roles_stage",columns:["user_id","role"],pk:["user_id","role"],id:"user_id||':'||role"},
  servers:{table:"migration_servers_stage",columns:["server_id","owner_id","name","host","category","current_status","dns_status","monitoring_paused","interval_seconds","failure_threshold","health_score","created_at","updated_at","credentials_present"],pk:["server_id"],id:"server_id",extras:{credentials_migrated:"0"},preserve:["credentials_migrated"]},
  subscriptions:{table:"migration_subscriptions_stage",columns:["subscription_id","user_id","plan","status","started_at","expires_at","cancelled_at","source_updated_at"],pk:["subscription_id"],id:"subscription_id"},
  payments:{table:"migration_payments_stage",columns:["payment_id","user_id","subscription_id","provider","provider_payment_id","status","amount_cents","paid_at","source_updated_at"],pk:["payment_id"],id:"payment_id"},
  reseller_wallet:{table:"migration_reseller_wallet_stage",columns:["wallet_id","reseller_id","credits","updated_at"],pk:["wallet_id"],id:"wallet_id"},
  reseller_credit_history:{table:"migration_reseller_credit_history_stage",columns:["transaction_id","user_id","amount","type","created_at"],pk:["transaction_id"],id:"transaction_id"},
  credit_history:{table:"migration_credit_history_stage",columns:["transaction_id","user_id","amount","type","created_at"],pk:["transaction_id"],id:"transaction_id"},
  payment_finance:{table:"migration_payment_finance_stage",columns:["payment_id","user_id","plan","payment_type","method","currency","gross_amount_cents","referral_discount_cents","api_plan_id","store_product_id","source_updated_at"],pk:["payment_id"],id:"payment_id"},
  telegram_registry:{table:"migration_telegram_registry_stage",columns:["channel_id","owner_id","chat_id","enabled"],pk:["channel_id"],id:"channel_id"},
  alert_channels:{table:"migration_alert_channels_stage",columns:["channel_id","owner_id","name","kind","enabled"],pk:["channel_id"],id:"channel_id",extras:{imported_at:"datetime('now')"}},
  telegram_outbox:{table:"migration_telegram_outbox_stage",columns:["outbox_id","idempotency_key","source","status","attempts","created_at","delivered_at","server_id","incident_id","channel_id","alert_event"],pk:["outbox_id"],id:"outbox_id"}
};
function stageIdentity(resource,item){
  if(resource==="roles")return String(item.user_id)+":"+String(item.role);
  const first=SHADOW_METADATA_SPEC[resource].pk[0];
  return item[first];
}
function metadataUpsertSql(spec){
  const cols=[...spec.columns,...Object.keys(spec.extras||{}),"source_snapshot_id"];
  const select=[
    ...spec.columns.map(c=>"json_extract(value,'$."+c+"')"),
    ...Object.values(spec.extras||{}),"?"
  ];
  const updates=cols.filter(c=>!spec.pk.includes(c)&&!(spec.preserve||[]).includes(c))
    .map(c=>c+"=excluded."+c);
  return "INSERT INTO "+spec.table+"("+cols.join(",")+") SELECT "+select.join(",")+
    " FROM json_each(?) WHERE 1=1 ON CONFLICT("+spec.pk.join(",")+
    ") DO UPDATE SET "+updates.join(",");
}
async function refreshSignedMetadata(env,profilesReady=true){
  if(env.MIGRATION_SHADOW_METADATA_ENABLED!=="true")return {skipped:true};
  if(!env.MIGRATION_DB||!env.MIGRATION_SNAPSHOT_SIGNING_JWK)
    throw Error("metadata_source_not_configured");
  const flags=await env.MIGRATION_DB.prepare(
    "SELECT (SELECT enabled FROM migration_cutover_control WHERE id=1) cutover,"+
    "(SELECT enabled FROM migration_alert_dispatch_control WHERE id=1) dispatch"
  ).first();
  if(flags?.cutover!==0||flags?.dispatch!==0)throw Error("metadata_shadow_gate_locked");
  const jwk=JSON.parse(env.MIGRATION_SNAPSHOT_SIGNING_JWK);
  if(jwk.kty!=="EC"||jwk.crv!=="P-256"||!jwk.d||
     jwk.x!==SNAPSHOT_PUBLIC_JWK.x||jwk.y!==SNAPSHOT_PUBLIC_JWK.y)
    throw Error("metadata_signer_mismatch");
  const signer=await crypto.subtle.importKey(
    "jwk",jwk,{name:"ECDSA",namedCurve:"P-256"},false,["sign"]
  );
  const path="/api/public/migration/shadow-metadata";
  for(const resource of [...SHADOW_METADATA_RESOURCES,...(env.MIGRATION_VITRINE_BRANDS_ENABLED==="true"?["vitrine_brands"]:[]),...(env.MIGRATION_VISUAL_AUDIT_ENABLED==="true"?["visual_audit"]:[]),...(env.MIGRATION_VITRINE_STUDIO_ENABLED==="true"?["vitrine_history","vitrine_quota"]:[]),...(env.MIGRATION_VIDEO_MODELS_ENABLED==="true"?["video_models"]:[]),...(env.MIGRATION_MCP_INCIDENTS_ENABLED==="true"?["mcp_incidents"]:[]),...(env.MIGRATION_RESELLER_EDITOR_ENABLED==="true"?["reseller_site","reseller_status","reseller_help","reseller_help_links","reseller_server_public"]:[])]){
    const spec=SHADOW_METADATA_SPEC[resource];
    for(let attempt=0;attempt<3;attempt++){
    const snapshot="signed-meta-"+resource+"-"+Date.now();
    try{
      if(["roles","auth_users"].includes(resource)&&!profilesReady)throw Error("profile_snapshot_not_verified");
      const rows=[],identities=new Set();
      let expectedTotal=null,complete=false;
      for(let page=0;page<100;page++){
        const timestamp=String(Date.now());
        const msg=["streammonitor-shadow-metadata-v1",timestamp,"GET",path,resource,String(page)].join("\n");
        const signature=hex(await crypto.subtle.sign(
          {name:"ECDSA",hash:"SHA-256"},signer,new TextEncoder().encode(msg)
        ));
        const response=await fetch(
          SNAPSHOT_V2_ORIGIN+path+"?resource="+resource+"&page="+page,
          {method:"GET",redirect:"manual",cache:"no-store",
            headers:{"accept":"application/json","x-sm-migration-time":timestamp,
                     "x-sm-migration-signature":signature},
            signal:AbortSignal.timeout(15000)}
        );
        if(response.status>=300&&response.status<400)throw Error("source_redirect");
        if(!response.ok)throw Error("source_http_"+response.status);
        if(!(response.headers.get("content-type")||"").startsWith("application/json"))
          throw Error("source_content_type");
        const raw=await response.text();
        if(raw.length>125000)throw Error("source_response_oversize");
        const data=JSON.parse(raw);
        if(data?.ok!==true||data.schema_version!==1||data.mode!=="SHADOW_ONLY"||
           data.resource!==resource||data.page!==page||data.page_size!==100||
           !Number.isSafeInteger(data.source_time_ms)||
           Math.abs(Date.now()-data.source_time_ms)>120000||
           !Array.isArray(data.records)||data.records.length>100||
           typeof data.has_more!=="boolean"||
           !(data.total_count===null||Number.isSafeInteger(data.total_count)))
          throw Error("source_schema_invalid");
        if(data.total_count!==null){
          if(expectedTotal!==null&&expectedTotal!==data.total_count)
            throw Error("source_changed_mid_scan");
          expectedTotal=data.total_count;
        }
        if(data.has_more&&data.records.length!==100)
          throw Error("source_page_short");
        for(const item of data.records){
          if(!item||typeof item!=="object"||Array.isArray(item)||
             Object.keys(item).sort().join(",")!==spec.columns.slice().sort().join(","))
            throw Error("source_fields_mismatch");
          const id=stageIdentity(resource,item);
          if(typeof id!=="string"||!id||id.length>230)
            throw Error("source_invalid_id");
          if(identities.has(id))throw Error("source_snapshot_changed");
          if(spec.columns.some(c=>{
            const v=item[c];
            return v!==null&&v!==undefined&&
              !(typeof v==="string"&&v.length<=1500)&&
              !(typeof v==="number"&&Number.isSafeInteger(v));
          }))throw Error("source_invalid_value");
          identities.add(id);
          rows.push(item);
        }
        if(!data.has_more){complete=true;break}
      }
      if(!complete||expectedTotal!==null&&rows.length!==expectedTotal)
        throw Error("source_incomplete_snapshot");
      // Only commit a completed source snapshot; no partial-page source writes.
      const sql=metadataUpsertSql(spec);
      if(resource==="auth_users"){
        // Validate the complete signed identity set before touching the staging mirror.
        // Duplicate current emails or an email swap between live identities must fail closed.
        const emails=new Set();
        for(const row of rows){
          if(typeof row.email!=="string"||!row.email.trim())throw Error("source_auth_email_invalid");
          const key=row.email.toLowerCase();
          if(emails.has(key))throw Error("source_auth_email_duplicate");
          emails.add(key);
        }
        const db=env.MIGRATION_DB,statements=[],collisions=new Set();
        for(let i=0;i<rows.length;i+=35){
          const payload=JSON.stringify(rows.slice(i,i+35));
          const found=await db.prepare(
            "SELECT a.user_id FROM json_each(?) j JOIN migration_auth_accounts_stage a "+
            "ON a.email=json_extract(j.value,'$.email') COLLATE NOCASE "+
            "WHERE a.user_id<>json_extract(j.value,'$.user_id')"
          ).bind(payload).all();
          for(const {user_id} of found.results||[]){
            if(identities.has(user_id))throw Error("source_auth_live_identity_collision");
            collisions.add(user_id);
          }
          statements.push(db.prepare(sql).bind(snapshot,payload));
        }
        const archive=[...collisions].map(id=>db.prepare(
          "UPDATE migration_auth_accounts_stage SET email='archived-'||user_id||'@migration.invalid',disabled=1 "+
          "WHERE user_id=? AND disabled IN(0,1) "+
          "AND (EXISTS(SELECT 1 FROM migration_shadow_tombstones WHERE source_table='auth_users' AND source_id=migration_auth_accounts_stage.user_id) "+
          "OR (EXISTS(SELECT 1 FROM migration_shadow_tombstones WHERE source_table='profiles' AND source_id=migration_auth_accounts_stage.user_id AND last_verified_at>=datetime('now','-10 minutes')) "+
          "AND EXISTS(SELECT 1 FROM migration_module_audit WHERE module='auto_shadow_profiles' AND status='metadata_synced' AND source_count=edge_count AND last_checked_at>=datetime('now','-10 minutes')))) "+
          "AND NOT EXISTS(SELECT 1 FROM migration_auth_sessions_stage WHERE user_id=migration_auth_accounts_stage.user_id AND revoked_at IS NULL) "+
          "AND NOT EXISTS(SELECT 1 FROM auth_users WHERE id=migration_auth_accounts_stage.user_id) "+
          "AND NOT EXISTS(SELECT 1 FROM migration_auth_rsa_stage WHERE user_id=migration_auth_accounts_stage.user_id) "+
          "AND NOT EXISTS(SELECT 1 FROM migration_auth_secret_envelopes WHERE user_id=migration_auth_accounts_stage.user_id) "+
          "AND NOT EXISTS(SELECT 1 FROM migration_subscriptions_stage s WHERE s.user_id=migration_auth_accounts_stage.user_id AND s.status IN ('active','trial') AND (s.expires_at IS NULL OR julianday(s.expires_at)>julianday('now'))) "+
          "AND NOT EXISTS(SELECT 1 FROM migration_roles_stage r WHERE r.user_id=migration_auth_accounts_stage.user_id AND r.role IN ('admin','reseller','sub_reseller') AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='roles' AND t.source_id=r.user_id||':'||r.role)) "+
          "AND (SELECT enabled FROM migration_cutover_control WHERE id=1)=0 "+
          "AND (SELECT enabled FROM migration_alert_dispatch_control WHERE id=1)=0 "+
          "AND (SELECT enabled FROM migration_password_pilot_control WHERE id=1)=0"
        ).bind(id));
        // D1 batches are transactional: an unresolvable collision rolls back ALL auth writes,
        // including any archive operation. Never reassign a credential or user ID.
        if(archive.length+statements.length>100)throw Error("auth_snapshot_requires_bounded_transaction");
        if(statements.length)await db.batch([...archive,...statements]);
      }else{
        for(let i=0;i<rows.length;i+=35){
          await env.MIGRATION_DB.prepare(sql).bind(snapshot,JSON.stringify(rows.slice(i,i+35))).run();
        }
      }
      // Soft tombstones are reversible, and never delete the historical row.
      const current=await env.MIGRATION_DB.prepare(
        "SELECT "+spec.id+" AS id FROM "+spec.table
      ).all();
      const staged=new Set((current.results||[]).map(row=>row.id));
      for(const id of staged){
        if(identities.has(id))continue;
        await env.MIGRATION_DB.prepare(
          "INSERT INTO migration_shadow_tombstones(source_table,source_id,first_seen_missing_at,last_verified_at,source_snapshot_id) "+
          "VALUES(?,?,datetime('now'),datetime('now'),?) "+
          "ON CONFLICT(source_table,source_id) DO UPDATE SET last_verified_at=excluded.last_verified_at,"+
          "source_snapshot_id=excluded.source_snapshot_id"
        ).bind(resource,id,snapshot).run();
      }
      // One set-based statement instead of thousands of per-row D1 calls.
      await env.MIGRATION_DB.prepare(
        "DELETE FROM migration_shadow_tombstones WHERE source_table=? AND source_id IN ("+
        "SELECT ("+spec.id+") FROM "+spec.table+" WHERE source_snapshot_id=?)"
      ).bind(resource,snapshot).run();
      const count=await env.MIGRATION_DB.prepare(
        "SELECT COUNT(*) AS n FROM "+spec.table+
        " WHERE ("+spec.id+") NOT IN (SELECT source_id FROM migration_shadow_tombstones WHERE source_table=?)"
      ).bind(resource).first();
      const status=Number(count?.n)===identities.size?"metadata_synced":"parity_pending";
      // Subscription and role mirrors must be current before prioritizing credentials.
      // Never erase a source account or send recovery messages from this worker.
      if(resource==="subscriptions"&&status==="metadata_synced"){
        const db=env.MIGRATION_DB;
        const ready=await db.prepare(
          "SELECT count(*) AS n FROM migration_module_audit WHERE module IN ('auto_shadow_auth_users','auto_shadow_roles') "+
          "AND status='metadata_synced' AND last_checked_at>=datetime('now','-20 minutes')"
        ).first();
        if(Number(ready?.n)===2){
          await db.prepare(
            "INSERT INTO migration_account_recovery_queue(user_id,reason,status,created_at,updated_at) "+
            "SELECT a.user_id,'missing_imported_credential','awaiting_verified_delivery',datetime('now'),datetime('now') "+
            "FROM migration_auth_accounts_stage a WHERE a.email_confirmed=1 AND a.disabled=0 "+
            "AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table IN ('auth_users','profiles') AND t.source_id=a.user_id) "+
            "AND NOT EXISTS(SELECT 1 FROM migration_auth_rsa_stage r WHERE r.user_id=a.user_id AND r.verification_status='verified') "+
            "AND NOT EXISTS(SELECT 1 FROM migration_auth_secret_envelopes e WHERE e.user_id=a.user_id) "+
            "AND (EXISTS(SELECT 1 FROM migration_subscriptions_stage s WHERE s.user_id=a.user_id "+
            "AND ((s.status='active' AND s.plan<>'trial' AND (s.expires_at IS NULL OR julianday(s.expires_at)>julianday('now'))) "+
            "OR (s.status='trial' AND julianday(s.expires_at)>julianday('now'))) "+
            "AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='subscriptions' AND t.source_id=s.subscription_id)) "+
            "OR EXISTS(SELECT 1 FROM migration_roles_stage r WHERE r.user_id=a.user_id AND r.role IN ('admin','reseller','sub_reseller') "+
            "AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='roles' AND t.source_id=r.user_id||':'||r.role))) "+
            "AND (SELECT enabled FROM migration_cutover_control WHERE id=1)=0 "+
            "ON CONFLICT(user_id) DO UPDATE SET status='awaiting_verified_delivery',updated_at=datetime('now') "+
            "WHERE migration_account_recovery_queue.status='no_longer_needed'"
          ).run();
        }
      }
      await env.MIGRATION_DB.prepare(
        "INSERT INTO migration_module_audit(module,status,source_count,edge_count,last_checked_at,blocker) "+
        "VALUES(?,?,?,?,datetime('now'),?) "+
        "ON CONFLICT(module) DO UPDATE SET status=excluded.status,"+
        "source_count=excluded.source_count,edge_count=excluded.edge_count,"+
        "last_checked_at=excluded.last_checked_at,blocker=excluded.blocker"
      ).bind("auto_shadow_"+resource,status,identities.size,Number(count?.n),
        "Metadata only; production systems and encrypted secrets NOT migrated").run();
      break;
    }catch(err){
      if(attempt<2&&["source_snapshot_changed","source_changed_mid_scan","source_incomplete_snapshot","source_page_short"].includes(String(err?.message)))continue;
      const reason=String(err?.message||"metadata_sync_error").slice(0,100);
      console.warn("migration_shadow_metadata_failed",resource,reason);
      await env.MIGRATION_DB.prepare(
        "INSERT INTO migration_module_audit(module,status,source_count,edge_count,last_checked_at,blocker) "+
        "VALUES(?,'sync_failed',0,0,datetime('now'),?) "+
        "ON CONFLICT(module) DO UPDATE SET status=excluded.status,last_checked_at=excluded.last_checked_at,blocker=excluded.blocker"
      ).bind("auto_shadow_"+resource,reason).run().catch(()=>{});
      break;
    }
    }
  }
}

async function stageCounts(db){
 const q=await db.prepare(
  "SELECT "+
  "(SELECT COUNT(*) FROM migration_users_stage WHERE (user_id) NOT IN (SELECT source_id FROM migration_shadow_tombstones WHERE source_table='profiles')) AS profiles,"+
  "(SELECT COUNT(*) FROM migration_auth_accounts_stage WHERE (user_id) NOT IN (SELECT source_id FROM migration_shadow_tombstones WHERE source_table='auth_users')) AS auth_users,"+
  "(SELECT COUNT(*) FROM migration_roles_stage WHERE (user_id||':'||role) NOT IN (SELECT source_id FROM migration_shadow_tombstones WHERE source_table='roles')) AS roles,"+
  "(SELECT COUNT(*) FROM migration_servers_stage WHERE server_id NOT IN "+
  "(SELECT source_id FROM migration_shadow_tombstones WHERE source_table='servers')) AS servers,"+
  "(SELECT COUNT(*) FROM migration_subscriptions_stage WHERE (subscription_id) NOT IN (SELECT source_id FROM migration_shadow_tombstones WHERE source_table='subscriptions')) AS subscriptions,"+
  "(SELECT COUNT(*) FROM migration_payments_stage WHERE (payment_id) NOT IN (SELECT source_id FROM migration_shadow_tombstones WHERE source_table='payments')) AS payments,"+
  "(SELECT COUNT(*) FROM migration_alert_channels_stage WHERE (channel_id) NOT IN (SELECT source_id FROM migration_shadow_tombstones WHERE source_table='alert_channels')) AS alert_channels,"+
  "(SELECT COUNT(*) FROM migration_telegram_outbox_stage WHERE (outbox_id) NOT IN (SELECT source_id FROM migration_shadow_tombstones WHERE source_table='telegram_outbox')) AS telegram_outbox,"+
  "(SELECT COUNT(*) FROM migration_servers_stage WHERE credentials_present=1 AND server_id NOT IN "+
  "(SELECT source_id FROM migration_shadow_tombstones WHERE source_table='servers')) AS credentialed_servers,"+
  "(SELECT COUNT(*) FROM migration_auth_accounts_stage a WHERE a.user_id NOT IN (SELECT source_id FROM migration_shadow_tombstones WHERE source_table='auth_users') AND (EXISTS(SELECT 1 FROM migration_auth_rsa_stage r WHERE r.user_id=a.user_id AND r.verification_status='verified') OR EXISTS(SELECT 1 FROM migration_auth_secret_envelopes e WHERE e.user_id=a.user_id))) AS auth_secrets,"+
  "(SELECT COUNT(*) FROM migration_rsa_export_stage r JOIN migration_servers_stage s ON s.server_id=r.server_id WHERE r.verification_status='verified' AND s.credentials_present=1 AND s.server_id NOT IN (SELECT source_id FROM migration_shadow_tombstones WHERE source_table='servers')) AS encrypted_server_credentials"
 ).first();
 if(!q)throw Error("staging_unavailable");
 return q;
}
/**
 * Periodic, internal-only safety report. Never claims full cutover readiness.
 * Real source-count reconciliation requires separately configured private auth.
 */
async function internalGateScan(env){
 if(!env.MIGRATION_DB)return;
 const stage=await stageCounts(env.MIGRATION_DB);
 const flags=await env.MIGRATION_DB.prepare(
  "SELECT "+
  "(SELECT enabled FROM migration_cutover_control WHERE id=1) AS cutover_enabled,"+
  "(SELECT enabled FROM migration_alert_dispatch_control WHERE id=1) AS historical_alerts_enabled,"+
  "(SELECT COUNT(*) FROM migration_shadow_tombstones WHERE source_table='servers') AS old_server_ids"
 ).first();
 if(flags?.cutover_enabled!==0||flags?.historical_alerts_enabled!==0)
  throw Error("safety_gate_unexpected_enabled");
 const latest=await env.MIGRATION_DB.prepare(
   "SELECT received_at_ms FROM migration_readonly_source_counts ORDER BY received_at_ms DESC LIMIT 1"
 ).first();
 const sourceFresh=Number(latest?.received_at_ms||0)>Date.now()-30*60_000;
 const report={
  source_counts_fresh:sourceFresh,auth_accounts:stage.auth_users,
  auth_encrypted_hashes:stage.auth_secrets,encrypted_server_credentials:stage.encrypted_server_credentials,
  profiles:stage.profiles,roles:stage.roles,servers:stage.servers,
  subscriptions:stage.subscriptions,payments:stage.payments,
  telegram_channels:stage.alert_channels,telegram_outbox:stage.telegram_outbox,
  server_tombstones:flags.old_server_ids,
  production_cutover_enabled:false,can_release:false
 };
 await env.MIGRATION_DB.prepare(
  "INSERT INTO migration_internal_gate_snapshots(checked_at_ms,metrics_json,ready,mode) "+
  "VALUES(?,?,0,'READ_ONLY')"
 ).bind(Date.now(),JSON.stringify(report)).run();
 await env.MIGRATION_DB.prepare(
  "DELETE FROM migration_internal_gate_snapshots WHERE checked_at_ms<?"
 ).bind(Date.now()-30*86400_000).run();
}
// One bounded, signed shadow export. Never sends or stores plaintext.
const RSA_EXPORT_PATH="/api/public/migration/incremental-export";
const RSA_EXPORT_UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const RSA_EXPORT_TS=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:\+00:00|Z)$/;
const RSA_EXPORT_B64=/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
function checkRsaField(x){
 if(x===null)return null;
 if(!x||Object.keys(x).sort().join(",")!=="ciphertext_b64,iv_b64"||typeof x.iv_b64!=="string"||typeof x.ciphertext_b64!=="string"||x.iv_b64.length!==16||!RSA_EXPORT_B64.test(x.iv_b64)||x.ciphertext_b64.length<24||x.ciphertext_b64.length>16384||!RSA_EXPORT_B64.test(x.ciphertext_b64))throw Error("sealed_field_invalid");
 return {iv_b64:x.iv_b64,ciphertext_b64:x.ciphertext_b64};
}
async function pullRsaCredentialExport(env){
 const db=env.MIGRATION_DB;
 if(!db)return;
 const control=await db.prepare("SELECT (SELECT enabled FROM migration_rsa_export_control WHERE id=1) enabled,(SELECT enabled FROM migration_cutover_control WHERE id=1) cutover").first();
 if(control?.enabled!==1||control?.cutover!==0)return;
 const previous=await db.prepare("SELECT status,checked_at FROM migration_rsa_export_runs ORDER BY checked_at DESC LIMIT 1").first();
 if(previous?.status==="complete"&&Date.now()-Date.parse(previous.checked_at)<900000||previous?.status==="running"&&Date.now()-Date.parse(previous.checked_at)<180000||previous?.status==="failed"&&Date.now()-Date.parse(previous.checked_at)<120000)return;
 const id=crypto.randomUUID(),at=new Date().toISOString();
 await db.prepare("INSERT INTO migration_rsa_export_runs(id,checked_at,status) VALUES(?,?,'running')").bind(id,at).run();
 let n=0,pages=0;
 try{
  const recipient=await db.prepare("SELECT key_id FROM migration_rsa_recipient_readiness ORDER BY key_id LIMIT 1").first();
  if(!recipient?.key_id)throw Error("recipient_not_registered");
  const jwk=JSON.parse(env.MIGRATION_SNAPSHOT_SIGNING_JWK||"{}");
  if(jwk.kty!=="EC"||jwk.crv!=="P-256"||jwk.x!=="DLVOgguEOh3SHzTZJhJye_J8bj1ajUJIlGSlZjC8n_4"||jwk.y!=="GOVjeYwpDcwXAi9dA8pfZ-mpSsrT78YhDoSL4TyVoo0")throw Error("signer_invalid");
  const signer=await crypto.subtle.importKey("jwk",jwk,{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);
  let cursor="",seen=new Map(),complete=false;
  for(let page=0;page<12;page++){
   const time=String(Date.now()),message=["streammonitor-incremental-export-v1",time,"GET",RSA_EXPORT_PATH,"credentials","servers",cursor].join("\n");
   const signature=[...new Uint8Array(await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},signer,new TextEncoder().encode(message)))].map(b=>b.toString(16).padStart(2,"0")).join("");
   const url=new URL("https://streammonitor.site"+RSA_EXPORT_PATH);url.searchParams.set("kind","credentials");url.searchParams.set("resource","servers");if(cursor)url.searchParams.set("cursor",cursor);
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
   let response,body;
   try{
    response=await fetch(url,{method:"GET",redirect:"manual",cache:"no-store",headers:{accept:"application/json","x-sm-migration-time":time,"x-sm-migration-signature":signature},signal:controller.signal});
    if(!response.ok)throw Error("source_http_"+response.status);
    if(!String(response.headers.get("content-type")).includes("application/json"))throw Error("source_content_type");
    const text=await response.text();if(text.length>2000000)throw Error("source_size");
    body=JSON.parse(text);
   }finally{clearTimeout(timer)}
   if(body?.ok!==true||body.schema_version!==1||body.mode!=="SHADOW_ONLY"||body.kind!=="credentials"||body.resource!=="servers"||!Array.isArray(body.records)||body.records.length>50||typeof body.has_more!=="boolean"||typeof body.next_cursor!=="string"||body.next_cursor.length>200||!/^[A-Za-z0-9_-]*$/.test(body.next_cursor)||!Number.isSafeInteger(body.source_time_ms)||Math.abs(Date.now()-body.source_time_ms)>120000)throw Error("source_schema_invalid");
   const statements=[];
   for(const row of body.records){
    if(!row||Object.keys(row).sort().join(",")!=="algorithm,password,server_id,source_updated_at,username,wrapped_key_b64")throw Error("sealed_envelope_shape");
    if(row.algorithm!=="RSA-OAEP-256+A256GCM")throw Error("sealed_envelope_algorithm");
    if(typeof row.server_id!=="string"||!RSA_EXPORT_UUID.test(row.server_id))throw Error("sealed_envelope_identity");
    if(typeof row.source_updated_at!=="string"||!RSA_EXPORT_TS.test(row.source_updated_at)||!Number.isFinite(Date.parse(row.source_updated_at)))throw Error("sealed_envelope_timestamp");
    if(typeof row.wrapped_key_b64!=="string"||row.wrapped_key_b64.length!==344||!RSA_EXPORT_B64.test(row.wrapped_key_b64)||atob(row.wrapped_key_b64).length!==256)throw Error("sealed_envelope_wrapped_key");
    const username=checkRsaField(row.username),password=checkRsaField(row.password);if(username===null&&password===null)throw Error("empty_envelope");
    const prior=seen.get(row.server_id);
    // The signed source uses a mutable updated_at cursor. A server can reappear while being checked. Preserve only the newest verified-format envelope, never count it twice.
    if(prior!==undefined&&row.source_updated_at<=prior)continue;
    seen.set(row.server_id,row.source_updated_at);
    const envelope={server_id:row.server_id,algorithm:row.algorithm,wrapped_key_b64:row.wrapped_key_b64,username,password};
    statements.push(db.prepare("INSERT INTO migration_rsa_export_stage(server_id,source_updated_at,recipient_key_id,sealed_json,imported_at) VALUES(?,?,?,?,?) ON CONFLICT(server_id) DO UPDATE SET source_updated_at=excluded.source_updated_at,recipient_key_id=excluded.recipient_key_id,sealed_json=excluded.sealed_json,imported_at=excluded.imported_at,verification_status='pending',verified_at=NULL WHERE excluded.source_updated_at>migration_rsa_export_stage.source_updated_at OR excluded.recipient_key_id<>migration_rsa_export_stage.recipient_key_id").bind(row.server_id,row.source_updated_at,recipient.key_id,JSON.stringify(envelope),at));
   }
   for(let j=0;j<statements.length;j+=20)await db.batch(statements.slice(j,j+20));
   n=seen.size;pages++;
   if(!body.has_more){complete=true;break;}
   if(!body.next_cursor||body.next_cursor===cursor)throw Error("cursor_stalled");
   cursor=body.next_cursor;
  }
  if(!complete)throw Error("page_limit");
  await db.prepare("UPDATE migration_rsa_export_runs SET status='complete',imported_count=?,pages=? WHERE id=?").bind(n,pages,id).run();
 }catch(e){
  const m=String(e?.message||"");
  const safe=/^(source_http_\d{3}|source_content_type|source_size|source_schema_invalid|sealed_field_invalid|sealed_envelope_invalid|sealed_envelope_shape|sealed_envelope_algorithm|sealed_envelope_identity|sealed_envelope_timestamp|sealed_envelope_wrapped_key|empty_envelope|cursor_stalled|page_limit|recipient_not_registered|signer_invalid)$/.test(m)?m:"export_transport_or_runtime_error";
  await db.prepare("UPDATE migration_rsa_export_runs SET status='failed',imported_count=?,pages=?,error_code=? WHERE id=?").bind(n,pages,safe,id).run();
 }
}

// Atomic permission-aware public directory snapshot. No private fields are stored.
async function refreshPublicDnsDirectory(env,fetchImpl=fetch){
 const db=env.MIGRATION_DB;
 if(!db||!env.MIGRATION_SNAPSHOT_SIGNING_JWK)throw Error("directory_not_configured");
 const flags=await db.prepare("SELECT enabled FROM migration_cutover_control WHERE id=1").first();
 if(flags?.enabled!==0)throw Error("directory_gate_closed");
 const keyData=JSON.parse(env.MIGRATION_SNAPSHOT_SIGNING_JWK);
 if(keyData.kty!=="EC"||keyData.crv!=="P-256"||keyData.x!=="DLVOgguEOh3SHzTZJhJye_J8bj1ajUJIlGSlZjC8n_4"||keyData.y!=="GOVjeYwpDcwXAi9dA8pfZ-mpSsrT78YhDoSL4TyVoo0")throw Error("directory_signer_mismatch");
 const key=await crypto.subtle.importKey("jwk",keyData,{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);
 const resource="public_dns_directory",path="/api/public/migration/shadow-metadata",ts=String(Date.now());
 const sig=await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},key,new TextEncoder().encode(["streammonitor-shadow-metadata-v1",ts,"GET",path,resource,"0"].join("\n")));
 const response=await fetchImpl("https://streammonitor.site"+path+"?resource="+resource+"&page=0",{method:"GET",redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(12000),headers:{accept:"application/json","x-sm-migration-time":ts,"x-sm-migration-signature":[...new Uint8Array(sig)].map(x=>x.toString(16).padStart(2,"0")).join("")}});
 if(response.status>=300&&response.status<400)throw Error("directory_source_redirect_refused");
 if(!response.ok)throw Error("directory_source_http_"+response.status);
 const text=await response.text();if(text.length>200000)throw Error("directory_oversize");
 const d=JSON.parse(text);
 if(d.ok!==true||d.mode!=="SHADOW_ONLY"||d.resource!==resource||d.page!==0||d.has_more!==false||!Number.isSafeInteger(d.source_time_ms)||Math.abs(Date.now()-d.source_time_ms)>30000||!Array.isArray(d.records)||d.records.length>1000||d.total_count!==d.records.length||d.records.some(r=>!r||Object.keys(r).sort().join(",")!=="current_status,last_checked_at,name"||typeof r.name!=="string"||!r.name||r.name.length>500||!["up","down","degraded","unknown"].includes(r.current_status)||(r.last_checked_at!==null&&typeof r.last_checked_at!=="string")))throw Error("directory_snapshot_invalid");
 await db.prepare("INSERT INTO migration_public_dns_directory(id,source_time_ms,rows_json) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET source_time_ms=excluded.source_time_ms,rows_json=excluded.rows_json WHERE excluded.source_time_ms>=migration_public_dns_directory.source_time_ms").bind(d.source_time_ms,JSON.stringify(d.records)).run();
}

export default {
 async scheduled(_event,env,ctx){
  if(_event.cron==="* * * * *"&&env.MIGRATION_ACHIEVEMENTS_ENABLED==="true")ctx.waitUntil(refreshAchievements(env).catch(()=>console.warn("achievement_sync_failed")));
  if(_event.cron==="* * * * *"&&env.MIGRATION_RANKING_ENABLED==="true")ctx.waitUntil(refreshRanking(env).catch(()=>console.warn("ranking_sync_failed")));
  if(_event.cron==="* * * * *"&&env.MIGRATION_PUBLIC_SERVER_STATUS_ENABLED==="true")ctx.waitUntil(refreshPublicServerStatus(env).catch(()=>console.warn("public_server_status_sync_failed")));
  if(_event.cron==="* * * * *"&&env.MIGRATION_PUBLIC_RESELLER_PAGES_ENABLED==="true")ctx.waitUntil(refreshPublicResellerPages(env).catch(()=>console.warn("public_reseller_pages_sync_failed")));
  if(_event.cron==="* * * * *"){ctx.waitUntil(pullRsaCredentialExport(env));ctx.waitUntil(refreshPublicDnsDirectory(env).then(async()=>{await env.MIGRATION_DB.prepare("INSERT INTO migration_module_audit(module,status,source_count,edge_count,blocker,last_checked_at) SELECT 'auto_shadow_public_dns_directory','metadata_synced',json_array_length(rows_json),json_array_length(rows_json),'Published-only staging snapshot',datetime('now') FROM migration_public_dns_directory WHERE id=1 ON CONFLICT(module) DO UPDATE SET status=excluded.status,source_count=excluded.source_count,edge_count=excluded.edge_count,blocker=excluded.blocker,last_checked_at=excluded.last_checked_at").run()}).catch(async err=>{const reason=String(err?.message||"unknown").slice(0,100);await env.MIGRATION_DB.prepare("INSERT INTO migration_module_audit(module,status,source_count,edge_count,blocker,last_checked_at) VALUES('auto_shadow_public_dns_directory','sync_failed',0,0,?,datetime('now')) ON CONFLICT(module) DO UPDATE SET status=excluded.status,blocker=excluded.blocker,last_checked_at=excluded.last_checked_at").bind(reason).run().catch(()=>{})}));return;}
  ctx.waitUntil(internalGateScan(env).catch(()=>{}));
  // Run profile import before dependent role import. Retry a changing source snapshot,
  // but never accept duplicates or bypass a validation failure.
  ctx.waitUntil((async()=>{
    let profilesReady=false;
    if(env.MIGRATION_SHADOW_PROFILES_ENABLED==="true"){
      for(let attempt=0;attempt<3;attempt++){
        try{await refreshSignedProfiles(env);profilesReady=true;break;}
        catch(error){
          const message=String(error?.message||"shadow_profile_error").slice(0,100);
          if(attempt<2&&["shadow_snapshot_changed","shadow_pagination_inconsistent"].includes(message))continue;
          await env.MIGRATION_DB?.prepare(
            "INSERT INTO migration_module_audit(module,status,source_count,edge_count,blocker,last_checked_at) "+
            "VALUES('auto_shadow_profiles','sync_failed',0,0,?,datetime('now')) "+
            "ON CONFLICT(module) DO UPDATE SET status=excluded.status,blocker=excluded.blocker,last_checked_at=datetime('now')"
          ).bind(message).run().catch(()=>{});
          break;
        }
      }
    }
    if(env.MIGRATION_SHADOW_METADATA_ENABLED==="true")await refreshSignedMetadata(env,profilesReady);
  })().catch(err=>console.warn("migration_metadata_unavailable",String(err?.message||"unknown").slice(0,100))));
  ctx.waitUntil((async()=>{
    try {
      await refreshSignedSourceCounts(env);
      await env.MIGRATION_DB?.prepare(
        "INSERT INTO migration_module_audit(module,status,source_count,edge_count,blocker) "+
        "VALUES('signed_counts_connector','snapshot_recorded',0,0,'Source counts received; Auth and finance remain blocked') "+
        "ON CONFLICT(module) DO UPDATE SET status=excluded.status,blocker=excluded.blocker,last_checked_at=datetime('now')"
      ).run();
    } catch(e) {
      const reason=String(e?.message||e?.name||"unknown").slice(0,110);
      console.warn("migration_signed_snapshot_failed",reason);
      await env.MIGRATION_DB?.prepare(
        "INSERT INTO migration_module_audit(module,status,source_count,edge_count,blocker) "+
        "VALUES('signed_counts_connector','snapshot_failed',0,0,?) "+
        "ON CONFLICT(module) DO UPDATE SET status=excluded.status,blocker=excluded.blocker,last_checked_at=datetime('now')"
      ).bind(reason).run().catch(()=>{});
    }
  })());
 },
 async fetch(request,env){
  const url=new URL(request.url);
  if(url.pathname==="/health"&&request.method==="GET")return json({ok:true,mode:"READ_ONLY"});
  if(url.pathname!=="/source/snapshot"||request.method!=="POST")return json({error:"not_found"},404);
  if(!env.MIGRATION_RECONCILE_TOKEN||!env.MIGRATION_DB)return json({error:"service_not_configured"},503);
  if(!await authorized(request,env))return json({error:"unauthorized"},401);
  if((request.headers.get("content-type")||"").split(";")[0].trim()!=="application/json")
   return json({error:"invalid_media_type"},415);
  const length=Number(request.headers.get("content-length")||"0");
  if(length>3500)return json({error:"payload_too_large"},413);
  const raw=await request.text();
  if(raw.length>3500)return json({error:"payload_too_large"},413);
  let body;
  try{body=JSON.parse(raw)}catch{return json({error:"invalid_json"},400)}
  if(!valid(body))return json({error:"invalid_counts"},400);
  try{
   const stage=await stageCounts(env.MIGRATION_DB);
   const drift={};
   for(const key of KEYS){
    if(key in stage)drift[key]=body.counts[key]-stage[key];
   }
   drift.auth_password_envelopes_missing=body.counts.auth_users-stage.auth_secrets;
   drift.encrypted_server_credentials_missing=body.counts.credentialed_servers-stage.encrypted_server_credentials;
   const critical=Object.values(drift).some(v=>v!==0);
   // Single-key timestamp makes retries idempotent.
   const insert=await env.MIGRATION_DB.prepare(
    "INSERT OR IGNORE INTO migration_readonly_source_counts("+
    "source_time_ms,received_at_ms,source_counts_json,stage_counts_json,drift_json,has_critical_drift,mode) "+
    "VALUES(?,?,?,?,?,?,'READ_ONLY')"
   ).bind(body.source_time_ms,Date.now(),JSON.stringify(body.counts),JSON.stringify(stage),JSON.stringify(drift),critical?1:0).run();
   // Only purge records produced by this read-only monitor.
   await env.MIGRATION_DB.prepare(
    "DELETE FROM migration_readonly_source_counts WHERE received_at_ms<?"
   ).bind(Date.now()-30*86400_000).run();
   return json({ok:true,accepted:!!insert.meta?.changes,has_critical_drift:critical,mode:"READ_ONLY"});
  }catch{
   return json({error:"read_only_reconciliation_unavailable"},503);
  }
 }
};