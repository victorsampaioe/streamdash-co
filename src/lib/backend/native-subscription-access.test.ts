import {describe,it,expect} from "vitest";
import {projectSubscriptionView} from "./native-subscription-access";
import type {NativeAccountSnapshot} from "./native-account-snapshot";
const now=Date.parse("2026-11-25T10:00:00Z"),start="2026-11-01T00:00:00Z",end="2026-12-01T00:00:00Z";
const account:NativeAccountSnapshot={mode:"STAGING_READ_ONLY",profile:{user_id:"test",username:null,display_name:"Test",credits:0,imported_at:start},roles_snapshot:["customer"],wallet_credits:null,subscriptions:[{subscription_id:"sub",plan:"monthly",status:"active",started_at:start,expires_at:end,cancelled_at:null}],active_subscriptions_snapshot:[],payments:[]};
const session={user:{id:"test",email:null},roles:["customer"]};
const access={ok:true,mode:"STAGING_READ_ONLY",authoritative:false,state:"subscription_active" as const,expires_at:end};
describe("read-only subscription access",()=>{
 it("projects matching paid entitlement without inventing missing profile fields",()=>{const v=projectSubscriptionView(account,session,access,now);expect(v.isActive).toBe(true);expect(v.authoritative).toBe(false);expect(v.profile.created_at).toBeNull();expect(v.profile.credits).toBeNull()});
 it("rejects mismatched accounts and dates",()=>{expect(()=>projectSubscriptionView(account,{...session,user:{id:"other",email:null}},access,now)).toThrow();expect(()=>projectSubscriptionView(account,session,{...access,expires_at:start},now)).toThrow()});
 it("does not grant an unverified referral or admin access",()=>{expect(()=>projectSubscriptionView(account,session,{...access,state:"referral_verification_required"},now)).toThrow();expect(()=>projectSubscriptionView(account,session,{...access,state:"admin"},now)).toThrow()});
});
