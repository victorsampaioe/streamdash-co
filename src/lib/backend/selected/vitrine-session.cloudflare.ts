import {backendConfig} from "@/lib/backend/mode";
import {CloudflareApiError,cloudflareApi,cloudflareForm,fetchCloudflareSession} from "@/lib/backend/cloudflare-client";
// Older football/basketball Workers still require legacy bearer tokens. Their
// shared entry stays fail-closed; native brand uploads use the new same-origin API.
export type VitrineSession={userId:string;email:string|null;headers:{authorization:string;apikey:string}};
export const VITRINE_UNAVAILABLE="Este recurso da Vitrine ainda não está disponível no novo backend. Nenhuma alteração foi feita.";
export async function vitrineSession():Promise<VitrineSession>{throw Error(VITRINE_UNAVAILABLE)}
function base(){if(!backendConfig.apiBase)throw new CloudflareApiError(503,"backend_unavailable");return backendConfig.apiBase}
export async function verifiedUserId():Promise<string>{const session=await fetchCloudflareSession(base());if(!session)throw Error("Sessão indisponível.");return session.user.id}
export async function saveOwnBrandLogo(ownerId:string,logo:string):Promise<void>{if(await verifiedUserId()!==ownerId)throw Error("Sessão inválida.");await cloudflareApi(base(),"/v1/vitrine/brand",{method:"POST",body:{logo_url:logo}})}
export async function uploadVitrineBrandLogo(file:File,ownerId:string):Promise<string>{if(await verifiedUserId()!==ownerId)throw Error("Sessão inválida.");const form=new FormData();form.set("image",file,file.name||"logo");const result=await cloudflareForm<{logo_url?:unknown}>(base(),"/v1/vitrine/brand/logo",form);if(typeof result.logo_url!=="string"||!result.logo_url.startsWith("https://"))throw Error("O armazenamento não confirmou a logo.");return result.logo_url}
