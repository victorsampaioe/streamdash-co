import {describe,it,expect,vi} from "vitest";
import {handleVitrineBackground} from "./vitrine-backgrounds.mjs";
const origin="https://staging.streammonitor.site",url=new URL(origin+"/cf-api/v1/vitrine/background/football-arena");
const token="a".repeat(64);
const png=new Uint8Array(32);png.set([137,80,78,71,13,10,26,10]);png.set([73,72,68,82],12);
function env(roles=["admin"],state="admin"){
 const bucket={head:vi.fn(async key=>key.startsWith("migration-staging/")?null:{size:32,uploaded:new Date(0)}),get:vi.fn(),put:vi.fn()};
 return {VITRINE_ASSETS:bucket,CORE:{fetch:vi.fn(async req=>{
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
