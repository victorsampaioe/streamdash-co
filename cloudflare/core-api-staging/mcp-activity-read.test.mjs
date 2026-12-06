import {describe,it,expect,vi} from "vitest";
import {validateMcpActivity} from "../migration-sandbox/mcp-activity-contract.mjs";
import {nativeMcpActivity} from "./mcp-activity-read.mjs";
const id="11111111-2222-4333-8444-555555555555",rid="aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",now=Date.now(),url=new URL("https://staging.streammonitor.site/cf-api/v1/mcp/activity");
const row={id:rid,user_id:id,tool:"list_dns",outcome:"ok",created_at:new Date(now).toISOString()};
const payload=()=>({ok:true,mode:"SHADOW_ONLY",resource:"mcp_activity_snapshot",page:0,has_more:false,total_count:1,source_time_ms:now,records:[row]});
const fixture=(status=200,age=0)=>{const bind=vi.fn(()=>({})),prepare=vi.fn(()=>({bind}));return {bind,prepare,env:{CORE:{fetch:async()=>Response.json({user:{id}},{status})},MIGRATION_DB:{prepare,batch:async()=>[{success:true,results:[{source_time_ms:now-age}]},{success:true,results:[row]}]}}}};
describe("private MCP activity history",()=>{
 it("rejects tool arguments and other non-allowlisted metadata",()=>{expect(validateMcpActivity(payload(),now)).toHaveLength(1);const p=payload();p.records=[{...row,args:{secret:"x"}}];expect(()=>validateMcpActivity(p,now)).toThrow()});
 it("requires native authentication",async()=>{const f=fixture(401);expect((await nativeMcpActivity(new Request(url),f.env,url)).status).toBe(401);expect(f.prepare).not.toHaveBeenCalled()});
 it("reads only own history, never claims MCP is connected",async()=>{const f=fixture();const response=await nativeMcpActivity(new Request(url),f.env,url);expect(response.status).toBe(200);const d=await response.json();expect(f.bind).toHaveBeenCalledWith(id);expect(d.connectionAvailable).toBe(false);expect(d.rows[0]).not.toHaveProperty("user_id");expect(d.rows[0].detail).toBeNull()});
 it("fails closed on stale data and rejects writes",async()=>{expect((await nativeMcpActivity(new Request(url),fixture(200,700000).env,url)).status).toBe(503);expect((await nativeMcpActivity(new Request(url,{method:"POST"}),fixture().env,url)).status).toBe(405)});
});
