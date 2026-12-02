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
 it("fails closed with an explicit message",async()=>{
  await expect(vitrine.vitrineSession()).rejects.toThrow(vitrine.VITRINE_UNAVAILABLE);
  await expect(vitrine.saveOwnBrandLogo("u","x")).rejects.toThrow(vitrine.VITRINE_UNAVAILABLE);
 });
});
