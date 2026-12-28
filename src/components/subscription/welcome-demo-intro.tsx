import { useState, type ReactNode } from "react";
import { ArrowRight, CheckCircle2, Film, MessageCircle, QrCode, Smartphone } from "lucide-react";
import { formatBRL, MONTHLY_PRICE_CENTS } from "@/lib/payments";
import "./welcome-demo-intro.css";

const apps = [
  {name:"IBO Player",short:"IBO",logo:"https://eelbsrenwvjazertgdok.supabase.co/storage/v1/object/public/ativeapp/app-details1704893631925x176586575932592640_app_1785258747787.jpg"},
  {name:"BOB Player",short:"BOB",logo:"https://eelbsrenwvjazertgdok.supabase.co/storage/v1/object/public/ativeapp/app-details1704894163703x920138830586853900_app_1785276600409.jpg"},
  {name:"SmartOne",short:"S1",logo:"https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052735413x517835630117172740/SMARTONE%20IPTV.png"},
  {name:"9Xtream 4K",short:"9X",logo:"https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1747326312055x149432657602591700/logo%209xtream%204k%20player.png"},
];

export function WelcomeDemoIntro({activationHref, bannersHref, subscriptionHref, newAccount=false, showPlan=true, onPayPix, pixBusy=false}:{
  activationHref:string; bannersHref:string; subscriptionHref:string; newAccount?:boolean; showPlan?:boolean; onPayPix?:()=>void; pixBusy?:boolean;
}) {
  return <header className="sm-welcome-demo" data-testid="welcome-demo-intro">
    <div className="smwd-heading">
      <p className="smwd-status"><CheckCircle2 size={17}/> {newAccount?"Sua conta está pronta!":"Modo demonstração"}</p>
      <h1>{newAccount?"Bem-vindo ao":"Conheça o"} <span>Stream Monitor.</span></h1>
      <p>Consulte preços de apps e veja exemplos de banners antes de assinar.</p>
    </div>
    {showPlan&&<div className="smwd-plan" data-testid="welcome-pix-card">
      <div className="smwd-plan-copy"><p>Assinatura mensal</p><strong>{formatBRL(MONTHLY_PRICE_CENTS)}<small>/mês</small></strong></div>
      {onPayPix?<button type="button" className="smwd-pix-button" data-testid="welcome-pix-cta" onClick={onPayPix} disabled={pixBusy} aria-busy={pixBusy}><QrCode size={19}/>{pixBusy?"Gerando…":"Pagar com Pix"}</button>:<a className="smwd-pix-button" href={subscriptionHref} data-testid="welcome-pix-cta"><QrCode size={19}/> Assinar com Pix</a>}
      <p className="smwd-plan-note">Acesso por 30 dias. Liberação após o pagamento.</p>
    </div>}
    <div className="smwd-features">
      <a className="smwd-feature smwd-apps" href={activationHref} data-testid="welcome-demo-activation">
        <div className="smwd-feature-copy"><span className="smwd-icon"><Smartphone size={20}/></span><h2>Ative aplicativos</h2><p>Veja licenças e preços atualizados.</p><span className="smwd-action">Ver aplicativos <ArrowRight size={16}/></span></div>
        <div className="smwd-app-grid" aria-hidden="true">
          {apps.map(app=><div key={app.name} className="smwd-app-logo" title={app.name}><span>{app.short}</span><img src={app.logo} alt="" width={72} height={72} referrerPolicy="no-referrer" onError={e=>{e.currentTarget.style.display="none"}}/></div>)}
        </div>
      </a>
      <a className="smwd-feature smwd-banners" href={bannersHref} data-testid="welcome-demo-banners">
        <div className="smwd-feature-copy"><span className="smwd-icon"><Film size={20}/></span><h2>Vitrine de banners</h2><p>Artes de filmes, séries e esportes.</p><span className="smwd-action">Ver demonstração <ArrowRight size={16}/></span></div>
        <div className="smwd-posters" aria-hidden="true"><img src="/examples/demo-jogos-do-dia.jpg" alt="" className="smwd-poster-back" width={168} height={210}/><img src="/examples/vitrine-banner-lancamento-20261115.jpg" alt="" className="smwd-poster-front" width={168} height={210}/></div>
      </a>
    </div>
    
  </header>;
}

/** The optional contact form is not even mounted until the customer chooses it.
 * The demonstration and checkout are always independently accessible. */
export function WelcomeOptionalWhatsApp({renderConnection}:{renderConnection:(close:()=>void)=>ReactNode}){
  const [open,setOpen]=useState(false);
  return <section className="sm-welcome-demo smwd-whatsapp" aria-labelledby="welcome-optional-whatsapp" data-testid="welcome-optional-whatsapp">
    <div className="smwd-wa-row"><span className="smwd-wa-icon"><MessageCircle size={25}/></span><div className="smwd-wa-copy"><h2 id="welcome-optional-whatsapp">Ative apps pelo WhatsApp</h2><p>Se preferir, adicione seu número para consultar preços, solicitar ativações e gerar Pix pelo WhatsApp. É opcional: você também pode usar o painel.</p></div>
      <button className="smwd-wa-button" type="button" aria-expanded={open} aria-controls="welcome-whatsapp-form" onClick={()=>setOpen(v=>!v)}>{open?"Fechar":"Adicionar WhatsApp"}<ArrowRight size={16}/></button>
    </div>
    <div id="welcome-whatsapp-form" hidden={!open}>{open&&renderConnection(()=>setOpen(false))}</div>
  </section>;
}
