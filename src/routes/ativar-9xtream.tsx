import { createFileRoute } from "@tanstack/react-router";
import { ActivationSeo, activationSeoHead, type ActivationSeoPage } from "@/components/activation-seo";
const page: ActivationSeoPage = {
  "path": "/ativar-9xtream",
  "title": "Ativação 9Xtream 4K Player pelo Pix | Stream Monitor",
  "description": "Saiba como conferir o 9Xtream 4K Player, consultar o valor da licença e acompanhar a ativação pelo Stream Monitor.",
  "heading": "Ativação do 9Xtream 4K Player",
  "intro": "Este guia ajuda revendedores a solicitar a licença do 9Xtream 4K Player e organizar pedidos de ativação por dispositivo, sem confundir o nome com outros reprodutores.",
  "sections": [
    [
      "Identifique o 9Xtream 4K Player",
      "Confirme o nome completo na tela do aplicativo, não apenas a referência a 4K na loja da TV. Outros reprodutores podem usar nomes semelhantes. Compare com o catálogo antes de comprar."
    ],
    [
      "Confira o dispositivo antes de solicitar a licença",
      "Se o cliente tiver mais de uma TV, registre qual delas receberá a ativação. Copie o identificador do aplicativo correto e revise os dados com o cliente. Não suponha que a licença possa ser transferida entre dispositivos."
    ],
    [
      "Consulte o preço e pague pelo Pix",
      "Na central pública, encontre 9Xtream 4K Player. Entre na conta elegível, selecione o item e confirme os dados solicitados. O preço exibido no momento da compra é o valor da licença."
    ],
    [
      "Qualidade de imagem e licença",
      "A ativação do reprodutor não garante resolução 4K, qualidade de transmissão ou acesso a conteúdo. Esses fatores dependem do dispositivo, da conexão e da mídia usada legalmente pelo cliente."
    ]
  ],
  "faq": [
    [
      "9Xtream 4K funciona em qualquer TV?",
      "Confira a disponibilidade do aplicativo na loja e no modelo do dispositivo antes de comprar."
    ],
    [
      "Onde acompanho a ativação?",
      "Use o histórico de pedidos da conta Stream Monitor."
    ]
  ]
};
export const Route = createFileRoute("/ativar-9xtream")({ head: () => activationSeoHead(page), component: () => <ActivationSeo page={page} /> });
