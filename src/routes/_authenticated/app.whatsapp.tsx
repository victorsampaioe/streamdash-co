import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { PremiumGate } from "@/components/subscription/premium-gate";
import {useSubscription} from "@/hooks/use-subscription";
import {WhatsAppConversion} from "@/components/subscription/whatsapp-conversion";
import { WhatsAppAlertsCard } from "@/components/alerts/whatsapp-alerts-card";

export const Route = createFileRoute("/_authenticated/app/whatsapp")({
  head: () => ({ meta: [{ title: "WhatsApp | Stream Monitor" }] }),
  component: WhatsAppPage,
});

function WhatsAppPage() {
  const {data,isLoading,isError}=useSubscription();
  const navigate=useNavigate();
  if(isLoading)return <p>Carregando...</p>;
  if(!isError&&data?.isActive===false)return <WhatsAppConversion onSkip={()=>{try{sessionStorage.setItem("sm:skip-whatsapp:"+String(data.profile?.id||""),"1");}catch{/* optional */}void navigate({to:"/app",replace:true});}}/>;
  return (
    <div className="space-y-6 sm:space-y-8 max-w-5xl w-full">
      <div data-section="Comunicação" className="sm-section-hero">
        <h1 className="text-3xl font-bold tracking-tight">WhatsApp</h1>
        <p className="text-sm text-muted-foreground">
          Escolha o que você quer receber no seu WhatsApp: quedas dos servidores, lembretes da assinatura, ativações de aplicativos e as artes do dia com a sua marca.
        </p>
      </div>
      <PremiumGate title="WhatsApp é exclusivo para assinantes">
        <WhatsAppAlertsCard />
      </PremiumGate>
    </div>
  );
}
