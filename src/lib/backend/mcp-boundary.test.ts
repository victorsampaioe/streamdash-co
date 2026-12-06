import {describe,it,expect} from "vitest";
import {legacyMcpBlocked,legacyMcpUnavailable} from "./mcp-boundary";
import {oauth,hasOAuthSession,legacyOAuthAvailable} from "./selected/oauth-consent.cloudflare";
describe("native MCP boundary",()=>{
 it("rejects legacy authorization without redirect or issuing credentials",async()=>{expect(legacyOAuthAvailable).toBe(false);expect(await hasOAuthSession()).toBe(false);for(const f of [oauth().getAuthorizationDetails,oauth().approveAuthorization,oauth().denyAuthorization]){const result=await f("old-id");expect(result.data).toBeNull();expect(result.error).toBeTruthy();}});
 it("blocks old tool endpoints only in Cloudflare mode",()=>{for(const p of ["/mcp","/mcp/","/.mcp/list-tools","/.mcp/invoke-tool/delete_dns","/.well-known/oauth-protected-resource"]){expect(legacyMcpBlocked(p,"cloudflare")).toBe(true);expect(legacyMcpBlocked(p,"legacy")).toBe(false);}expect(legacyMcpBlocked("/app","cloudflare")).toBe(false);expect(legacyMcpUnavailable().status).toBe(503);});
});
