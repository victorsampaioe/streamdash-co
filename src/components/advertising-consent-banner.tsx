import {useEffect,useState} from "react";
import {useRouterState} from "@tanstack/react-router";
import {readChoice,needsAnswer,onConsentChange,saveChoices} from "@/lib/consent";

const COPY={
  pt:{region:"Preferências de publicidade",title:"Sua privacidade importa",text:"Com sua autorização, podemos medir visitas, cadastros e assinaturas em anúncios do Facebook e Instagram. Sem autorização, o Meta Pixel fica desligado e você pode usar e criar sua conta normalmente.",deny:"Recusar publicidade",accept:"Aceitar medição de anúncios",policy:"Política de privacidade"},
  es:{region:"Preferencias de publicidad",title:"Tu privacidad importa",text:"Con tu autorización, podemos medir visitas, registros y suscripciones en anuncios de Facebook e Instagram. Sin autorización, el Meta Pixel queda desactivado y puedes usar el sitio y crear tu cuenta con normalidad.",deny:"Rechazar publicidad",accept:"Aceptar medición de anuncios",policy:"Política de privacidad (portugués)"},
  en:{region:"Advertising preferences",title:"Your privacy matters",text:"With your permission, we can measure visits, sign-ups and subscriptions from Facebook and Instagram ads. Without it, the Meta Pixel stays off and you can use the site and create your account normally.",deny:"Decline advertising",accept:"Accept ad measurement",policy:"Privacy policy (Portuguese)"},
} as const;

/** Explicit, non-blocking marketing choice. Signing up never depends on it. */
export function AdvertisingConsentBanner(){
  const pathname=useRouterState({select:state=>state.location.pathname});
  const t=COPY[/^\/es(\/|$)/.test(pathname)?"es":/^\/en(\/|$)/.test(pathname)?"en":"pt"];
  const [visible,setVisible]=useState(false);
  useEffect(()=>{
    let mounted=true;
    const refresh=()=>void needsAnswer(["advertising"]).then(answer=>{
      if(mounted)setVisible(answer && readChoice("advertising")===null);
    });
    refresh();
    const stop=onConsentChange(refresh);
    return ()=>{mounted=false;stop();};
  },[]);
  if(!visible)return null;
  return <aside role="region" aria-label={t.region}
    className="fixed bottom-3 left-3 right-3 z-[110] mx-auto max-w-2xl rounded-xl border border-blue-500/30 bg-slate-950/95 p-4 text-slate-100 shadow-2xl backdrop-blur-md">
    <p className="text-sm font-semibold">{t.title}</p>
    <p className="mt-1 text-xs leading-relaxed text-slate-300">
      {t.text}
    </p>
    <div className="mt-3 flex flex-wrap gap-2">
      <button type="button" onClick={()=>saveChoices({advertising:"denied"})}
        className="rounded-lg border border-slate-500 px-3 py-2 text-xs font-semibold hover:bg-slate-800">
        {t.deny}
      </button>
      <button type="button" onClick={()=>saveChoices({advertising:"granted"})}
        className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-500">
        {t.accept}
      </button>
      <a href="/privacidade" className="self-center text-xs underline text-slate-300">{t.policy}</a>
    </div>
  </aside>;
}
