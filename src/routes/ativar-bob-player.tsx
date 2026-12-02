import { createFileRoute } from "@tanstack/react-router";
import { ActivationSeo, activationSeoHead, type ActivationSeoPage } from "@/components/activation-seo";
const page: ActivationSeoPage = {
  "path": "/ativar-bob-player",
  "title": "Ativar BOB Player com Pix pelo MAC | Stream Monitor",
  "description": "Guia de ativação do BOB Player: confira o aplicativo, o MAC correto e o preço da licença antes de solicitar o Pix.",
  "heading": "Ativação do BOB Player",
  "intro": "O painel Stream Monitor reúne solicitações de licenças para revendedores. Confira o BOB Player disponível e evite confundir versões antes de iniciar o pedido.",
  "sections": [
    [
      "BOB Player e BOB Pro não são o mesmo item",
      "Compare a versão instalada com o nome e o ícone no catálogo. Se o cliente enviar uma foto, peça que mostre a identificação do aplicativo e o MAC exibido nele. Não escolha BOB Pro apenas pela semelhança do nome."
    ],
    [
      "Checklist do MAC do BOB Player",
      "Confirme se os caracteres foram copiados sem troca de letras ou números. Não reutilize o identificador de outra TV. Antes de gerar o Pix, revise o aplicativo, o MAC e o valor exibido na tela."
    ],
    [
      "Como acompanhar o pedido",
      "Selecione BOB Player na central de ativação, entre com sua conta elegível e pague a licença pelo Pix gerado. Consulte Minhas ativações até a confirmação. Guarde o identificador do pedido para eventual atendimento."
    ],
    [
      "Pagamento aprovado, licença ainda pendente",
      "O pagamento aprovado não comprova que o fornecedor terminou a ativação. Consulte o histórico e, se necessário, envie ao suporte o número do pedido e o nome da versão instalada. Evite compras duplicadas."
    ]
  ],
  "faq": [
    [
      "Posso usar a licença do BOB Pro no BOB Player?",
      "Não presuma compatibilidade entre versões; confira a licença correspondente."
    ],
    [
      "Preciso assinar o Stream Monitor?",
      "A solicitação exige acesso elegível. A consulta ao catálogo é pública."
    ]
  ]
};
export const Route = createFileRoute("/ativar-bob-player")({ head: () => activationSeoHead(page), component: () => <ActivationSeo page={page} /> });
