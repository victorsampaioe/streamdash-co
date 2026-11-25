import { createFileRoute } from "@tanstack/react-router";
import { ActivationSeo, activationSeoHead, type ActivationSeoPage } from "@/components/activation-seo";
const page: ActivationSeoPage = {
  "path": "/ativar-ibo-player",
  "title": "Como ativar IBO Player com Pix | Stream Monitor",
  "description": "Saiba como solicitar a licença do IBO Player com Pix pelo Stream Monitor, conferir o MAC e acompanhar a ativação. Exclusivo para clientes ativos.",
  "heading": "Ativação do IBO Player com Pix",
  "intro": "A central de ativações do Stream Monitor permite que clientes ativos solicitem licenças do IBO Player quando o aplicativo está disponível no catálogo.",
  "sections": [
    [
      "Confira o aplicativo instalado",
      "Abra o IBO Player e localize o MAC indicado na tela do próprio aplicativo. Verifique se o nome do reprodutor corresponde exatamente ao item selecionado no catálogo."
    ],
    [
      "Solicite a licença",
      "Entre na central de ativações com sua conta ativa. Escolha IBO Player, confira o valor vigente, informe o MAC e revise os dados antes de gerar o Pix."
    ],
    [
      "Acompanhe o pedido",
      "A confirmação do Pix inicia o processamento da solicitação. Aguarde o resultado da ativação no painel; se estiver em análise, não gere outro pagamento para o mesmo pedido. A licença do reprodutor não inclui acesso a canais ou outros conteúdos."
    ]
  ]
};
export const Route = createFileRoute("/ativar-ibo-player")({head:()=>activationSeoHead(page),component:()=> <ActivationSeo page={page}/>});
