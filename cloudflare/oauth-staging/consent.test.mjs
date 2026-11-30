import {describe,it,expect,vi} from "vitest";
import {nativeConsent,renderConsent} from "./consent.mjs";
const owner="11111111-2222-4333-8444-555555555555",handle="test-handle-0123456789",url="https://staging.streammonitor.site/oauth-pilot/authorize";
describe("native OAuth consent",()=>{
 it("escapes client names and refuses write scopes",()=>{
  const html=renderConsent({clientName:"<script>alert(1)</script>",redirectHost:"client.example",scope:["mcp:read"]},handle,"user@example.com");
  expect(html).not.toContain("<script>");expect(html).toContain("client.example");
  expect(()=>renderConsent({scope:["mcp:write"]},handle,"")).toThrow("scope_unavailable");
 });
 it("does not issue authorization on a closed pilot",async()=>{
  const oauth={completeAuthorization:vi.fn()};
  expect((await nativeConsent(new Request(url),{},oauth)).status).toBe(503);
  expect(oauth.completeAuthorization).not.toHaveBeenCalled();
 });
 it("rejects anonymous or ineligible accounts before parsing consent",async()=>{
  const oauth={parseAuthRequest:vi.fn()};
  const env={MIGRATION_OAUTH_PILOT:"true",CORE:{},MIGRATION_DB:{}};
  expect((await nativeConsent(new Request(url),env,oauth,{readSession:async()=>null})).status).toBe(401);
  expect((await nativeConsent(new Request(url),env,oauth,{readSession:async()=>({id:owner}),checkEligibility:async()=>false})).status).toBe(403);
  expect(oauth.parseAuthRequest).not.toHaveBeenCalled();
 });
 it("rejects a changed session before issuing an authorization code",async()=>{
  const oauth={approveConsent:vi.fn(),completeAuthorization:vi.fn()};
  const env={MIGRATION_OAUTH_PILOT:"true",CORE:{},MIGRATION_DB:{prepare:()=>({bind:()=>({first:async()=>null})})}};
  const req=new Request(url,{method:"POST",headers:{origin:new URL(url).origin,"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({handle,decision:"approve"})});
  expect((await nativeConsent(req,env,oauth,{readSession:async()=>({id:owner}),checkEligibility:async()=>true})).status).toBe(403);
  expect(oauth.approveConsent).not.toHaveBeenCalled();expect(oauth.completeAuthorization).not.toHaveBeenCalled();
 });
});
