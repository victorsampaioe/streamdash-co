import {backendConfig} from "@/lib/backend/mode";
import {CloudflareApiError} from "@/lib/backend/cloudflare-client";
import {fetchActivationCatalog} from "@/lib/backend/native-activation-catalog";
export type ActivationApp={name:string;module:string|null;logoUrl:string|null;priceCents:number};
export type DemoAccess={allowed:boolean;kind:string;trialRemaining?:number;trialLimit?:number;expiresAt:string|null};
type NativeItem={name:string;module:string|null;sale_price_cents:number|null;is_active:number};
/** Projects the session-scoped native catalog onto the dashboard shape: only sellable (active, priced) rows. */
export function projectDashboardCatalog(items:NativeItem[]):ActivationApp[]{
 return items.filter(a=>a.is_active===1&&a.sale_price_cents!==null&&a.sale_price_cents>=100)
  .map(a=>({name:a.name,module:a.module,logoUrl:null,priceCents:a.sale_price_cents as number}));
}
export async function loadDashboardCatalog():Promise<ActivationApp[]>{
 return projectDashboardCatalog((await fetchActivationCatalog(false)).items);
}
// No native, authoritative trial/payment entitlement exists yet: fail closed so no demo or charge is unlocked.
export async function demoAccess():Promise<DemoAccess>{
 if(!backendConfig.apiBase)throw new CloudflareApiError(503,"backend_unavailable");
 throw new CloudflareApiError(503,"activation_entitlement_not_migrated");
}
