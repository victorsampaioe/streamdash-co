import {describe,it,expect,vi} from "vitest";
import worker from "./worker.mjs";
const url="https://streammonitor.site/api/public/activation-catalog";
describe("public activation catalogue",()=>{
 it("projects only public retail fields",async()=>{
 const prepare=vi.fn(()=>({all:async()=>({success:true,results:[{name:"APP",module:"player",logo_url:"https://example.com/app.png",sale_price_cents:990,provider_cost_cents:200,owner_id:"private",app_id:"private"}]})}));
 const r=await worker.fetch(new Request(url),{APP_DB:{prepare}});
 expect(r.status).toBe(200);expect(await r.json()).toEqual({items:[{name:"APP",module:"player",logoUrl:"https://example.com/app.png",priceCents:990}]});
 expect(prepare.mock.calls[0][0]).toContain("is_active=1 AND sale_price_cents>=100");
 });
 it("rejects writes and parameters",async()=>{
 const prepare=vi.fn(),env={APP_DB:{prepare}};
 expect((await worker.fetch(new Request(url,{method:"POST"}),env)).status).toBe(405);
 expect((await worker.fetch(new Request(url+"?owner_id=other"),env)).status).toBe(400);
 expect(prepare).not.toHaveBeenCalled();
 });
 it("fails closed for incomplete data",async()=>{
 const r=await worker.fetch(new Request(url),{APP_DB:{prepare:()=>({all:async()=>({success:false})})}});
 expect(r.status).toBe(503);
 });
});
