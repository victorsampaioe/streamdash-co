import type {OAuthClient,OAuthResult} from "@/lib/oauth-consent-contract";
export const legacyOAuthAvailable=false;
// Old authorization IDs belong to another issuer. Never approve, exchange,
// forward, or reinterpret them as native credentials.
const unavailable=async(_id:string):Promise<OAuthResult>=>({data:null,error:{message:"Autorização antiga indisponível no ambiente Cloudflare."}});
export async function hasOAuthSession(){return false;}
export function oauth():OAuthClient{return {getAuthorizationDetails:unavailable,approveAuthorization:unavailable,denyAuthorization:unavailable};}
