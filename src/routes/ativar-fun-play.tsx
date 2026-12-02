import { createFileRoute } from "@tanstack/react-router";
import { ActivationSeo, activationSeoHead, type ActivationSeoPage } from "@/components/activation-seo";
const page: ActivationSeoPage = {
  "path": "/ativar-fun-play",
  "title": "Ativação Fun Play e Fun Play Pro com Pix | Stream Monitor",
  "description": "Compare Fun Play e Fun Play Pro no catálogo e veja como solicitar a licença correta pelo Pix para seus clientes.",
  "heading": "Ativação de Fun Play e Fun Play Pro",
  "intro": "Fun Play e Fun Play Pro podem aparecer como itens distintos na central de licenças. Este guia ajuda a escolher o produto correspondente ao aplicativo instalado.",
  "sections": [
    [
      "Fun Play ou Fun Play Pro: qual selecionar?",
      "Leia o nome completo exibido na tela do aplicativo e confira o ícone. Se o catálogo oferecer as duas versões, escolha apenas aquela que corresponde à instalação do cliente; preços iguais não tornam as licenças intercambiáveis."
    ],
    [
      "Identificador e tipo de ativação",
      "Siga o campo solicitado no pedido da versão escolhida. Se for MAC, copie o que aparece no aplicativo. Se a central indicar código, use o fluxo correspondente. Não substitua um identificador por outro."
    ],
    [
      "Compra de licença e acompanhamento",
      "Confira o valor público, entre na conta elegível e gere o Pix da licença escolhida. Registre a versão e o dispositivo no seu controle de revenda; consulte o resultado no painel antes de informar ao cliente que foi concluído."
    ],
    [
      "Evite uma segunda cobrança",
      "Se a solicitação estiver em processamento, não repita o pagamento. Verifique a confirmação e peça ajuda pelo suporte se necessário."
    ]
  ],
  "faq": [
    [
      "As duas versões têm a mesma licença?",
      "Não presuma. Confira o produto correspondente ao aplicativo instalado."
    ],
    [
      "Posso consultar preços sem cadastro?",
      "Sim, no catálogo público. O pedido exige acesso elegível."
    ]
  ]
};
export const Route = createFileRoute("/ativar-fun-play")({ head: () => activationSeoHead(page), component: () => <ActivationSeo page={page} /> });
