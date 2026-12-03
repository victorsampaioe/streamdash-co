import {describe,it,expect,vi} from "vitest";
import worker from "./original-frontend-gateway.mjs";
const origin="https://staging.streammonitor.site",id="11111111-2222-4333-8444-555555555555";
const db=(row,manifest={source_time_ms:row?.source_time_ms??Date.now()})=>{const bind=vi.fn(()=>({first:async()=>row}));return {bind,MIGRATION_DB:{prepare:()=>({bind}),batch:async()=>[{success:true,results:manifest?[manifest]:[]},{success:true,results:row?[row]:[]}]}};};
describe("public reseller snapshots",()=>{
 const url=origin+"/cf-api/v1/public/reseller/minha-revenda/status";
 it("rejects query params, writes and invalid slugs",async()=>{
  const d=db(null);
  expect((await worker.fetch(new Request(url+"?owner_id=x"),d)).status).toBe(400);
  expect((await worker.fetch(new Request(url,{method:"POST"}),d)).status).toBe(405);
  expect((await worker.fetch(new Request(origin+"/cf-api/v1/public/reseller/BAD_slug/status"),d)).status).toBe(404);
 });
 it("returns 404 for unknown slug and 503 for stale data",async()=>{
  expect((await worker.fetch(new Request(url),db(null))).status).toBe(404);
  expect((await worker.fetch(new Request(url),db(null,null))).status).toBe(503);
  expect((await worker.fetch(new Request(url),db({payload_json:'{"servers":[]}',source_time_ms:Date.now()-1000},{source_time_ms:Date.now()}))).status).toBe(503);
  expect((await worker.fetch(new Request(url),db({payload_json:'{"servers":[]}',source_time_ms:Date.now()-3600_000}))).status).toBe(503);
 });
 it("binds the path slug and strips private server fields",async()=>{
  const d=db({payload_json:JSON.stringify({name:"R",servers:[{id:"s",name:"A",host:"private.example",owner_id:id}]}),source_time_ms:Date.now()});
  const r=await worker.fetch(new Request(url),d);
  expect(r.status).toBe(200);expect(d.bind).toHaveBeenCalledWith("status:minha-revenda");
  expect(await r.json()).toEqual({ok:true,mode:"STAGING_READ_ONLY",page:{name:"R",servers:[{id:"s",name:"A"}]}});
 });
});
describe("ranking",()=>{
 const url=origin+"/cf-api/v1/ranking";
 it("requires a session before DB access",async()=>{
  const prepare=vi.fn();
  const r=await worker.fetch(new Request(url),{CORE:{fetch:async()=>new Response(null,{status:401})},MIGRATION_DB:{prepare}});
  expect(r.status).toBe(401);expect(prepare).not.toHaveBeenCalled();
 });
 it("fails closed without a fresh snapshot and caps sizes",async()=>{
  const core={fetch:async()=>Response.json({user:{id}})};
  expect((await worker.fetch(new Request(url),{CORE:core,...db(null)})).status).toBe(503);
  const r=await worker.fetch(new Request(url),{CORE:core,...db({payload_json:JSON.stringify({iptv:Array(150).fill({a:1}),stability:Array(20).fill({b:1})})})});
  const b=await r.json();expect(b.iptv).toHaveLength(100);expect(b.stability).toHaveLength(10);
 });
});
