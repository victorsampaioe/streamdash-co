// The vitrine Workers still authenticate with legacy bearer tokens; no trusted
// Cloudflare-session contract exists for them yet, so every call fails closed
// with an explicit message instead of simulating generation or uploads.
export type VitrineSession={userId:string;email:string|null;headers:{authorization:string;apikey:string}};
export const VITRINE_UNAVAILABLE="Este recurso da Vitrine ainda não está disponível no novo backend. Nenhuma alteração foi feita.";
export async function vitrineSession():Promise<VitrineSession>{throw Error(VITRINE_UNAVAILABLE)}
export async function verifiedUserId():Promise<string>{throw Error(VITRINE_UNAVAILABLE)}
export async function saveOwnBrandLogo(_ownerId:string,_logo:string):Promise<void>{throw Error(VITRINE_UNAVAILABLE)}
