import { cloudflareApi, CloudflareApiError } from "./cloudflare-client";

export type NativeSubscription = { subscription_id:string; plan:string; status:string; started_at:string; expires_at:string; cancelled_at:string|null };
export type NativePayment = { payment_id:string; status:string; amount_cents:number; paid_at:string|null };
export type NativeAccountSnapshot = {
  mode:"STAGING_READ_ONLY";
  profile:{user_id:string; username:string|null; display_name:string|null; credits:number|null; imported_at:string};
  roles_snapshot:string[];
  wallet_credits:number|null;
  subscriptions:NativeSubscription[];
  active_subscriptions_snapshot:NativeSubscription[];
  payments:NativePayment[];
};
const string=(x:unknown):x is string=>typeof x==="string"&&x.length>0;
const nullableString=(x:unknown)=>x===null||typeof x==="string";
const date=(x:unknown)=>string(x)&&Number.isFinite(Date.parse(x));
const credits=(x:unknown)=>x===null||(typeof x==="number"&&Number.isSafeInteger(x)&&x>=0);
const subscription=(s:NativeSubscription)=>s&&string(s.subscription_id)&&string(s.plan)&&string(s.status)&&date(s.started_at)&&date(s.expires_at)&&(s.cancelled_at===null||date(s.cancelled_at));
const payment=(p:NativePayment)=>p&&string(p.payment_id)&&string(p.status)&&typeof p.amount_cents==="number"&&Number.isSafeInteger(p.amount_cents)&&p.amount_cents>=0&&(p.paid_at===null||date(p.paid_at));
/** Read only. A financial snapshot must NEVER authorize charges, credits or premium mutations. */
export async function fetchNativeAccountSnapshot(base:string, fetchImpl:typeof fetch=fetch):Promise<NativeAccountSnapshot>{
 const payload=await cloudflareApi<NativeAccountSnapshot & {account?:NativeAccountSnapshot}>(base,"/v1/account",{},fetchImpl);
 const a=payload.account??payload;
 if(a.mode!=="STAGING_READ_ONLY"||!a.profile||!string(a.profile.user_id)||!nullableString(a.profile.display_name)||!nullableString(a.profile.username)||
    !credits(a.wallet_credits)||!credits(a.profile.credits)||!Array.isArray(a.roles_snapshot)||!a.roles_snapshot.every(string)||
    !Array.isArray(a.subscriptions)||!a.subscriptions.every(subscription)||!Array.isArray(a.active_subscriptions_snapshot)||!a.active_subscriptions_snapshot.every(subscription)||
    !Array.isArray(a.payments)||!a.payments.every(payment))throw new CloudflareApiError(502,"invalid_account_snapshot");
 return a;
}
