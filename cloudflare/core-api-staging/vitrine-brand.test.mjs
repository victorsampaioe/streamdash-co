import {describe,it,expect,vi} from "vitest";
import {handleVitrineBrand} from "./vitrine-brand.mjs";
const owner="11111111-2222-4333-8444-555555555555",other="22222222-3333-4444-8555-666666666666",origin="https://staging.streammonitor.site",url=new URL(origin+"/cf-api/v1/vitrine/brand"),logo=new URL(url+"/logo");
const token="a".repeat(64),png=new Uint8Array(32);png.set([137,80,78,71,13,10,26,10]);png.set([73,72,68,82],12);
function env({roles=["admin"],brandOwner=owner,pilot=null,stale=false}={}){
 const now=new Date().toISOString(),brand={owner_id:brandOwner,name:"Revenda A",logo_url:"/favicon.ico",whatsapp:"",color:"#2563eb"};
 const write=vi.fn(async()=>({success:true,meta:{changes:1}}));
 const bind=vi.fn((...args)=>({first:async()=>null,run:()=>write(...args)}));
 const db={prepare:vi.fn(sql=>{
  if(sql.includes("WHERE module IN"))return {bind:()=>({all:async()=>({success:true,results:["profiles","auth_users","roles","subscriptions","reseller_wallet"].map(module=>({module:"auto_shadow_"+module,status:"metadata_synced",source_count:1,edge_count:1,last_checked_at:now}))})})};
  if(sql.includes("migration_readonly_source_counts"))return {first:async()=>({received_at_ms:Date.now(),drift_json:JSON.stringify({profiles:0,auth_users:0,roles:0,subscriptions:0})})};
  if(sql.includes("migration_cutover_control"))return {first:async()=>({enabled:0})};
  if(sql.includes("auto_shadow_vitrine_brands"))return {first:async()=>({status:"metadata_synced",source_count:1,edge_count:1,last_checked_at:stale?"2020-01-01 00:00:00":now})};
  if(sql.includes("FROM migration_vitrine_brands_stage"))return {bind:vi.fn(()=>({first:async()=>brand}))};
  if(sql.includes("FROM migration_vitrine_brand_pilot"))return {bind:vi.fn(()=>({first:async()=>null}))};
  if(sql.includes("FROM migration_vitrine_brand_logo_pilot"))return {bind:vi.fn(()=>({first:async()=>pilot}))};
  if(sql.includes("INSERT INTO migration_vitrine_brand_logo_pilot"))return {bind};
  return {bind:()=>({})};
 }),batch:vi.fn(async()=>[[{user_id:owner}],roles.map(role=>({role})),[],[]].map(results=>({success:true,results})))};
 return {MIGRATION_DB:db,CORE:{fetch:vi.fn(async r=>Response.json(new URL(r.url).pathname==="/auth/csrf"?{csrf:token}:{user:{id:owner},roles}))},VITRINE_ASSETS:{put:vi.fn(),head:vi.fn(async()=>({size:32,httpMetadata:{contentType:"image/png"}})),get:vi.fn()},write};
}
const put=(csrf=token)=>new Request(logo,{method:"PUT",headers:{origin,"x-csrf-token":csrf,"content-type":"image/png"},body:png});
describe("native brand storage",()=>{
 it("rejects anonymous and unpaid sessions",async()=>{
 const e=env();e.CORE.fetch.mockResolvedValue(new Response(null,{status:401}));
 expect((await handleVitrineBrand(new Request(url),e,url)).status).toBe(401);
 expect(e.MIGRATION_DB.prepare).not.toHaveBeenCalled();
 const unpaid=env({roles:["user"]});
 expect((await handleVitrineBrand(new Request(url),unpaid,url)).status).toBe(403);
 });
 it("uses authenticated owner and fails closed on stale or mismatched data",async()=>{
 const e=env();expect((await (await handleVitrineBrand(new Request(url),e,url)).json()).brands[0].owner_id).toBe(owner);
 expect((await handleVitrineBrand(new Request(url),env({brandOwner:other}),url)).status).toBe(503);
 expect((await handleVitrineBrand(new Request(url),env({stale:true}),url)).status).toBe(503);
 });
 it("rejects invalid csrf and writes only to an owner-specific staging prefix",async()=>{
 const e=env();expect((await handleVitrineBrand(put("bad"),e,logo)).status).toBe(403);
 expect(e.VITRINE_ASSETS.put).not.toHaveBeenCalled();
 const r=await handleVitrineBrand(put(),e,logo);
 expect(r.status).toBe(200);
 expect(e.VITRINE_ASSETS.put.mock.calls[0][0]).toMatch(new RegExp("^migration-staging/v1/brand-logos/"+owner+"/"));
 expect(e.write.mock.calls[0][0]).toBe(owner);
 });
 it("rejects another tenant's R2 pointer",async()=>{
 const e=env({pilot:{object_key:"migration-staging/v1/brand-logos/"+other+"/image",content_type:"image/png",bytes:32,updated_at_ms:Date.now()}});
 expect((await handleVitrineBrand(new Request(logo),e,logo)).status).toBe(503);expect(e.VITRINE_ASSETS.get).not.toHaveBeenCalled();
 });
});
