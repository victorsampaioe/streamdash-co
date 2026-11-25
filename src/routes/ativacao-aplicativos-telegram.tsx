import { createFileRoute } from "@tanstack/react-router";
import { ActivationSeo, activationSeoHead, type ActivationSeoPage } from "@/components/activation-seo";
const page: ActivationSeoPage = {
  "path": "/ativacao-aplicativos-telegram",
  "title": "Ativação de aplicativos pelo Telegram e Pix | Stream Monitor",
  "description": "Conheça o bot Stream Monitor para consultar e solicitar ativação de aplicativos via Telegram, com Pix e acompanhamento de pedidos. Para clientes ativos.",
  "heading": "Ativação de aplicativos pelo Telegram",
  "intro": "Clientes do Stream Monitor podem utilizar o bot da plataforma para solicitar ativações disponíveis e acompanhar o processamento sem depender de atendimento manual.",
  "sections": [
    [
      "Acesse o bot do Stream Monitor",
      "Abra o bot indicado nesta página e siga as instruções para vincular sua conta, se necessário. A ativação depende de uma assinatura paga vigente ou de créditos válidos de revenda."
    ],
    [
      "Selecione e confira os dados",
      "Escolha um aplicativo disponível no bot, confira o preço e informe o MAC exibido pelo reprodutor quando solicitado. Revise os dados antes de pagar o Pix gerado pelo sistema."
    ],
    [
      "Acompanhe a confirmação",
      "O pagamento e o resultado da ativação são etapas diferentes. Após o Pix ser confirmado, aguarde a resposta da solicitação. Se houver dúvida ou pedido em análise, consulte o painel e evite pagar duas vezes."
    ]
  ],
  "faq":[["Como encontro o bot oficial do Stream Monitor?","Use o botão Abrir Telegram nesta página para acessar o bot indicado pelo Stream Monitor."],["Posso conferir uma ativação pelo site depois de pagar no Telegram?","Consulte o histórico vinculado à sua conta. Se o pedido não aparecer ou estiver em análise, contate o suporte antes de gerar outro pagamento."]]
};
export const Route = createFileRoute("/ativacao-aplicativos-telegram")({head:()=>activationSeoHead(page),component:()=> <ActivationSeo page={page}/>});
