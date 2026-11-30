import {Miniflare} from "miniflare";
import assert from "node:assert/strict";
import {createHash,randomBytes,randomUUID} from "node:crypto";
const origin="https://staging.streammonitor.site",issuer=origin+"/oauth-pilot",resource=origin+"/mcp-pilot",owner="11111111-2222-4333-8444-555555555555",other="22222222-3333-4444-8555-666666666666";
const redirect="https://client.example/callback";
const mf=new Miniflare({modules:true,scriptPath:process.argv[2],compatibilityDate:"2026-07-30",compatibilityFlags:["nodejs_compat"],kvNamespaces:["OAUTH_KV"],d1Databases:["MIGRATION_DB"],bindings:{MIGRATION_OAUTH_PILOT:"true",MIGRATION_OAUTH_TEST_OWNERS:owner,MIGRATION_MCP_DNS_WRITE_PILOT:"true",MIGRATION_MCP_DNS_WRITE_TEST_OWNERS:owner},serviceBindings:{CORE:async req=>{const id=req.headers.get("cookie")?.includes("test-session=owner")?owner:null;return id?Response.json({user:{id,email:"owner@example.com"},roles:["admin"]}):new Response(null,{status:401});}}});
try{
 const db=await mf.getD1Database("MIGRATION_DB");
 const sql=[
 "CREATE TABLE migration_cutover_control(id INTEGER PRIMARY KEY,enabled INTEGER)",
 "INSERT INTO migration_cutover_control VALUES(1,0)",
 "CREATE TABLE migration_module_audit(module TEXT PRIMARY KEY,status TEXT,source_count INTEGER,edge_count INTEGER,last_checked_at TEXT)",
 "CREATE TABLE migration_readonly_source_counts(received_at_ms INTEGER,drift_json TEXT)",
 "CREATE TABLE migration_users_stage(user_id TEXT PRIMARY KEY)",
 "CREATE TABLE migration_auth_accounts_stage(user_id TEXT PRIMARY KEY,email TEXT,disabled INTEGER,email_confirmed INTEGER)",
 "CREATE TABLE migration_roles_stage(user_id TEXT,role TEXT)",
 "CREATE TABLE migration_reseller_wallet_stage(wallet_id TEXT,reseller_id TEXT,credits INTEGER)",
 "CREATE TABLE migration_subscriptions_stage(subscription_id TEXT,user_id TEXT,plan TEXT,status TEXT,started_at TEXT,expires_at TEXT)",
 "CREATE TABLE migration_shadow_tombstones(source_table TEXT,source_id TEXT)",
 "CREATE TABLE migration_servers_stage(server_id TEXT,owner_id TEXT,name TEXT,category TEXT,current_status TEXT,dns_status TEXT,health_score INTEGER,monitoring_paused INTEGER,updated_at TEXT)",
 "CREATE TABLE migration_mcp_incidents_stage(id TEXT PRIMARY KEY,server_id TEXT,started_at TEXT,ended_at TEXT,incident_type TEXT)",
 "CREATE TABLE migration_oauth_consent_pilot(handle_hash TEXT PRIMARY KEY,owner_id TEXT,expires_at_ms INTEGER,scope_json TEXT NOT NULL)",
 "CREATE TABLE migration_mcp_dns_pilot(id TEXT PRIMARY KEY,owner_id TEXT NOT NULL,name TEXT NOT NULL,host TEXT NOT NULL,description TEXT,revision INTEGER NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,deleted_at TEXT)",
 "CREATE TABLE migration_mcp_dns_actions_pilot(owner_id TEXT NOT NULL,request_id TEXT NOT NULL,action TEXT NOT NULL,input_hash TEXT NOT NULL,attempt_id TEXT NOT NULL,result_json TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(owner_id,request_id))"
 ];
 await db.batch(sql.map(s=>db.prepare(s)));
 const now=new Date().toISOString();
 for(const name of ["profiles","auth_users","roles","subscriptions","reseller_wallet","servers","mcp_incidents"])await db.prepare("INSERT INTO migration_module_audit VALUES(?,?,?,?,?)").bind("auto_shadow_"+name,"metadata_synced",1,1,now).run();
 await db.prepare("INSERT INTO migration_readonly_source_counts VALUES(?,?)").bind(Date.now(),JSON.stringify({profiles:0,auth_users:0,roles:0,subscriptions:0})).run();
 await db.prepare("INSERT INTO migration_users_stage VALUES(?)").bind(owner).run();
 await db.prepare("INSERT INTO migration_auth_accounts_stage VALUES(?,?,0,1)").bind(owner,"owner@example.com").run();
 await db.prepare("INSERT INTO migration_roles_stage VALUES(?,'admin')").bind(owner).run();
 await db.prepare("INSERT INTO migration_servers_stage VALUES(?,?,?,?,?,?,?,?,?)").bind(owner,owner,"Owner Server","test","up","online",100,0,now).run();
 await db.prepare("INSERT INTO migration_servers_stage VALUES(?,?,?,?,?,?,?,?,?)").bind(other,other,"Other Server","test","up","online",100,0,now).run();
 await db.prepare("INSERT INTO migration_mcp_incidents_stage VALUES(?,?,?,NULL,\'server\')").bind(owner,owner,now).run();
 await db.prepare("INSERT INTO migration_mcp_incidents_stage VALUES(?,?,?,NULL,\'server\')").bind(other,other,now).run();
 const readJson=async(r,label)=>{assert.ok(r.headers.get("content-type")?.includes("application/json"),label+" did not return JSON (HTTP "+r.status+")");const raw=await r.text();assert.ok(raw.length,label+" returned an empty response");return JSON.parse(raw);};
 const call=(path,init)=>mf.dispatchFetch(origin+path,init);
 const availabilityAnon=await call("/oauth-pilot/account");assert.equal(availabilityAnon.status,401);
 const availability=await call("/oauth-pilot/account",{headers:{cookie:"test-session=owner"}});assert.equal(availability.status,200);const available=await readJson(availability,"account availability");assert.equal(available.endpoint,resource);assert.equal(available.syntheticWrites,true);
 const unauthorized=await call("/mcp-pilot",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});
 assert.equal(unauthorized.status,401);
 const meta=await call("/.well-known/oauth-protected-resource/mcp-pilot");
 assert.equal(meta.status,200);assert.equal((await readJson(meta,"resource metadata")).resource,resource);
 const discovery=await call("/.well-known/oauth-authorization-server/oauth-pilot");
 assert.equal(discovery.status,200);const d=await readJson(discovery,"authorization discovery");assert.equal(d.issuer,issuer);
 const register=await mf.dispatchFetch(d.registration_endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({client_name:"Synthetic integration client",redirect_uris:[redirect],token_endpoint_auth_method:"none",grant_types:["authorization_code"],response_types:["code"]})});
 assert.equal(register.status,201);const client=await readJson(register,"client registration");assert.ok(client.client_id);
 async function grant(scope){
 const verifier=randomBytes(32).toString("base64url"),challenge=createHash("sha256").update(verifier).digest("base64url");
 const params=new URLSearchParams({client_id:client.client_id,redirect_uri:redirect,response_type:"code",scope,resource,state:"test-state",code_challenge:challenge,code_challenge_method:"S256"});
 const consent=await mf.dispatchFetch(d.authorization_endpoint+"?"+params,{headers:{cookie:"test-session=owner"}});
 assert.equal(consent.status,200);const html=await consent.text();const handle=html.match(/name="handle" value="([^"]+)"/)?.[1];assert.ok(handle);
 const cookies=consent.headers.getSetCookie().map(v=>v.split(";")[0]).join("; ");
 const approval=await mf.dispatchFetch(d.authorization_endpoint,{method:"POST",redirect:"manual",headers:{cookie:"test-session=owner; "+cookies,origin,"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({handle,decision:"approve"})});
 assert.equal(approval.status,302);const target=new URL(approval.headers.get("location"));assert.equal(target.origin,new URL(redirect).origin);assert.equal(target.searchParams.get("state"),"test-state");const code=target.searchParams.get("code");assert.ok(code);
 const token=await mf.dispatchFetch(d.token_endpoint,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"authorization_code",client_id:client.client_id,redirect_uri:redirect,code,code_verifier:verifier,resource})});
 assert.equal(token.status,200);const t=await readJson(token,"token exchange");assert.ok(t.access_token);return t.access_token;
 }
 const readToken=await grant("mcp:read");
 const rpc=async(name,args,accessToken=readToken)=>{const r=await call("/mcp-pilot",{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json, text/event-stream",Authorization:"Bearer "+accessToken},body:JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",params:{name,arguments:args}})});return {status:r.status,body:r.ok?await readJson(r,"MCP "+name):null};};
 const list=await rpc("list_dns",{});assert.equal(list.status,200);assert.equal(list.body.result.structuredContent.count,1);assert.equal(list.body.result.structuredContent.servers[0].name,"Owner Server");
 console.log("OAuth discovery, registration, PKCE, consent and token exchange passed; MCP own-server list passed.");
 const alerts=await rpc("list_alerts",{hours:24,only_open:true});assert.equal(alerts.status,200);assert.equal(alerts.body.result.structuredContent.incidents.length,1);assert.equal(alerts.body.result.structuredContent.incidents[0].server_id,owner);
 const report=await rpc("generate_report",{days:7});assert.equal(report.status,200);assert.equal(report.body.result.structuredContent.total_incidents,1);assert.equal(report.body.result.structuredContent.total_dns,1);
 const cross=await rpc("get_dns_status",{id:other});assert.equal(cross.body.result.isError,true);
 const mutate=await rpc("delete_dns",{id:owner});assert.equal(mutate.body.result.isError,true);
 const writeToken=await grant("mcp:read mcp:write");
 const invoke=async(name,args)=>{const r=await rpc(name,args,writeToken);assert.equal(r.status,200);return r.body.result;};
 const input={name:"Synthetic DNS",host:"synthetic.test",request_id:randomUUID()};
 const create=await invoke("create_dns",input);assert.equal(create.isError,undefined);const id=create.structuredContent.id;assert.equal(create.structuredContent.monitoring_enabled,false);
 const replay=await invoke("create_dns",input);assert.equal(replay.structuredContent.id,id);
 assert.equal((await invoke("create_dns",{...input,name:"Different"})).isError,true);
 assert.equal((await invoke("create_dns",{name:"Live domain",host:"example.com",request_id:randomUUID()})).isError,true);
 const pilotList=await invoke("list_dns",{});assert.equal(pilotList.structuredContent.pilot_servers.length,1);
 assert.equal((await invoke("get_dns_status",{id})).structuredContent.server.id,id);
 assert.equal((await invoke("update_dns",{id:other,revision:1,name:"Unauthorized",request_id:randomUUID()})).isError,true);
 const update=await invoke("update_dns",{id,revision:1,name:"Updated DNS",request_id:randomUUID()});assert.equal(update.structuredContent.revision,2);
 assert.equal((await invoke("update_dns",{id,revision:1,name:"Stale",request_id:randomUUID()})).isError,true);
 assert.equal((await invoke("delete_dns",{id,revision:2,confirm:false,request_id:randomUUID()})).isError,true);
 const deletion={id,revision:2,confirm:true,request_id:randomUUID()};assert.equal((await invoke("delete_dns",deletion)).structuredContent.deleted,true);
 assert.equal((await invoke("delete_dns",deletion)).structuredContent.deleted,true);
 assert.equal((await invoke("list_dns",{})).structuredContent.pilot_servers.length,0);
 assert.equal((await rpc("create_dns",{...input,request_id:randomUUID()})).body.result.isError,true);
 const realRows=await db.prepare("SELECT COUNT(*) AS n FROM migration_servers_stage").first();assert.equal(realRows.n,2);
 console.log("Synthetic DNS create, read, edit, delete, idempotency, revision checks, scope checks and live registry isolation passed.");
 await db.prepare("UPDATE migration_auth_accounts_stage SET disabled=1 WHERE user_id=?").bind(owner).run();
 const denied=await rpc("list_dns",{});assert.ok([401,403].includes(denied.status));
 console.log("OAuth discovery, DCR, PKCE, native consent, code exchange, authenticated MCP, tenant isolation and disabled-account rejection passed.");
}finally{await mf.dispose();}
