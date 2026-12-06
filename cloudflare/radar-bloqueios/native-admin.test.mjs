import {describe,it,expect,vi} from "vitest";
import worker from "../core-api-staging/original-frontend-gateway.mjs";
const url="https://staging.streammonitor.site/cf-api/v1/admin/radar-bloqueios";
const id="11111111-2222-4333-8444-555555555555";
const setup=(roles=[],state="inactive",status=200)=>{
 const prepare=vi.fn(()=>({all:async()=>({success:true,results:[]}),first:async()=>null}));
 const fetch=vi.fn(async req=>new URL(req.url).pathname==="/auth/me"?Response.json({user:{id},roles},{status}):Response.json({ok:true,mode:"STAGING_READ_ONLY",authoritative:false,state}));
 return {env:{CORE:{fetch},DNS_DB:{prepare}},prepare,fetch};
};
describe("native radar administration",()=>{
 it("rejects non-admin before data access",async()=>{const t=setup();expect((await worker.fetch(new Request(url),t.env)).status).toBe(403);expect(t.prepare).not.toHaveBeenCalled()});
 it("requires fresh admin entitlement too",async()=>{const t=setup(["admin"],"inactive");expect((await worker.fetch(new Request(url),t.env)).status).toBe(403);expect(t.prepare).not.toHaveBeenCalled()});
 it("rejects anonymous, writes and query params",async()=>{const t=setup([], "inactive",401);expect((await worker.fetch(new Request(url),t.env)).status).toBe(401);expect((await worker.fetch(new Request(url,{method:"POST"}),t.env)).status).toBe(405);expect((await worker.fetch(new Request(url+"?user_id="+id),t.env)).status).toBe(400);expect(t.prepare).not.toHaveBeenCalled()});
 it("uses only native D1 for verified administrator",async()=>{const t=setup(["admin"],"admin");const r=await worker.fetch(new Request(url),t.env);expect(r.status).toBe(200);const b=await r.json();expect(b.verifiedOwnership).toBe(true);expect(b.servers).toEqual([]);expect(t.prepare.mock.calls.every(([sql])=>sql.startsWith("SELECT"))).toBe(true)});
});
