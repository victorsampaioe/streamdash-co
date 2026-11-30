import {supabase} from "@/integrations/supabase/client";
export async function loadSpotlightBackground(theme:"blue"|"red"|"black"|"purple"):Promise<Blob|null>{
 const {data:{session},error}=await supabase.auth.getSession();const apikey=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
 if(error||!session?.access_token||!apikey)throw Error("Sessão indisponível. Entre novamente.");
 const res=await fetch("https://streammonitor-spotlight-backgrounds-lab.victorsampaio133.workers.dev/"+theme,{headers:{authorization:"Bearer "+session.access_token,apikey},signal:AbortSignal.timeout(20000)});
 if(res.status===404)return null;if(!res.ok)throw Error("Falha ao carregar o fundo.");return res.blob();
}
