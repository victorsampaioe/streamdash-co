import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi} from "@/lib/backend/cloudflare-client";
export async function loadTelegramConfiguration(){
 if(!backendConfig.apiBase)throw Error("Backend unavailable");
 const r=await cloudflareApi<{ok:boolean;registered:boolean;valid:boolean}>(backendConfig.apiBase,"/v1/telegram-configuration");
 if(r.ok!==true||typeof r.registered!=="boolean"||typeof r.valid!=="boolean"||(r.valid&&!r.registered))throw Error("Telegram configuration unavailable");
 return {registered:r.registered,valid:r.valid};
}
