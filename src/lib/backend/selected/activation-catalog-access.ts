import {supabase} from "@/integrations/supabase/client";
export type ActivationApp={name:string;module:string|null;logoUrl:string|null;priceCents:number};
// The dashboard is authenticated: use the same priced catalogue as real checkout.
// Public landing pages retain their isolated read-only endpoint.
export async function loadDashboardCatalog():Promise<ActivationApp[]>{
 const {data:{session}}=await supabase.auth.getSession();
 const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
 if(!session?.access_token||!key)throw Error("Entre novamente.");
 const response=await fetch("https://streammonitor-app-activations.victorsampaio133.workers.dev/v1/catalog",{headers:{Authorization:"Bearer "+session.access_token,"x-sm-public-key":key,Accept:"application/json"},cache:"no-store",signal:AbortSignal.timeout(30000)});
 if(!response.ok)throw Error("Catálogo indisponível");
 const data=await response.json();
 if(!Array.isArray(data.items)||data.items.length>300||data.items.some((a:ActivationApp)=>!a||typeof a.name!=="string"||!Number.isSafeInteger(a.priceCents)||a.priceCents<100))throw Error("Catálogo indisponível");
 return data.items.map((a:ActivationApp)=>({name:a.name,module:a.module??null,logoUrl:a.logoUrl??null,priceCents:a.priceCents}));
}
export type DemoAccess={allowed:boolean;kind:string;trialRemaining?:number;trialLimit?:number;expiresAt:string|null};
export async function demoAccess():Promise<DemoAccess>{
 const {data:{session}}=await supabase.auth.getSession();
 const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
 if(!session?.access_token||!key)throw Error("Entre novamente.");
 const r=await fetch("https://pagamentos.streammonitor.site/v1/pix/access",{headers:{Authorization:"Bearer "+session.access_token,"x-sm-public-key":key},cache:"no-store"});
 if(!r.ok)throw Error("Não foi possível verificar o teste.");
 return r.json();
}
