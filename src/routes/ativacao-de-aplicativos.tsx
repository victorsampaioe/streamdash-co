import {createFileRoute} from "@tanstack/react-router";
import {ActivationSeo,activationSeoHead,type ActivationSeoPage} from "@/components/activation-seo";
const page:ActivationSeoPage={
  "path": "/ativacao-de-aplicativos",
  "title": "Ativação de aplicativos IPTV para revendedores | Stream Monitor",
  "description": "Consulte preços de ativação de IBO Player, BOB Player, SmartOne e outros reprodutores IPTV. Painel para revendedores, pagamento via Pix e consulta sem cadastro.",
  "heading": "Ativação de aplicativos IPTV para revendedores",
  "intro": "A central de ativação de aplicativos do Stream Monitor ajuda clientes e revendedores a consultar preços, solicitar licenças de reprodutores de mídia e acompanhar pedidos de ativação em um único painel. O processo é feito com Pix e não exige o envio de senhas de streaming.",
  "sections": [
    [
      "Quais aplicativos posso ativar?",
      "O catálogo inclui aplicativos como IBO Player, BOB Player, SmartOne IPTV, 9Xtream 4K Player e A Plus Player. Os preços atuais podem ser consultados gratuitamente no catálogo desta página. Confirme o nome e a versão do aplicativo antes de pagar."
    ],
    [
      "Ativação de IBO Player, BOB Player, SmartOne e outros reprodutores",
      "Consulte o catálogo para comparar o preço de cada licença. IBO Player e suas variantes, BOB Player, SmartOne, 9Xtream 4K Player e outros aplicativos têm versões diferentes: confira o ícone, o nome completo e o identificador na tela antes de solicitar a ativação. O painel registra o pedido e permite acompanhar a confirmação."
    ],
    [
      "Como ativar um aplicativo pelo MAC?",
      "1. Abra o aplicativo na sua TV ou dispositivo e localize o MAC exibido nele. 2. Entre na central do Stream Monitor e escolha o aplicativo correto. 3. Digite o MAC, revise os dados e o valor. 4. Gere o Pix e pague pelo seu banco. 5. Acompanhe o pedido até a confirmação da ativação."
    ],
    [
      "Quanto custa a ativação de aplicativos?",
      "O preço depende do aplicativo e da licença selecionada. Consulte o valor atualizado no catálogo antes de gerar o Pix. A assinatura do Stream Monitor é separada da compra da licença. A consulta ao catálogo não exige cadastro. A compra exige acesso elegível."
    ],
    [
      "Ativação de TV+ Express por código",
      "O Stream Monitor também possui uma área de códigos TV+ Express. Diferentemente da ativação por MAC, a compra de código utiliza um pedido específico: cada Pix corresponde a um código. Consulte o preço, a validade e a disponibilidade no painel antes de pagar; a entrega depende da confirmação do pagamento e do fornecedor."
    ],
    [
      "O que fazer se a ativação estiver pendente?",
      "Confirmação do Pix e conclusão da ativação são etapas distintas. Consulte Minhas ativações para acompanhar o status. Se o pedido estiver em análise, não gere outro Pix para a mesma solicitação. Procure o suporte pelo painel."
    ],
    [
      "Ativação de aplicativos para revendedores",
      "Revendedores podem utilizar a central para consultar os aplicativos e organizar solicitações dos clientes. Confira o MAC e a licença escolhida com cada cliente. Novos revendedores elegíveis podem experimentar o painel conforme o limite de teste exibido na conta, com licenças pagas pelo Pix. Depois, a solicitação requer assinatura paga vigente ou créditos válidos de revenda."
    ]
  ],
  "faq": [
    [
      "Preciso informar a Device Key?",
      "Para os aplicativos ativados pelo fluxo de MAC da central, informe somente o MAC solicitado. Se o produto utilizar um código, siga o fluxo de códigos correspondente."
    ],
    [
      "Posso ativar pelo Telegram?",
      "Sim, quando o aplicativo e o recurso estiverem disponíveis no bot para sua conta ativa. O bot e o painel permitem acompanhar os pedidos."
    ],
    [
      "A ativação inclui canais ou filmes?",
      "Não. A licença do aplicativo reprodutor é separada de qualquer assinatura de conteúdo."
    ],
    [
      "Posso consultar preços antes de assinar?",
      "Sim. Consulte todos os preços nesta página sem cadastro. Para gerar Pix de ativação, é necessário acesso elegível."
    ],
    [
      "O que acontece se eu digitar um MAC errado?",
      "Revise cuidadosamente os dados antes de confirmar. O fornecimento da licença com dados incorretos pode impedir a ativação no dispositivo desejado. Consulte as condições exibidas antes da compra."
    ]
  ]
};
export const Route=createFileRoute("/ativacao-de-aplicativos")({head:()=>activationSeoHead(page),component:()=> <ActivationSeo page={page}/>});
