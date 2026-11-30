import {describe,it,expect,vi} from "vitest";
import {handlePilotMcp,runReadTool,tools} from "./mcp-resource.mjs";
const owner="11111111-2222-4333-8444-555555555555",other="22222222-3333-4444-8555-666666666666";
const url="https://staging.streammonitor.site/mcp-pilot",env={MIGRATION_OAUTH_PILOT:"true"},ctx={props:{userId:owner},auth:{scope:["mcp:read"]}};
const allow=async()=>true;
const request=(method,params={})=>new Request(url,{method:"POST",body:JSON.stringify({jsonrpc:"2.0",id:1,method,params}),headers:{"Content-Type":"application/json"}});
describe("MCP pilot",()=>{
 it("rejects unauthenticated scope and disabled account",async()=>{
  expect((await handlePilotMcp(request("tools/list"),env,{props:{userId:owner},auth:{scope:[]}},allow)).status).toBe(403);
  expect((await handlePilotMcp(request("tools/list"),env,ctx,async()=>false)).status).toBe(403);
 });
 it("lists only implemented read-only tools",async()=>{
  const r=await (await handlePilotMcp(request("tools/list"),env,ctx,allow)).json();
  expect(r.result.tools).toEqual(tools);expect(tools).toHaveLength(6);
  expect(tools.every(t=>t.annotations.readOnlyHint)).toBe(true);
 });
 it("rejects mutations and caller supplied owner fields",async()=>{
  const db={prepare:vi.fn()};
  expect((await runReadTool({MIGRATION_DB:db},owner,"delete_dns",{id:other},allow)).isError).toBe(true);
  expect((await runReadTool({MIGRATION_DB:db},owner,"list_dns",{owner_id:other},allow)).isError).toBe(true);
  expect(db.prepare).not.toHaveBeenCalled();
 });
 it("rejects invalid report and alert filters and requires fresh incident sync",async()=>{
  const db={prepare:vi.fn(sql=>({bind:module=>({first:async()=>module==="auto_shadow_servers"?{last_checked_at:new Date().toISOString()}:null})}))};
  expect((await runReadTool({MIGRATION_DB:db},owner,"list_alerts",{hours:721},allow)).isError).toBe(true);
  expect((await runReadTool({MIGRATION_DB:db},owner,"generate_report",{days:91},allow)).isError).toBe(true);
  expect(db.prepare).not.toHaveBeenCalled();
  expect((await runReadTool({MIGRATION_DB:db},owner,"generate_report",{days:7},allow)).isError).toBe(true);
  expect(db.prepare).toHaveBeenCalledTimes(2);
 });
 it("binds server queries to authorized account and fails closed on stale data",async()=>{
  const query=vi.fn(()=>({all:async()=>({success:true,results:[]})}));
  const db={prepare:vi.fn(sql=>sql.includes("migration_module_audit")?{bind:()=>({first:async()=>({last_checked_at:new Date().toISOString()})})}:{bind:query})};
  const r=await runReadTool({MIGRATION_DB:db},owner,"get_dns_status",{id:other},allow);
  expect(query).toHaveBeenCalledWith(owner,other);expect(r.isError).toBe(true);
  expect(db.prepare.mock.calls[1][0]).toContain("WHERE owner_id=?");
  expect(db.prepare.mock.calls[1][0]).not.toContain("host");
  const stale={prepare:()=>({bind:()=>({first:async()=>null})})};
  expect((await runReadTool({MIGRATION_DB:stale},owner,"list_dns",{},allow)).isError).toBe(true);
 });
});