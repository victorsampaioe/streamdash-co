import { createFileRoute } from "@tanstack/react-router";
import { ActivationSeo, activationSeoHead, type ActivationSeoPage } from "@/components/activation-seo";
const page: ActivationSeoPage = {
  "path": "/ativar-ibo-smarters",
  "title": "Ativação IBO Smarters: confira a versão e o MAC | Stream Monitor",
  "description": "Compare IBO Smarters e IBO Smarters Player, confira o identificador do dispositivo e consulte a licença no Stream Monitor.",
  "heading": "Como ativar IBO Smarters e IBO Smarters Player",
  "intro": "O catálogo do Stream Monitor contém IBO Smarters e IBO Smarters Player como itens separados. Antes de comprar a licença, confirme a versão instalada na TV do cliente.",
  "sections": [
    [
      "Qual IBO Smarters selecionar?",
      "Na tela do aplicativo, confira o nome completo e o ícone. IBO Smarters, IBO Smarters Player e IBO Player aparecem como produtos distintos. Não use a semelhança dos nomes para concluir que as licenças são compatíveis."
    ],
    [
      "Checklist para atendimento de revenda",
      "Peça ao cliente uma foto do nome e do identificador exibido no próprio aplicativo. Confirme qual TV será ativada, selecione o item correspondente no catálogo e confira o valor atual. Não solicite senhas de conteúdo para comprar a licença."
    ],
    [
      "Preço e pagamento da licença",
      "O catálogo público informa os valores disponíveis sem exigir cadastro. Entre em uma conta elegível, escolha a versão exata, confira os dados e gere o Pix da licença. Os preços podem mudar; consulte o valor antes da compra."
    ],
    [
      "Pedido confirmado, mas aplicativo ainda não liberado",
      "Verifique o status da ativação no painel. Caso a solicitação esteja concluída, confira novamente a versão e o identificador do dispositivo. Se persistir a dúvida, procure o suporte com a referência do pedido antes de realizar outro pagamento."
    ]
  ],
  "faq": [
    [
      "IBO Smarters e IBO Player são a mesma licença?",
      "Não presuma compatibilidade. O catálogo possui itens separados; confirme qual corresponde à instalação."
    ],
    [
      "A licença inclui acesso a canais?",
      "Não. A ativação é da licença do reprodutor, não de uma assinatura de conteúdo."
    ]
  ]
};
export const Route = createFileRoute("/ativar-ibo-smarters")({ head: () => activationSeoHead(page), component: () => <ActivationSeo page={page} /> });
