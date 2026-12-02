import { createFileRoute } from "@tanstack/react-router";
import { ActivationSeo, activationSeoHead, type ActivationSeoPage } from "@/components/activation-seo";
const page: ActivationSeoPage = {
  "path": "/ativar-fusion-pro-player",
  "title": "Ativação Fusion Pro Player pelo Pix | Stream Monitor",
  "description": "Guia para revendedores: consulte a licença do Fusion Pro Player, confira o aplicativo correto e acompanhe o pedido de ativação.",
  "heading": "Como ativar Fusion Pro Player",
  "intro": "Revendedores podem consultar a licença do Fusion Pro Player no catálogo público do Stream Monitor e solicitar a ativação pela conta elegível.",
  "sections": [
    [
      "Identifique o Fusion Pro Player instalado",
      "Confira o nome completo e o ícone na tela do dispositivo. Não substitua Fusion Pro Player por outro aplicativo apenas porque os nomes são semelhantes."
    ],
    [
      "Licença individual ou oferta anual para vários aplicativos?",
      "A central de ativação individual apresenta o preço por licença. Caso tenha interesse em uma oferta anual vinculada a DNS, consulte separadamente as condições disponíveis no painel. Não confunda uma licença individual com um contrato anual de revenda."
    ],
    [
      "Antes de gerar o Pix",
      "Confirme o identificador solicitado pelo pedido, a TV que será atendida e o preço vigente. Se o cliente tiver vários aparelhos, registre qual deles corresponde à solicitação. Não presuma transferência de licença entre dispositivos."
    ],
    [
      "Após pagar a licença",
      "Acompanhe Minhas ativações até a confirmação do pedido. Pagamento aprovado e ativação concluída são estados diferentes; não faça uma segunda compra enquanto o pedido estiver pendente."
    ]
  ],
  "faq": [
    [
      "Posso consultar o preço sem conta?",
      "Sim, o catálogo público permite consultar valores; solicitar uma licença exige acesso elegível."
    ],
    [
      "O Fusion Pro Player fornece conteúdo?",
      "A licença oferecida nesta central não inclui canais, filmes, séries ou listas."
    ]
  ]
};
export const Route = createFileRoute("/ativar-fusion-pro-player")({ head: () => activationSeoHead(page), component: () => <ActivationSeo page={page} /> });
