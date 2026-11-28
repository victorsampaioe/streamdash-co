// Native Cloudflare staging is read-only; never open a production payment from it.
export async function annualApi<T>(path:string,_body?:unknown):Promise<T>{
 if(path==="ready")return {ready:false,entitled:false,amountCents:15000,monthlyPerActiveCents:200} as T;
 if(path==="orders")return {items:[]} as T;
 throw Error("Compras disponíveis somente no site principal.");
}
