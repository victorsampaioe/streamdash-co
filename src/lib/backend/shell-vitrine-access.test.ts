import {describe,expect,it,vi} from "vitest";
vi.mock("@/lib/backend/mode",()=>({backendConfig:{mode:"cloudflare",apiBase:"/cf-api"}}));
import * as shell from "./selected/shell-access.cloudflare";
import * as vitrine from "./selected/vitrine-session.cloudflare";
const me=(roles:string[])=>vi.spyOn(globalThis,"fetch").mockResolvedValue(new Response(JSON.stringify({user:{id:"u1",email:"a@b.c"},roles}),{headers:{"Content-Type":"application/json"}}));
describe("cloudflare shell access",()=>{
 it("grants admin only from the server session roles",async()=>{
  me(["reseller"]);expect(await shell.fetchNavigationAdminAccess()).toBe(false);
  me(["admin"]);expect(await shell.fetchNavigationAdminAccess()).toBe(true);
 });
 it("admin role check is bound to the session user",async()=>{
  me(["admin"]);expect(await shell.fetchHasAdminRole("other")).toBe(false);
 });
 it("never grants designer or partner access natively",async()=>{
  expect(await shell.fetchIsDesignerMaster()).toBe(false);expect(await shell.fetchIsAppPartner()).toBe(false);
 });
 it("reports telegram channels as unavailable, not empty",async()=>{expect(await shell.fetchTelegramChannels()).toBeNull()});
});
describe("cloudflare vitrine session",()=>{
 it("keeps unrelated bearer-only Workers fail-closed",async()=>{
  await expect(vitrine.vitrineSession()).rejects.toThrow(vitrine.VITRINE_UNAVAILABLE);
 });
 it("uses the server session for native brand updates",async()=>{
  const fetcher=vi.spyOn(globalThis,"fetch").mockImplementation(async input=>{
   const url=String(input);if(url.endsWith("/auth/me"))return new Response(JSON.stringify({user:{id:"u1",email:"a@b.c"},roles:[]}));
   if(url.endsWith("/auth/csrf"))return new Response(JSON.stringify({csrf:"a".repeat(64)}));
   return new Response(JSON.stringify({ok:true}));
  });
  await vitrine.saveOwnBrandLogo("u1","https://staging.streammonitor.site/logo.png");
  expect(fetcher).toHaveBeenCalledWith("/cf-api/v1/vitrine/brand",expect.objectContaining({method:"POST"}));
 });
});
