import React from "react";
import {createRoot} from "react-dom/client";
import {WelcomeDemoIntro,WelcomeOptionalWhatsApp} from "../src/components/subscription/welcome-demo-intro";
createRoot(document.getElementById("root")!).render(<>
  <WelcomeDemoIntro newAccount activationHref="#ativacao" bannersHref="#vitrines" subscriptionHref="#assinatura" onPayPix={()=>{const output=document.getElementById("fixture-pix-status");if(output)output.textContent="Pix solicitado (teste sem cobrança)";}}/>
  <WelcomeOptionalWhatsApp renderConnection={close=><div className="test-form" data-testid="connection-fixture"><label htmlFor="fixture-phone">WhatsApp</label><input id="fixture-phone" type="tel"/><button onClick={close}>Agora não</button></div>}/>
  <section className="test-detail" id="ativacao">Catálogo de ativação</section><section className="test-detail" id="vitrines">Demonstração de banners</section><section className="test-detail" id="assinatura">Plano mensal <output id="fixture-pix-status"/></section>
</>);