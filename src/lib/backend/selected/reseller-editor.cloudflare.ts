import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi,fetchCloudflareSession} from "@/lib/backend/cloudflare-client";
import type {HelpForm,HelpAccount,SiteForm,StatusSettings,PublicServer} from "./reseller-editor";
export const resellerEditorPilot=true;
function base(){if(!backendConfig.apiBase)throw Error("Backend indisponível.");return backendConfig.apiBase;}
async function load<T>(kind:string){const r=await cloudflareApi<T&{ok:boolean}>(base(),"/v1/reseller-editor/"+kind);if(!r.ok)throw Error("Configuração indisponível.");return r;}
async function save(kind:string,body:Record<string,unknown>){const r=await cloudflareApi<{ok:boolean;mode:string}>(base(),"/v1/reseller-editor/"+kind,{method:"POST",body});if(!r.ok||r.mode!=="STAGING_PILOT")throw Error("Configuração não salva.");}
export async function loadHelpAccount(){return (await load<{account:HelpAccount}>("help")).account;}
export async function saveHelpAccount(account:HelpAccount,form:HelpForm,selected:string[]){const s=await fetchCloudflareSession(base());if(!s||s.user.id!==account.userId)throw Error("Sessão alterada.");await save("help",{settings:{...form,logo_url:form.logo_url||null,whatsapp:form.whatsapp||null,selected}});}
export async function loadSiteSettings(){return (await load<{settings:SiteForm|null}>("site")).settings;}
export async function saveSiteSettings(form:SiteForm){await save("site",{settings:form});}
export async function loadStatusSettings(){return (await load<{settings:StatusSettings|null}>("status")).settings;}
export async function saveStatusSettings(form:Omit<StatusSettings,"owner_id">){await save("status",{settings:form});}
export async function loadPublicServers(){return (await load<{rows:PublicServer[]}>("servers")).rows;}
export async function savePublicServers(ids:string[],patch:Record<string,unknown>){if(ids.length)await save("servers",{ids,patch});}
