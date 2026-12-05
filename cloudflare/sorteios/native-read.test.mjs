import {describe,it,expect,vi} from "vitest";
import worker from "../core-api-staging/original-frontend-gateway.mjs";
const root="https://staging.streammonitor.site/cf-api/v1/raffles/";
const id="11111111-2222-4333-8444-555555555555";
const make=(roles=[],state="subscription_active",status=200,accessStatus=200)=>{
 const all=vi.fn(async()=>({success:true,results:[{id:"raffle-test"}]}));
 const bind=vi.fn(()=>({all}));
 const prepare=vi.fn(()=>({bind,all}));
 const fetch=vi.fn(async req=>new URL(req.url).pathname==="/auth/me"?Response.json({user:{id},roles},{status}):Response.json({ok:true,mode:"STAGING_READ_ONLY",authoritative:false,state},{status:accessStatus}));
 return {env:{CORE:{fetch},RAFFLES:{prepare}},prepare,bind,fetch};
};
describe("native raffle reads",()=>{
 it("rejects mutations before accessing the database",async()=>{const m=make();expect((await worker.fetch(new Request(root+"open",{method:"POST"}),m.env)).status).toBe(405);expect(m.prepare).not.toHaveBeenCalled()});
 it("rejects anonymous sessions",async()=>{const m=make([],"inactive",401);expect((await worker.fetch(new Request(root+"open"),m.env)).status).toBe(401);expect(m.prepare).not.toHaveBeenCalled()});
 it("fails closed on unavailable access snapshot",async()=>{const m=make([],"inactive",200,503);expect((await worker.fetch(new Request(root+"open"),m.env)).status).toBe(503);expect(m.prepare).not.toHaveBeenCalled()});
 it("uses only the authenticated ID and disables entries",async()=>{const m=make();const r=await worker.fetch(new Request(root+"open"),m.env);expect(await r.json()).toEqual({eligible:false,campaigns:[{id:"raffle-test"}]});expect(m.bind).toHaveBeenCalledWith(id);expect(m.prepare.mock.calls[0][0]).toMatch(/^SELECT /)});
 it("requires both native role and fresh admin entitlement for drafts",async()=>{const a=make(["admin"],"subscription_active");expect((await worker.fetch(new Request(root+"drafts"),a.env)).status).toBe(403);expect(a.prepare).not.toHaveBeenCalled();const b=make(["admin"],"admin");expect((await worker.fetch(new Request(root+"drafts"),b.env)).status).toBe(200)});
 it("validates history page without accepting tenant parameters",async()=>{const m=make();expect((await worker.fetch(new Request(root+"history?page=2&user_id="+id),m.env)).status).toBe(400);expect(m.prepare).not.toHaveBeenCalled();expect((await worker.fetch(new Request(root+"history?page=2"),m.env)).status).toBe(200);expect(m.bind).toHaveBeenCalledWith(16)});
});
