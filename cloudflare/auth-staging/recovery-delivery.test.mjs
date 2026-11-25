import {describe,it,expect,vi} from "vitest";
import {createAuth} from "./auth-core.mjs";
import {memoryStore} from "./memory-store.mjs";
import {sendRecovery,recoveryEnabled,recoveryForm} from "./recovery-delivery.mjs";
const origin="https://auth.test";
function setup(){const store=memoryStore(),auth=createAuth({store,secret:"synthetic-secret".repeat(4),allowedEmails:["test@example.test"]}),env={EMAIL:{send:vi.fn(async()=>{})},RECOVERY_DELIVERY_ENABLED:"true",RECOVERY_ORIGIN:origin,ALLOWED_ORIGINS:origin};const call=email=>sendRecovery({auth,store,env,email,ip:"192.0.2.1",origin,now:1000000});return {store,auth,env,call}}
describe("isolated recovery delivery",()=>{
 it("never exposes token or account existence in the HTTP response and rate limits",async()=>{
 const {auth,env,call}=setup();await auth.register("test@example.test","synthetic-password");
 expect(await call("missing@example.test")).toEqual({status:202,body:{ok:true}});
 for(let i=0;i<5;i++)expect(await call("test@example.test")).toEqual({status:202,body:{ok:true}});
 expect(env.EMAIL.send).toHaveBeenCalledTimes(3);
 expect(env.EMAIL.send.mock.calls[0][0].text).toMatch(/\/auth\/recover\/form#token=[A-Za-z0-9_-]{43}/);
 });
 it("invalidates a token if delivery fails",async()=>{
 const {auth,env,call}=setup();await auth.register("test@example.test","synthetic-password");
 env.EMAIL.send.mockRejectedValueOnce(Error("synthetic failure"));
 expect(await call("test@example.test")).toEqual({status:202,body:{ok:true}});
 const token=env.EMAIL.send.mock.calls[0][0].text.match(/#token=([A-Za-z0-9_-]{43})/)[1];
 expect((await auth.completeRecovery(token,"synthetic-new-password")).ok).toBe(false);
 });
 it("requires an explicitly enabled isolated origin; form never embeds recovery token",async()=>{
 const {env}=setup();expect(recoveryEnabled({...env,RECOVERY_DELIVERY_ENABLED:"false"},origin)).toBe(false);expect(recoveryEnabled({...env,RECOVERY_ORIGIN:"https://streammonitor.site",ALLOWED_ORIGINS:"https://streammonitor.site"},"https://streammonitor.site")).toBe(false);
 const response=recoveryForm();expect(response.headers.get("cache-control")).toContain("no-store");expect(await response.text()).toContain("location.hash");
 });
});
