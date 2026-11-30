import {describe,it,expect,vi} from "vitest";
import {stageAuthCapabilities,handleStageAuth} from "./auth-stage.mjs";
import gateway from "./original-frontend-gateway.mjs";
const origin="https://staging.streammonitor.site";
const make=({enabled=1,cutover=0,fresh=3,password=false,email=true}={})=>({MIGRATION_DB:{prepare:vi.fn(sql=>({first:async()=>sql.includes("migration_auth_staging_control")?{enabled}:sql.includes("migration_cutover_control")?{enabled:cutover}:sql.includes("migration_module_audit")?{n:fresh}:null,bind:()=>({first:async()=>password?{ok:1}:null})}))},...(email?{EMAIL:{send:vi.fn()}}:{}),PASSWORD_VERIFIER:{}});
describe("Core authentication pilot availability",()=>{
 it("distinguishes password-disabled from available mail login and never advertises production readiness",async()=>{
  const env=make();const r=await stageAuthCapabilities(env);
  expect(r).toEqual({status:200,body:{mode:"STAGING_PILOT",mailLink:true,password:false,signup:false,recovery:false,productionReady:false}});
  expect(env.EMAIL.send).not.toHaveBeenCalled();
 });
 it("fails closed on stale parity or locked cutover",async()=>{
  expect((await stageAuthCapabilities(make({fresh:2}))).status).toBe(503);
  expect((await stageAuthCapabilities(make({cutover:1}))).status).toBe(503);
  expect((await stageAuthCapabilities(make({enabled:0}))).status).toBe(503);
 });
 it("reports available password method only when the pilot is authorized",async()=>{
  expect((await stageAuthCapabilities(make({password:true,email:false}))).body).toMatchObject({password:true,mailLink:false});
 });
 it("rejects caller-supplied account filters and exposes no identities",async()=>{
  const env=make();const u=new URL(origin+"/auth/capabilities?email=test%40example.test");
  expect((await handleStageAuth(new Request(u),env,u)).status).toBe(400);
  const target=new URL(origin+"/auth/capabilities");const result=await handleStageAuth(new Request(target),env,target);
  expect(result.status).toBe(200);expect(result.headers.get("cache-control")).toContain("no-store");expect(await result.json()).not.toHaveProperty("email");
 });
 it("gateway forwards the exact capabilities route to Core without arbitrary query",async()=>{
  const env={CORE:{fetch:vi.fn(async request=>handleStageAuth(request,make(),new URL(request.url)))}};
  const r=await gateway.fetch(new Request(origin+"/cf-api/auth/capabilities"),env);
  expect(r.status).toBe(200);expect((await r.json()).password).toBe(false);
  expect(new URL(env.CORE.fetch.mock.calls[0][0].url).pathname).toBe("/auth/capabilities");
  expect((await gateway.fetch(new Request(origin+"/cf-api/auth/capabilities?email=other"),env)).status).toBe(400);
 });
});