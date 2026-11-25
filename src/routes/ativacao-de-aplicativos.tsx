import { createFileRoute } from "@tanstack/react-router";
import { ActivationSeo, activationSeoHead, type ActivationSeoPage } from "@/components/activation-seo";
const page: ActivationSeoPage = {
  "path": "/ativacao-de-aplicativos",
  "title": "Ativação de aplicativos com Pix | Stream Monitor",
  "description": "Ativação de aplicativos para clientes Stream Monitor: IBO Player, BOB Player, SmartOne IPTV, 9Xtream 4K Player e A Plus Player pelo site ou Telegram.",
  "heading": "Ative seus aplicativos com Pix pelo site ou Telegram",
  "intro": "Conheça a central de ativação de aplicativos do Stream Monitor. Consulte o catálogo de licenças para reprodutores de mídia e acompanhe o andamento dos seus pedidos.",
  "sections": [
    [
      "Aplicativos disponíveis",
      "IBO Player, BOB Player, SmartOne IPTV, 9Xtream 4K Player e A Plus Player são destaques da central. Consulte a disponibilidade e o preço atualizado no painel antes de solicitar uma licença."
    ],
    [
      "Como solicitar uma ativação",
      "Entre na sua conta, selecione o aplicativo, informe o MAC exibido no reprodutor, revise os dados e gere o Pix. Após a confirmação do pagamento, a solicitação é encaminhada ao fornecedor. Acompanhe o resultado pelo painel."
    ],
    [
      "Quem pode ativar aplicativos?",
      "A geração de Pix e a ativação são exclusivas de clientes com assinatura paga vigente ou créditos válidos de revenda. Você pode criar uma conta gratuita, confirmar o e-mail e conhecer os recursos e preços antes de assinar."
    ]
  ]
};
export const Route = createFileRoute("/ativacao-de-aplicativos")({head:()=>activationSeoHead(page),component:()=> <ActivationSeo page={page}/>});
