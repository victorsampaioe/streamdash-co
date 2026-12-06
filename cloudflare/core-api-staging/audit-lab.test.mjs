import {describe,it,expect,vi} from "vitest";
import {nativeAuditLab,probeTarget} from "./audit-lab.mjs";
const id="11111111-2222-4333-8444-555555555555",url=new URL("https://staging.streammonitor.site/cf-api/v1/admin/audit-lab");
const make=(roles=["admin"],state="admin")=>{const bind=vi.fn(()=>({all:async()=>({success:true,results:[]}),first:async()=>({last_run_ms:Date.now()})}));const prepare=vi.fn(()=>({bind}));return {bind,prepare,env:{NATIVE_AUDIT_LAB_ENABLED:"true",CORE:{fetch:async req=>Response.json(new URL(req.url).pathname==="/v1/account/access"?{ok:true,mode:"STAGING_READ_ONLY",authoritative:false,state}:{user:{id},roles})},MIGRATION_DB:{prepare,batch:async rows=>rows.map(()=>({success:true,meta:{changes:1}}))}}}};
describe("native HTTP audit lab",()=>{
 it("denies non-admin before D1 access",async()=>{const f=make([]);expect((await nativeAuditLab(new Request(url),f.env,url)).status).toBe(403);expect(f.prepare).not.toHaveBeenCalled()});
 it("requires fresh matching entitlement",async()=>{const f=make(["admin"],"inactive");expect((await nativeAuditLab(new Request(url),f.env,url)).status).toBe(403)});
 it("reads only session owner",async()=>{const f=make();expect((await nativeAuditLab(new Request(url),f.env,url)).status).toBe(200);expect(f.bind).toHaveBeenCalledWith(id)});
 it("HTTP success is partial, never a visual verification",async()=>{const result=await probeTarget({label:"Home",url:"https://streammonitor.site/"},async()=>new Response("<html><body>ok</body></html>"));expect(result).toMatchObject({status:"partial",screenshot:false,mode:"http"})});
 it("network failure is not downtime",async()=>{expect((await probeTarget({label:"Home",url:"https://streammonitor.site/"},async()=>{throw Error("network")})).status).toBe("unavailable")});
 it("requires same origin and csrf for writes",async()=>{const f=make(),u=new URL(url.href+"/run");expect((await nativeAuditLab(new Request(u,{method:"POST",body:"{}"}),f.env,u)).status).toBe(403);expect(f.prepare).not.toHaveBeenCalled()});
 it("does not accept arbitrary audit destinations",async()=>{const f=make(),u=new URL(url.href+"/run"),fetcher=vi.fn();expect((await nativeAuditLab(new Request(u,{method:"POST",headers:{origin:u.origin,"x-csrf-token":"fixture"},body:'{"url":"https://example.com"}'}),f.env,u,fetcher)).status).toBe(400);expect(fetcher).not.toHaveBeenCalled()});
});
