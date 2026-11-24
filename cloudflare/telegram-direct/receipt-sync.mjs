// Private reconciliation of terminal legacy receipts. Never sends notifications.
async function run(env){
 const source=env.MIGRATION_DB,db=env.TELEGRAM_DB,now=new Date().toISOString();
 const report=async(status,detail)=>db.prepare("INSERT INTO service_meta(key,value) VALUES('native_receipt_sync',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify({at:now,status,...detail})).run();
 try{
 const a=await source.prepare("SELECT module,status,source_count,edge_count,last_checked_at FROM migration_module_audit WHERE module IN ('auto_shadow_telegram_outbox','auto_shadow_alert_channels','auto_shadow_auth_users')").all();
 if(a.results.length!==3||a.results.some(x=>x.status!=="metadata_synced"||x.source_count!==x.edge_count||Date.now()-Date.parse(x.last_checked_at.replace(" ","T")+"Z")>30*60000))return report("source_stale",{});
 const guard=await source.prepare("SELECT enabled FROM migration_cutover_control WHERE id=1").first();
 if(guard?.enabled!==0)return report("cutover_locked",{});
 const out=await source.prepare("SELECT outbox_id,idempotency_key,status,created_at,delivered_at FROM migration_telegram_outbox_stage o WHERE status IN ('sent','dead') AND idempotency_key IS NOT NULL AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='telegram_outbox' AND t.source_id=o.outbox_id) ORDER BY outbox_id").all();
 const active=await source.prepare("SELECT c.channel_id,c.owner_id FROM migration_alert_channels_stage c JOIN migration_auth_accounts_stage a ON a.user_id=c.owner_id WHERE c.kind='telegram' AND c.enabled=1 AND a.disabled=0 AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE (t.source_table='alert_channels' AND t.source_id=c.channel_id) OR (t.source_table='auth_users' AND t.source_id=c.owner_id))").all();
 const existing=await db.prepare("SELECT source_id,idempotency_key,terminal_status FROM direct_telegram_legacy_receipts").all();
 const before=new Map(existing.results.map(x=>[x.idempotency_key,x]));
 const ids=new Map(existing.results.map(x=>[x.source_id,x]));
 const pending=[];
 let conflicts=0;
 for(const x of out.results){
 if(typeof x.idempotency_key!=="string"||!x.idempotency_key||x.idempotency_key.length>512||!x.outbox_id||!x.created_at){conflicts++;continue;}
 const p=before.get(x.idempotency_key),id=ids.get(x.outbox_id);
 if((p&&(p.source_id!==x.outbox_id||p.terminal_status!==x.status))||(id&&id.idempotency_key!==x.idempotency_key)){conflicts++;continue;}
 if(!p)pending.push(db.prepare("INSERT OR IGNORE INTO direct_telegram_legacy_receipts(source_id,idempotency_key,terminal_status,source_created_at,delivered_at,imported_at) VALUES(?,?,?,?,?,?)").bind(x.outbox_id,x.idempotency_key,x.status,x.created_at,x.delivered_at,now));
 }
 if(conflicts)return report("conflict",{conflicts});
 let inserted=0;
 for(let i=0;i<pending.length;i+=40){const batch=await db.batch(pending.slice(i,i+40));inserted+=batch.reduce((n,x)=>n+(x.meta?.changes||0),0);}
 const valid=new Map(active.results.map(c=>[c.channel_id,c.owner_id]));
 const registry=await db.prepare("SELECT channel_id,owner_id FROM direct_telegram_channel_stage WHERE source_enabled=1").all();
 let quarantined=0;
 for(const c of registry.results){if(valid.get(c.channel_id)!==c.owner_id){const x=await db.prepare("UPDATE direct_telegram_channel_stage SET source_enabled=0 WHERE channel_id=? AND owner_id=? AND source_enabled=1").bind(c.channel_id,c.owner_id).run();quarantined+=x.meta?.changes||0;}}
 const after=await db.prepare("SELECT source_id,idempotency_key,terminal_status FROM direct_telegram_legacy_receipts").all();
 const stored=new Map(after.results.map(x=>[x.idempotency_key,x]));
 const missing=out.results.filter(x=>{const y=stored.get(x.idempotency_key);return !y||y.source_id!==x.outbox_id||y.terminal_status!==x.status}).length;
 const gate=await db.prepare("SELECT value FROM service_meta WHERE key='production_direct_enabled'").first();
 return report(missing?"parity_failed":"receipts_synced",{sourceTerminal:out.results.length,storedTerminal:after.results.length,missing,inserted,quarantined,activeSourceChannels:active.results.length,registryTargetRefresh:false,productionDirectEnabled:gate?.value==="true"});
 }catch{return report("sync_failed",{});}
}
export default {async fetch(){return new Response("Not found",{status:404})},async scheduled(_e,env,ctx){ctx.waitUntil(run(env))}};