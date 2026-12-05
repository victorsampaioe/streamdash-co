import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi} from "@/lib/backend/cloudflare-client";
import type {Page,StatusSettings,PageSettings} from "@/lib/page-settings-types";
export const pageSettingsReadOnly=true;
async function load(){if(!backendConfig.apiBase)throw Error("Backend indisponível.");const r=await cloudflareApi<PageSettings&{mode:string}>(backendConfig.apiBase,"/v1/page/settings");if(r.mode!=="STAGING_READ_ONLY"||!Array.isArray(r.servers))throw Error("Configurações indisponíveis.");return r;}
export async function loadPage(){return (await load()).page;}
export async function loadServers(){return (await load()).servers;}
export async function loadStatus(){return (await load()).status;}
function unavailable():never{throw Error("Edição da página ainda em migração.");}
export async function savePage(_payload:Page){unavailable();}
export async function saveStatus(_payload:Omit<StatusSettings,"owner_id">){unavailable();}
export async function updatePublicServer(_id:string,_patch:Record<string,unknown>){unavailable();}
export async function togglePublicServers(_ids:string[],_value:boolean){unavailable();}
