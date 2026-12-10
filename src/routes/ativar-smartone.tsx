import { createFileRoute } from "@tanstack/react-router";
import { ActivationSeo, activationSeoHead, type ActivationSeoPage } from "@/components/activation-seo";
const page: ActivationSeoPage = {
  "path": "/ativar-smartone",
  "title": "Ativar SmartOne IPTV por R$ 12,99 no Pix | Stream Monitor",
  "description": "Ative o SmartOne IPTV por apenas R$ 12,99 no Pix, com ativação pelo painel Stream Monitor. Confira a versão do aplicativo e acompanhe o pedido até a licença aparecer na TV.",
  "heading": "Ativação do SmartOne IPTV",
  "intro": "Ative o SmartOne IPTV por R$ 12,99 no Pix. Confira a licença no catálogo do Stream Monitor antes de pagar. Este guia explica como evitar confusão entre versões e acompanhar o pedido.",
  "sections": [
    [
      "SmartOne IPTV ou SmartOne Pro?",
      "Nomes semelhantes não identificam necessariamente a mesma licença. Compare o nome completo e o ícone exibidos na TV com o item do catálogo. Se o aplicativo instalado for outra versão, não compre a licença SmartOne IPTV por engano."
    ],
    [
      "Como conferir os dados do SmartOne",
      "Abra o aplicativo instalado e localize o identificador solicitado pela central. Confira os caracteres diretamente na tela; não use automaticamente o endereço MAC da etiqueta da TV ou de outro aplicativo. Se houver dúvida, procure o suporte antes de pagar."
    ],
    [
      "Solicitar a ativação pelo Pix",
      "A licença SmartOne IPTV sai por R$ 12,99 no Pix. Entre na conta elegível do Stream Monitor, selecione SmartOne IPTV, informe os dados solicitados e revise o pedido antes de gerar o Pix. Acompanhe o status até a confirmação da licença."
    ],
    [
      "Se a licença não aparecer na TV",
      "Confirme se o pedido foi concluído e se o identificador corresponde ao mesmo aplicativo. Reabra o aplicativo conforme as instruções dele. Se permanecer pendente, consulte o suporte com o número do pedido, sem gerar outro Pix."
    ]
  ],
  "faq": [
    [
      "SmartOne inclui canais?",
      "Não. A licença do reprodutor não inclui conteúdo."
    ],
    [
      "O preço do SmartOne é fixo?",
      "Hoje a licença SmartOne IPTV custa R$ 12,99 no Pix. O valor vigente sempre aparece no catálogo antes de você confirmar o pedido."
    ]
  ]
};
export const Route = createFileRoute("/ativar-smartone")({ head: () => activationSeoHead(page), component: () => <ActivationSeo page={page} /> });
