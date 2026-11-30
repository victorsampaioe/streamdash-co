import {backendConfig} from "@/lib/backend/mode";
export async function loadSpotlightBackground(theme:"blue"|"red"|"black"|"purple"):Promise<Blob|null>{
 if(!backendConfig.apiBase||!["blue","red","black","purple"].includes(theme))throw Error("Backend indisponível.");
 const res=await fetch(backendConfig.apiBase+"/v1/vitrine/background/spotlight-"+theme+"?image=1",{credentials:"same-origin",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(20000)});
 if(res.status===404)return null;
 if(!res.ok)throw Error("Falha ao carregar o fundo.");
 const blob=await res.blob();
 if(!["image/jpeg","image/png","image/webp"].includes(blob.type)||blob.size<32||blob.size>15*1024*1024)throw Error("Fundo inválido.");
 return blob;
}
