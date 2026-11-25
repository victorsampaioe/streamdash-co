import {backendConfig} from "./mode";
import {cloudflareApi,CloudflareApiError} from "./cloudflare-client";
type App={app_id:string;name:string;module:string|null;sale_price_cents:number|null;is_active:number;updated_at_ms:number};
type Order={request_id:string;app_name:string;sale_price_cents:number|null;status:string;created_at_ms:number;updated_at_ms:number};
type Catalog={ok:boolean;mode:string;items:App[];orders?:Order[]};
const number=(n:unknown)=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0;
const price=(n:unknown)=>n===null||number(n);
export const money=(n:number|null)=>n!==null&&n>0?new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(n/100):"Preço não definido";
export async function fetchActivationCatalog(admin=false){
 if(!backendConfig.apiBase)throw Error("Backend unavailable");
 const a=await cloudflareApi<Catalog>(backendConfig.apiBase,admin?"/v1/admin/activation-catalog":"/v1/activation-catalog");
 if(a.ok!==true||a.mode!=="STAGING_READ_ONLY"||!Array.isArray(a.items)||a.items.length>1000||a.items.some(r=>typeof r.app_id!=="string"||typeof r.name!=="string"||(r.module!==null&&typeof r.module!=="string")||!price(r.sale_price_cents)||![0,1].includes(r.is_active)||!number(r.updated_at_ms))||(!admin&&(!Array.isArray(a.orders)||a.orders.some(r=>typeof r.request_id!=="string"||typeof r.app_name!=="string"||typeof r.status!=="string"||!price(r.sale_price_cents)||!number(r.created_at_ms)||!number(r.updated_at_ms)))))throw new CloudflareApiError(502,"invalid_activation_catalog");
 return a;
}
