import {describe,it,expect,vi} from "vitest";
import {handleVitrineBackground} from "./vitrine-backgrounds.mjs";
const origin="https://staging.streammonitor.site",url=new URL(origin+"/cf-api/v1/vitrine/background/football-arena");
const token="a".repeat(64);
const png=new Uint8Array(32);png.set([137,80,78,71,13,10,26,10]);png.set([73,72,68,82],12);
function env(roles=["admin"],state="admin"){
 const bucket={head:vi.fn(async key=>key.startsWith("migration-staging/")?null:{size:32,uploaded:new Date(0)}),get:vi.fn(),put:vi.fn()};
 const now=new Date().toISOString();
 const db={prepare:vi.fn(sql=>({bind:()=>({all:async()=>({success:true,results:["profiles","auth_users","roles","subscriptions","reseller_wallet"].map(module=>({module:"auto_shadow_"+module,status:"metadata_synced",source_count:1,edge_count:1,last_checked_at:now}))})}),first:async()=>({received_at_ms:Date.now(),drift_json:JSON.stringify({profiles:0,auth_users:0,roles:0,subscriptions:0})})})),batch:vi.fn(async()=>[[{user_id:"u"}],roles.map(role=>({role})),[],state==="subscription_active"?[{plan:"monthly",status:"active",expires_at:new Date(Date.now()+86400000).toISOString()}]:[]].map(results=>({success:true,results})))};
 return {MIGRATION_DB:db,VITRINE_ASSETS:bucket,CORE:{fetch:vi.fn(async req=>{
  const path=new URL(req.url).pathname;
  return Response.json(path==="/auth/me"?{user:{id:"u"},roles}:path==="/auth/csrf"?{csrf:token}:{ok:true,mode:"STAGING_READ_ONLY",state});
 })}};
}
const put=(csrf=token)=>new Request(url,{method:"PUT",headers:{origin,"x-csrf-token":csrf,"content-type":"image/png"},body:png});
describe("native arena backgrounds",()=>{
 it("rejects anonymous users before bucket access",async()=>{
  const e=env();e.CORE.fetch.mockResolvedValue(new Response(null,{status:401}));
  expect((await handleVitrineBackground(new Request(url),e,url)).status).toBe(401);expect(e.VITRINE_ASSETS.head).not.toHaveBeenCalled();
 });
 it("preserves original production asset as a read-only fallback",async()=>{
  const e=env(["user"],"subscription_active");
  const r=await handleVitrineBackground(new Request(url),e,url);
  expect(await r.json()).toMatchObject({available:true,isAdmin:false,bytes:32});
  expect(e.VITRINE_ASSETS.head.mock.calls).toEqual([["migration-staging/v1/football/arena-gold/original-v2"],["football/arena-gold/original-v2"]]);
 });
 it("reads the existing spotlight theme without allowing writes",async()=>{
  const e=env();const spot=new URL(origin+"/cf-api/v1/vitrine/background/spotlight-purple");
  expect((await handleVitrineBackground(new Request(spot),e,spot)).status).toBe(200);
  expect(e.VITRINE_ASSETS.head.mock.calls.at(-1)[0]).toBe("spotlight-lab/v1/purple");
  expect((await handleVitrineBackground(new Request(spot,{method:"PUT"}),e,spot)).status).toBe(405);
  expect(e.VITRINE_ASSETS.put).not.toHaveBeenCalled();
 });
 it("rejects subscriber writes and invalid CSRF",async()=>{
  const e=env(["user"],"subscription_active");
  expect((await handleVitrineBackground(put(),e,url)).status).toBe(403);expect(e.VITRINE_ASSETS.put).not.toHaveBeenCalled();
  const a=env();expect((await handleVitrineBackground(put("bad"),a,url)).status).toBe(403);expect(a.VITRINE_ASSETS.put).not.toHaveBeenCalled();
 });
 it("admin writes only the isolated staging key and verifies stored size",async()=>{
  const e=env();e.VITRINE_ASSETS.head.mockResolvedValue({size:32});
  expect((await handleVitrineBackground(put(),e,url)).status).toBe(200);
  expect(e.VITRINE_ASSETS.put.mock.calls[0][0]).toBe("migration-staging/v1/football/arena-gold/original-v2");
 });
});
