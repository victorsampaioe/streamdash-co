import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi} from "@/lib/backend/cloudflare-client";
import type {HelpForm,HelpAccount} from "@/lib/help-settings-contract";
export const helpSettingsReadOnly=true;
export async function loadHelpSettings():Promise<HelpAccount>{
 if(!backendConfig.apiBase)throw Error("Backend indisponível.");
 const r=await cloudflareApi<{ok:boolean;mode:string;account:HelpAccount}>(backendConfig.apiBase,"/v1/help/settings");
 if(r.ok!==true||r.mode!=="STAGING_READ_ONLY"||!r.account||!Array.isArray(r.account.servers)||!Array.isArray(r.account.selected))throw Error("Configurações indisponíveis.");
 return r.account;
}
export async function saveHelpSettings(_account:HelpAccount,_form:HelpForm,_selected:string[],_slug:string,_name:string):Promise<void>{throw Error("Edição da Central ainda em migração.");}
