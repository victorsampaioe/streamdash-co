import { createFileRoute } from "@tanstack/react-router";
import { ActivationSeo, activationSeoHead, type ActivationSeoPage } from "@/components/activation-seo";
const page: ActivationSeoPage = {
  "path": "/ativar-ibo-player",
  "title": "Ativar IBO Player com Pix pelo MAC | Stream Monitor",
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
  ],
  "faq":[["Onde encontro o MAC do IBO Player?","Consulte a tela do próprio aplicativo instalado no seu dispositivo. Copie os caracteres exatamente como aparecem e confirme qual versão do IBO Player está usando."],["Qual é o preço da ativação do IBO Player?","O preço atual da licença é informado no catálogo do Stream Monitor antes de gerar o Pix. A compra depende da disponibilidade e da elegibilidade da sua conta."],["Já paguei, mas ainda não ativou. O que fazer?","Consulte o status do pedido. O pagamento confirmado não significa necessariamente que a ativação já terminou. Se estiver em análise, não pague novamente."]]
};
export const Route = createFileRoute("/ativar-ibo-player")({head:()=>activationSeoHead(page),component:()=> <ActivationSeo page={page}/>});
