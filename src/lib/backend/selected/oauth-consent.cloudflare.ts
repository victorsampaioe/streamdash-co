// Authorization IDs issued by the former provider cannot be exchanged for native grants.
// Native consent is served by the isolated OAuth Worker, not this legacy callback.
export const nativeOAuth=true;
export async function hasConsentSession():Promise<boolean>{throw Error("Autorização anterior incompatível.");}
export async function readConsent(_id:string):Promise<null>{throw Error("Reinicie a conexão no novo emissor OAuth.");}
export async function decideConsent(_id:string,_approve:boolean):Promise<{data:null;error:{message:string}}>{return {data:null,error:{message:"Esta autorização pertence ao emissor anterior."}};}
