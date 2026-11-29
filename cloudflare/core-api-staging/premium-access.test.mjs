import {describe,it,expect} from "vitest";
import {projectPremiumAccess} from "./access-read.mjs";
const now=Date.parse("2026-11-29T00:00:00Z"),expires_at="2026-12-29T00:00:00Z";
describe("native premium vitrine entitlement",()=>{
 const state=(roles=[],credits=0,subscriptions=[])=>projectPremiumAccess({roles,credits,subscriptions},now).state;
 it("permits only valid paid plans and administrators",()=>{
 expect(state(["admin"])).toBe("admin");
 for(const plan of ["monthly","yearly","basic","reseller"])expect(state([],0,[{plan,status:"active",expires_at}])).toBe("subscription_active");
 for(const plan of ["trial","other"])expect(state([],0,[{plan,status:"active",expires_at}])).toBe("inactive");
 expect(state([],0,[{plan:"monthly",status:"trial",expires_at}])).toBe("inactive");
 expect(state([],0,[{plan:"monthly",status:"active",expires_at:"2026-11-28T00:00:00Z"}])).toBe("inactive");
 });
 it("requires role and positive balance for reseller access",()=>{
 expect(state(["reseller"],1)).toBe("reseller_credits");
 expect(state(["sub_reseller"],1)).toBe("reseller_credits");
 expect(state(["customer"],1)).toBe("inactive");
 expect(state(["reseller"],0)).toBe("inactive");
 });
 it("fails closed on duplicate subscriptions and invalid credit state",()=>{
 expect(state([],0,[{},{}])).toBe("unknown");
 expect(state([], -1)).toBe("unknown");
 });
});
