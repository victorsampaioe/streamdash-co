import {describe,it,expect,vi} from "vitest";
import worker from "./original-frontend-gateway.mjs";
const origin="https://staging.streammonitor.site";
const id="11111111-2222-4333-8444-555555555555";
const request=(suffix="",init={})=>new Request(origin+"/cf-api/v1/alert-channels"+suffix,init);
describe("native alert channels",()=>{
 it("rejects anonymous requests before any DB access",async()=>{
  const prepare=vi.fn();
  const r=await worker.fetch(request(),{CORE:{fetch:async()=>new Response(null,{status:401})},MIGRATION_DB:{prepare}});
  expect(r.status).toBe(401);expect(prepare).not.toHaveBeenCalled();
 });
 it("rejects caller-supplied tenant IDs and writes",async()=>{
  const env={CORE:{fetch:vi.fn()}};
  expect((await worker.fetch(request("?owner_id=other"),env)).status).toBe(400);
  expect((await worker.fetch(request("",{method:"POST"}),env)).status).toBe(405);
  expect(env.CORE.fetch).not.toHaveBeenCalled();
 });
 it("uses only session scope and strips secret fields",async()=>{
  const bind=vi.fn(()=>({all:async()=>({success:true,results:[{channel_id:"c",name:"Telegram",enabled:1,target_ciphertext:"not-public",owner_id:id}]})}));
  const prepare=vi.fn(sql=>sql.includes("migration_module_audit")?{first:async()=>({last_checked_at:"2026-11-25 06:15:00"})}:{bind});
  const r=await worker.fetch(request(),{CORE:{fetch:async()=>Response.json({user:{id}})},MIGRATION_DB:{prepare}});
  expect(r.status).toBe(200);expect(bind).toHaveBeenCalledWith(id);
  expect(prepare.mock.calls[1][0]).toContain("owner_id=?");
  expect(await r.json()).toEqual({ok:true,mode:"STAGING_READ_ONLY",synced_at:"2026-11-25 06:15:00",channels:[{channel_id:"c",name:"Telegram",enabled:1}]});
 });
 it("fails closed when synchronization is stale",async()=>{
  const r=await worker.fetch(request(),{CORE:{fetch:async()=>Response.json({user:{id}})},MIGRATION_DB:{prepare:()=>({first:async()=>null})}});
  expect(r.status).toBe(503);
 });
});

describe("native admin outbox",()=>{
 const req=new Request(origin+"/cf-api/v1/admin/telegram-outbox");
 it("rejects non-admin before D1 access",async()=>{
  const prepare=vi.fn();
  const r=await worker.fetch(req,{CORE:{fetch:async()=>Response.json({user:{id},roles:["customer"]})},MIGRATION_DB:{prepare}});
  expect(r.status).toBe(403);expect(prepare).not.toHaveBeenCalled();
 });
 it("projects only delivery metadata and omits sensitive fields",async()=>{
  const prepare=vi.fn(sql=>({sql,first:async()=>({last_checked_at:"2026-11-25 06:15:00"})}));
  const batch=vi.fn(async()=>[{success:true,results:[{status:"sent",total:1}]},{success:true,results:[{outbox_id:"o",status:"sent",source:"test",attempts:1,created_at:"2026-11-25",delivered_at:null,text_ciphertext:"private",target_ciphertext:"private"}]}]);
  const r=await worker.fetch(req,{CORE:{fetch:async()=>Response.json({user:{id},roles:["admin"]})},MIGRATION_DB:{prepare,batch}});
  expect(r.status).toBe(200);expect(await r.json()).toEqual({ok:true,mode:"STAGING_READ_ONLY",synced_at:"2026-11-25 06:15:00",counts:[{status:"sent",total:1}],recent:[{outbox_id:"o",status:"sent",source:"test",attempts:1,created_at:"2026-11-25",delivered_at:null}]});
 });
});

describe("native DNS history",()=>{
 const req=new Request(origin+"/cf-api/v1/dns-history");
 it("denies anonymous access before reading monitoring data",async()=>{
  const prepare=vi.fn();const r=await worker.fetch(req,{CORE:{fetch:async()=>new Response(null,{status:401})},DNS_DB:{prepare},MIGRATION_DB:{prepare}});
  expect(r.status).toBe(401);expect(prepare).not.toHaveBeenCalled();
 });
 it("uses current ownership, host and target-change boundary",async()=>{
  const db={prepare:vi.fn(sql=>sql.includes("module_audit")?{first:async()=>({last_checked_at:"2026-11-25 06:30:00"})}:{bind:vi.fn(()=>({all:async()=>({success:true,results:[{server_id:id,name:"My server",host:"private.invalid"}]})}))})};
  const bind=vi.fn(()=>({statement:true}));
  const edge={prepare:vi.fn(()=>({bind})),batch:vi.fn(async()=>[{success:true,results:[{total:3,downs:1,ups:2,latest_ms:Date.now(),earliest_ms:Date.now()-1000}]}])};
  const r=await worker.fetch(req,{CORE:{fetch:async()=>Response.json({user:{id}})},MIGRATION_DB:db,DNS_DB:edge});
  expect(r.status).toBe(200);expect(db.prepare.mock.calls[1][0]).toContain("owner_id=?");expect(edge.prepare.mock.calls[0][0]).toContain("t.updated_at_ms");expect(bind.mock.calls[0].slice(0,2)).toEqual([id,"private.invalid"]);expect((await r.json()).rows[0]).not.toHaveProperty("host");
 });
});

describe("native current monitoring",()=>{
 const req=new Request(origin+"/cf-api/v1/monitoring-current");
 it("rejects anonymous and arbitrary scope before any database read",async()=>{
  const prepare=vi.fn();const core={fetch:vi.fn(async()=>new Response(null,{status:401}))};
  expect((await worker.fetch(req,{CORE:core,MIGRATION_DB:{prepare}})).status).toBe(401);
  expect((await worker.fetch(new Request(req.url+"?owner_id=other"),{CORE:core})).status).toBe(400);
  expect(prepare).not.toHaveBeenCalled();
 });
 it("uses owner scope and prevents stale data from appearing online",async()=>{
  const bind=vi.fn(()=>({all:async()=>({success:true,results:[{server_id:id,name:"Mine",host:"private.invalid",monitoring_paused:0}]})}));
  const db={prepare:vi.fn(sql=>sql.includes("module_audit")?{first:async()=>({last_checked_at:"2026-11-25 10:45:00"})}:{bind})};
  const edgeBind=vi.fn(()=>({all:async()=>({success:true,results:[{server_id:id,checked_at_ms:Date.now()-16*60000,status:"ok",avg_response_ms:30}]})}));
  const r=await worker.fetch(req,{CORE:{fetch:async()=>Response.json({user:{id},roles:["customer"]})},MIGRATION_DB:db,DNS_DB:{prepare:()=>({bind:edgeBind})}});
  expect(r.status).toBe(200);expect(bind).toHaveBeenCalledWith(id);expect((await r.json()).rows[0]).toMatchObject({status:"stale",latency_ms:null});expect(edgeBind.mock.calls[0][0]).toContain("private.invalid");
 });
});

describe("native admin monitoring",()=>{
 const req=new Request(origin+"/cf-api/v1/admin/monitoring");
 it("denies non-admin before accessing monitoring data",async()=>{const prepare=vi.fn();const r=await worker.fetch(req,{CORE:{fetch:async()=>Response.json({user:{id},roles:["customer"]})},MIGRATION_DB:{prepare}});expect(r.status).toBe(403);expect(prepare).not.toHaveBeenCalled()});
 it("returns only aggregates, excluding blocker and raw details",async()=>{
 const row={module:"auto_shadow_profiles",status:"metadata_synced",source_count:1,edge_count:1,last_checked_at:new Date().toISOString().slice(0,19).replace("T"," "),blocker:"private"};
 const db={prepare:()=>({all:async()=>({success:true,results:[row]})})};
 const edge={prepare:()=>({bind:()=>({})}),batch:async()=>[{success:true,results:[{status:"ok",total:2,latest_ms:Date.now(),host:"private"}]},{success:true,results:[]},{success:true,results:[{total:2}]}]};
 const r=await worker.fetch(req,{CORE:{fetch:async()=>Response.json({user:{id},roles:["admin"]})},MIGRATION_DB:db,DNS_DB:edge});expect(r.status).toBe(200);const a=await r.json();expect(a.modules[0].verified).toBe(true);expect(a.modules[0]).not.toHaveProperty("blocker");expect(a.dns[0]).not.toHaveProperty("host");
 });
});
describe("native activation catalog",()=>{
 const req=new Request(origin+"/cf-api/v1/activation-catalog");
 it("rejects unauthenticated access and never accepts caller scope",async()=>{
 const prepare=vi.fn(),env={CORE:{fetch:async()=>new Response(null,{status:401})},ACTIVATION_DB:{prepare}};
 expect((await worker.fetch(req,env)).status).toBe(401);expect((await worker.fetch(new Request(req.url+"?owner_id=other"),env)).status).toBe(400);expect(prepare).not.toHaveBeenCalled();
 });
 it("filters order history by session user and strips confidential fields",async()=>{
 const bind=vi.fn(()=>({all:async()=>({success:true,results:[{request_id:"r",app_name:"App",sale_price_cents:1000,status:"activated",created_at_ms:1,updated_at_ms:2,mac:"private"}]})}));
 const prepare=vi.fn(sql=>sql.includes("app_catalog")?{all:async()=>({success:true,results:[{app_id:"a",name:"App",module:null,sale_price_cents:1000,is_active:1,updated_at_ms:1,provider_cost_cents:10}]})}:{bind});
 const env={CORE:{fetch:async()=>Response.json({user:{id},roles:["customer"]})},ACTIVATION_DB:{prepare}};
 const r=await worker.fetch(req,env);expect(r.status).toBe(200);expect(bind).toHaveBeenCalledWith(id);const a=await r.json();expect(a.items[0]).not.toHaveProperty("provider_cost_cents");expect(a.orders[0]).not.toHaveProperty("mac");expect((await worker.fetch(new Request(origin+"/cf-api/v1/admin/activation-catalog"),env)).status).toBe(403);
 });
});

describe("native TVPlus order history",()=>{
 const req=new Request(origin+"/cf-api/v1/tvplus/orders");
 it("requires a session before database access and rejects arbitrary scope",async()=>{const prepare=vi.fn(),env={CORE:{fetch:async()=>new Response(null,{status:401})},TVPLUS_DB:{prepare}};expect((await worker.fetch(req,env)).status).toBe(401);expect((await worker.fetch(new Request(req.url+"?owner_id=other"),env)).status).toBe(400);expect(prepare).not.toHaveBeenCalled()});
 it("reads only production orders of session owner and removes secrets",async()=>{
 const bind=vi.fn(()=>({all:async()=>({success:true,results:[{order_id:"order",status:"delivered",amount_cents:1000,period_index:1,created_at_ms:1,updated_at_ms:2,code_ciphertext:"private",asaas_qr_payload:"private"}]})}));
 const prepare=vi.fn(()=>({bind}));
 const r=await worker.fetch(req,{CORE:{fetch:async()=>Response.json({user:{id},roles:["customer"]})},TVPLUS_DB:{prepare}});
 expect(r.status).toBe(200);expect(bind).toHaveBeenCalledWith(id);expect(prepare.mock.calls[0][0]).toContain("asaas_environment='production'");const a=await r.json();expect(a.items[0]).not.toHaveProperty("code_ciphertext");expect(a.items[0]).not.toHaveProperty("asaas_qr_payload");
 });
});

describe("native private DNS radar",()=>{
 const req=new Request(origin+"/cf-api/v1/radar/mine");
 it("blocks unpaid access before touching databases",async()=>{const prepare=vi.fn();const env={CORE:{fetch:async r=>new URL(r.url).pathname==="/auth/me"?Response.json({user:{id}}):Response.json({ok:true,mode:"STAGING_READ_ONLY",authoritative:false,state:"inactive"})},MIGRATION_DB:{prepare}};expect((await worker.fetch(req,env)).status).toBe(403);expect(prepare).not.toHaveBeenCalled()});
 it("projects owned fresh matching observations only, never raw source data",async()=>{
 const now=Date.now(),bind=vi.fn(()=>({all:async()=>({success:true,results:[{server_id:"s1",name:"Owned",host:"owned.example",monitoring_paused:0},{server_id:"s2",name:"Changed",host:"new.example",monitoring_paused:0}]})}));
 const dnsBind=vi.fn(()=>({all:async()=>({success:true,results:[{server_id:"s1",owner_id:id,host:"owned.example",status:"normal",confidence:"medium",last_checked_ms:now-1000,first_identified_ms:now-2000,technical_json:"secret"},{server_id:"s2",owner_id:id,host:"old.example",status:"confirmed",confidence:"high",last_checked_ms:now-1000}]})}));
 const env={CORE:{fetch:async r=>new URL(r.url).pathname==="/auth/me"?Response.json({user:{id}}):Response.json({ok:true,mode:"STAGING_READ_ONLY",authoritative:false,state:"subscription_active"})},MIGRATION_DB:{prepare:sql=>sql.includes("migration_module_audit")?{first:async()=>({last_checked_at:"fresh"})}:{bind}},DNS_DB:{prepare:()=>({bind:dnsBind})}};
 const r=await worker.fetch(req,env);expect(r.status).toBe(200);expect(bind).toHaveBeenCalledWith(id);expect(dnsBind).toHaveBeenCalledWith(id,JSON.stringify(["s1","s2"]));const a=await r.json();expect(a.servers.map(x=>x.status)).toEqual(["normal","unknown"]);expect(a.servers[0]).not.toHaveProperty("technical_json");expect(a.servers[1].lastCheckedAt).toBeNull();
 });
});

describe("native public DNS directory",()=>{
 const url=origin+"/cf-api/v1/public/dns-directory";
 it("rejects caller parameters, writes and unavailable permission snapshots",async()=>{
  const first=vi.fn(async()=>null),db={prepare:()=>({bind:()=>({first})})};
  expect((await worker.fetch(new Request(url+"?owner_id=x"),{MIGRATION_DB:db})).status).toBe(400);
  expect((await worker.fetch(new Request(url,{method:"POST"}),{MIGRATION_DB:db})).status).toBe(405);
  expect((await worker.fetch(new Request(url),{MIGRATION_DB:db})).status).toBe(503);
 });
 it("returns only published fields, never private hosts or identities",async()=>{
  const bind=vi.fn(()=>({first:async()=>({rows_json:JSON.stringify([{name:"Public server",current_status:"up",last_checked_at:null,host:"private.example",owner_id:id}]),source_time_ms:Date.now()})}));
  const r=await worker.fetch(new Request(url),{MIGRATION_DB:{prepare:()=>({bind})}});
  expect(r.status).toBe(200);expect(await r.json()).toEqual({ok:true,mode:"STAGING_READ_ONLY",rows:[{name:"Public server",current_status:"up",last_checked_at:null}]});
 });
});

describe("native Telegram configuration banner",()=>{
 const req=new Request(origin+"/cf-api/v1/telegram-configuration");
 it("denies anonymous and caller-supplied tenant scope before data access",async()=>{
  const prepare=vi.fn();
  const env={CORE:{fetch:async()=>new Response(null,{status:401})},MIGRATION_DB:{prepare}};
  expect((await worker.fetch(req,env)).status).toBe(401);
  expect((await worker.fetch(new Request(req.url+"?owner_id=other"),env)).status).toBe(400);
  expect((await worker.fetch(new Request(req.url,{method:"POST"}),env)).status).toBe(405);
  expect(prepare).not.toHaveBeenCalled();
 });
 it("returns only configuration booleans using session ownership and both fresh audits",async()=>{
  const bind=vi.fn(()=>({first:async()=>({registered:1,valid:1,chat_id:"private"})}));
  const prepare=vi.fn(sql=>sql.includes("module_audit")?{first:async()=>({n:2})}:{bind});
  const env={CORE:{fetch:async()=>Response.json({user:{id}})},MIGRATION_DB:{prepare}};
  const r=await worker.fetch(req,env);
  expect(r.status).toBe(200);
  expect(bind).toHaveBeenCalledWith(id);
  expect(prepare.mock.calls[1][0]).toContain("r.owner_id=a.owner_id");
  expect(await r.json()).toEqual({ok:true,registered:true,valid:true});
 });
 it("fails closed on an incomplete mirror instead of reporting an invalid channel",async()=>{
  const prepare=vi.fn(()=>({first:async()=>({n:1})}));
  const env={CORE:{fetch:async()=>Response.json({user:{id}})},MIGRATION_DB:{prepare}};
  expect((await worker.fetch(req,env)).status).toBe(503);
  expect(prepare).toHaveBeenCalledTimes(1);
 });
});
