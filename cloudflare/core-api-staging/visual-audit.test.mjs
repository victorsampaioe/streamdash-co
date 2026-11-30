import {describe,it,expect,vi} from "vitest";
import {auditTarget,classifyProbe,handleVisualAudit} from "./visual-audit.mjs";
const owner="11111111-2222-4333-8444-555555555555",url=new URL("https://staging.streammonitor.site/cf-api/v1/admin/visual-audit");
describe("native visual audit",()=>{
 it("does not present HTTP-only evidence as a verified screenshot",()=>{
 expect(classifyProbe(200,true,null)).toEqual({status:"partial",diagnostic:"http_only_no_browser_capture"});
 expect(classifyProbe(null,false,"audit_network_unavailable").status).toBe("unavailable");
 expect(classifyProbe(503,false,null).status).toBe("failed");
 });
 it("blocks arbitrary targets without a network call",async()=>{
 const f=vi.fn();await expect(auditTarget({url:"http://127.0.0.1"}, {},owner,f)).rejects.toThrow("target_invalid");expect(f).not.toHaveBeenCalled();
 });
 it("records real HTTP inspection as partial using private owner",async()=>{
 const write=vi.fn(async()=>({success:true})),bind=vi.fn(()=>({run:write})),env={MIGRATION_DB:{prepare:vi.fn(()=>({bind}))}};
 const fetchImpl=vi.fn(async()=>new Response("<html><body>OK</body></html>"));
 const result=await auditTarget({url:"https://streammonitor.site/",label:"Página principal"},env,owner,fetchImpl);
 expect(result).toMatchObject({status:"partial",httpStatus:200,screenshot:false});
 expect(bind.mock.calls[0][1]).toBe(owner);
 expect(fetchImpl.mock.calls[0][1].redirect).toBe("manual");
 });
 it("rejects unauthorized sessions before querying storage",async()=>{
 const env={CORE:{fetch:vi.fn(async()=>Response.json({user:{id:owner},roles:["user"]}))},MIGRATION_DB:{prepare:vi.fn()}};
 expect((await handleVisualAudit(new Request(url),env,url)).status).toBe(403);
 expect(env.MIGRATION_DB.prepare).not.toHaveBeenCalled();
 });
});
