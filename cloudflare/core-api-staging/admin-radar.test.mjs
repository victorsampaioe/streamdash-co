import {describe,it,expect,vi} from "vitest";
import {handleNativeAdminRadar} from "./admin-radar.mjs";
const url=new URL("https://staging.streammonitor.site/cf-api/v1/admin/radar");
const req=new Request(url);
function env(roles=["admin"]){
 const prepare=vi.fn(sql=>({first:async()=>null,all:async()=>({success:true,results:sql.includes("FROM radar_sources")?[{id:"a",source_label:"Internal",homepage:"https://example.com/?token=private",feed_url:"https://user:pass@example.com/data",approved:1,enabled:1}]:[]})}));
 return {CORE:{fetch:vi.fn(async()=>Response.json({user:{id:"u"},roles}))},DNS_DB:{prepare}};
}
describe("native admin radar",()=>{
 it("denies anonymous and non-admin requests before D1 access",async()=>{
  const e=env(["customer"]);
  expect((await handleNativeAdminRadar(req,e,url)).status).toBe(403);
  expect(e.DNS_DB.prepare).not.toHaveBeenCalled();
  e.CORE.fetch.mockResolvedValue(new Response(null,{status:401}));
  expect((await handleNativeAdminRadar(req,e,url)).status).toBe(401);
  expect(e.DNS_DB.prepare).not.toHaveBeenCalled();
 });
 it("rejects mutation and caller-selected scope before session lookup",async()=>{
  const e=env();
  expect((await handleNativeAdminRadar(new Request(url,{method:"POST"}),e,url)).status).toBe(405);
  expect((await handleNativeAdminRadar(req,e,new URL(url+"?owner_id=other"))).status).toBe(400);
  expect(e.CORE.fetch).not.toHaveBeenCalled();
 });
 it("preserves administrative diagnostics and strips URL credentials and query",async()=>{
  const e=env();
  const r=await handleNativeAdminRadar(req,e,url);
  expect(r.status).toBe(200);
  const data=await r.json();
  expect(data.verifiedOwnership).toBe(true);
  expect(data.overview.mode).toBe("admin_preview");
  expect(data.diagnostics.sources[0]).toMatchObject({homepage:"https://example.com/",feedUrl:null});
  expect(r.headers.get("cache-control")).toBe("private, no-store");
 });
 it("does not report an empty healthy radar on a failed D1 query",async()=>{
  const e=env();e.DNS_DB.prepare.mockReturnValue({first:async()=>null,all:async()=>({success:false,results:[]})});
  await expect(handleNativeAdminRadar(req,e,url)).rejects.toThrow("radar_snapshot_unavailable");
 });
});
