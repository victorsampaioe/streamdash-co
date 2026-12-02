import { createFileRoute } from "@tanstack/react-router";
import { ActivationSeo, activationSeoHead, type ActivationSeoPage } from "@/components/activation-seo";
const page: ActivationSeoPage = {
  "path": "/ativar-smartone",
  "title": "Ativar SmartOne IPTV com Pix: guia para revendedores | Stream Monitor",
  "description": "Confira a versão SmartOne IPTV, consulte o preço da licença e saiba como solicitar a ativação pelo painel Stream Monitor.",
  "heading": "Ativação do SmartOne IPTV",
  "intro": "Confira a licença SmartOne IPTV no catálogo do Stream Monitor antes de pagar. Este guia explica como evitar confusão entre versões e acompanhar o pedido.",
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
      "Consulte o preço no catálogo público. Entre na conta elegível do Stream Monitor, selecione SmartOne IPTV, informe os dados solicitados e revise o pedido antes de gerar o Pix. Acompanhe o status até a confirmação da licença."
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
      "Consulte o valor vigente no catálogo antes de confirmar o pedido."
    ]
  ]
};
export const Route = createFileRoute("/ativar-smartone")({ head: () => activationSeoHead(page), component: () => <ActivationSeo page={page} /> });
