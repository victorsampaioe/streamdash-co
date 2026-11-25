import {cloudflareApi,CloudflareApiError,fetchCloudflareSession} from "./cloudflare-client";
import {fetchNativeAccountSnapshot,type NativeAccountSnapshot} from "./native-account-snapshot";
const states=["admin","reseller_credits","subscription_active","referral_verification_required","inactive","unknown"] as const;
type State=typeof states[number];
type Access={ok:boolean;mode:string;authoritative:boolean;state:State;expires_at?:string};
export function projectSubscriptionView(a:NativeAccountSnapshot,session:{user:{id:string;email:string|null};roles:string[]},access:Access,now=Date.now()){
 if(access.ok!==true||access.mode!=="STAGING_READ_ONLY"||access.authoritative!==false||!states.includes(access.state)||a.profile.user_id!==session.user.id)throw new CloudflareApiError(502,"invalid_access_snapshot");
 if(access.state==="unknown"||access.state==="referral_verification_required")throw new CloudflareApiError(503,"entitlement_unverified");
 if(a.subscriptions.length>1)throw new CloudflareApiError(503,"ambiguous_subscription");
 const roles=session.roles;
 if(access.state==="admin"&&!roles.includes("admin"))throw new CloudflareApiError(502,"role_mismatch");
 if(access.state==="reseller_credits"&&!(a.wallet_credits!==null&&a.wallet_credits>0))throw new CloudflareApiError(502,"wallet_mismatch");
 const s=a.subscriptions[0];
 const expires=s?Date.parse(s.expires_at):NaN;
 if(access.state==="subscription_active"&&(!s||s.status!=="active"||s.plan==="trial"||expires<=now||Date.parse(access.expires_at??"")!==expires))throw new CloudflareApiError(502,"subscription_mismatch");
 const isActive=["admin","reseller_credits","subscription_active"].includes(access.state);
 const daysRemaining=s?Math.max(0,Math.ceil((expires-now)/86400000)):0;
 const role=roles.includes("admin")?"admin":roles.find(r=>r==="reseller"||r==="sub_reseller")??roles[0]??null;
 return {subscription:s?{id:s.subscription_id,user_id:session.user.id,plan:s.plan,status:s.status,started_at:s.started_at,expires_at:s.expires_at,cancelled_at:s.cancelled_at}:null,
 daysRemaining,isActive,isExpired:!isActive,isTrial:false,isExpiringSoon:isActive&&!!s&&daysRemaining<=7,
 parentId:null,ownerId:null,profile:{id:session.user.id,email:session.user.email,phone:null,full_name:a.profile.display_name,is_reseller:roles.includes("reseller")||roles.includes("sub_reseller")||a.wallet_credits!==null,credits:a.wallet_credits,role,created_at:null,signup_bonus_days:null},authoritative:false as const,
 // The null fields are unavailable, not empty production records.
 incompleteFields:["parentId","ownerId","phone","created_at","signup_bonus_days"] as const};
}
export async function fetchNativeSubscriptionAccess(base:string,fetchImpl:typeof fetch=fetch){
 const s=await fetchCloudflareSession(base,fetchImpl);
 if(!s)throw new CloudflareApiError(401,"authentication_required");
 const [a,access]=await Promise.all([fetchNativeAccountSnapshot(base,fetchImpl),cloudflareApi<Access>(base,"/v1/account/access",{},fetchImpl)]);
 return projectSubscriptionView(a,s,access);
}
