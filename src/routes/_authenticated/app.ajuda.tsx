import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type ComponentType } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { cn } from "@/lib/utils";
import {
  Rocket, ServerIcon, ShieldCheck, Gauge, Globe, Zap, Tv, Trophy, Bell, Send, Activity,
  HelpCircle, Check, BookOpen, type LucideIcon,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/app/ajuda")({
  head: () => ({
    meta: [
      { title: "Central de Ajuda — Stream Monitor" },
      { name: "description", content: "Guia completo do Stream Monitor: servidores, Xtream, IPTV Health Score, DNS Intelligence, alertas e Telegram." },
      { property: "og:title", content: "Central de Ajuda — Stream Monitor" },
      { property: "og:description", content: "Aprenda a usar cada função do painel Stream Monitor em linguagem simples." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: HelpCenterPage,
});

type Item = {
  id: string;
  title: string;
  icon: LucideIcon;
  body: string;
  bullets?: { label: string; text: string; tone?: "ok" | "warn" | "bad" }[];
};

type Category = { id: string; label: string; icon: LucideIcon; items: Item[] };

const CATEGORIES: Category[] = [
  { id: "menu-visao", label: "Visão geral", icon: Gauge, items: [
    {id:"menu-dashboard",title:"Dashboard — como está minha operação?",icon:Gauge,body:"É sua tela inicial. Mostra quantos servidores estão sendo monitorados, respondendo, com atenção, offline ou sem dados recentes.",bullets:[
      {label:"Como usar",text:"Confira as quantidades e abra a lista de servidores quando aparecer alguma falha."},
      {label:"Nota de saúde",text:"É um indicador geral. Não significa a porcentagem exata de servidores online."},
    ]},
  ]},
  { id: "menu-monitoramento", label: "Servidores e monitoramento", icon: ServerIcon, items: [
    {id:"menu-servidores",title:"Servidores — cadastrar e acompanhar",icon:ServerIcon,body:"Cadastre o endereço do servidor e acompanhe se DNS e HTTP estão respondendo. Use os filtros Todos, Ativos, Online, Atenção, Offline e Pausados.",bullets:[
      {label:"Como usar",text:"Toque em Novo servidor, informe os dados e aguarde as primeiras verificações."},
      {label:"Importante",text:"DNS resolvendo ou HTTP respondendo não confirmam que todos os canais IPTV estejam funcionando.",tone:"warn"},
    ]},
    {id:"menu-falhas",title:"Radar de Falhas — identificar problemas",icon:Gauge,body:"Reúne sinais e histórico de instabilidade para ajudar a identificar servidores que precisam de atenção. Observe o horário e a origem da medição antes de concluir que houve queda."},
    {id:"menu-alertas",title:"Alertas — avisos automáticos",icon:Bell,body:"Mostra avisos de possíveis quedas, instabilidade e recuperação. Configure o canal de notificação disponível e confira o histórico para evitar confundir falhas rápidas com quedas prolongadas."},
    {id:"menu-diagnostico",title:"Diagnóstico — entender a causa",icon:Activity,body:"Ajuda a analisar resultados de DNS, HTTP, tempo de resposta e outras verificações disponíveis. Uma falha não significa necessariamente que o servidor inteiro parou."},
    {id:"menu-ranking",title:"Ranking — comparar condições",icon:Trophy,body:"Compara indicadores dos servidores monitorados. Use as notas como referência, não como garantia de qualidade de todos os conteúdos."},
    {id:"menu-performance",title:"Performance — velocidade e estabilidade",icon:Gauge,body:"Mostra medições de resposta e estabilidade. Latência alta pode indicar lentidão, mas o resultado varia conforme região e horário."},
    {id:"menu-app-status",title:"Status dos Aplicativos",icon:Tv,body:"Permite consultar sinais de disponibilidade de aplicativos monitorados, quando houver integração. Status da API e funcionamento do aplicativo podem ser coisas diferentes."},
    {id:"menu-evidencias",title:"Biblioteca de Evidências",icon:BookOpen,body:"Guarda verificações e registros disponíveis para analisar incidentes anteriores, sem confundir evidência histórica com teste em tempo real."},
  ]},
  { id: "menu-ativacao", label: "Ativação de Aplicativos", icon: Tv, items: [
    {id:"menu-ativar-app",title:"Ativação de Aplicativos — passo a passo",icon:Tv,body:"Abra Ativação de Aplicativos, procure o aplicativo compatível, confira o preço e os dados solicitados, revise antes de gerar o Pix e acompanhe o pedido no histórico.",bullets:[
      {label:"Antes de pagar",text:"Confirme o nome do aplicativo e o MAC ou identificador informado na TV. Nunca invente dados."},
      {label:"Depois de pagar",text:"Aguarde a confirmação automática e acompanhe o status do pedido; não pague novamente por causa de atraso."},
      {label:"Não encontrou o aplicativo?",text:"A lista é ampliada gradualmente. A disponibilidade depende da integração com o fornecedor."},
    ]},
  ]},
  { id: "menu-inteligencia", label: "Inteligência e conteúdo", icon: Globe, items: [
    {id:"menu-central",title:"Central Inteligente",icon:ShieldCheck,body:"Reúne análises de monitoramento e incidentes. Use as informações para investigar, mas confirme o problema com verificações recentes."},
    {id:"menu-radar-br",title:"Radar Brasil — problemas por região",icon:Globe,body:"Mostra status oficiais de serviços externos e, quando existem sondas brasileiras recentes, sinais regionais dos seus servidores.",bullets:[
      {label:"Dados insuficientes",text:"Se não houver medições brasileiras suficientes, o sistema não confirma uma falha regional.",tone:"warn"},
      {label:"Teste grátis",text:"Você pode utilizar verificações DNS por país disponíveis no monitoramento com o Globalping, respeitando seus limites."},
    ]},
    {id:"menu-conteudo-radar",title:"Radar de Conteúdo — filmes e séries",icon:Tv,body:"Ajuda a encontrar títulos nos catálogos monitorados. Um resultado no catálogo global não garante que o filme ou a série exista no servidor específico da sua revenda."},
    {id:"menu-servidor-catalogo",title:"Conteúdo do Servidor — busca própria",icon:Tv,body:"Pesquise o conteúdo de um servidor autorizado da sua conta, se ele permitir consultas por API e suas credenciais estiverem válidas. Os resultados dependem desse acesso."},
  ]},
  { id: "menu-vitrine", label: "Vitrine e artes", icon: Trophy, items: [
    {id:"menu-football-art",title:"Vitrine IA Futebol — artes dos jogos",icon:Trophy,body:"Escolha Jogos de hoje, Jogos de amanhã ou Fim de jogo. Selecione Modelo Clássico (até quatro confrontos) ou Grade de Jogos (até dez), escolha a cor e confira a prévia antes de baixar ou enviar ao Telegram.",bullets:[
      {label:"Canais",text:"Ative Somente com transmissão identificada se quiser ocultar jogos sem canais conhecidos."},
      {label:"Resultados",text:"O banner de fim de jogo usa partidas encerradas com placar confirmado pela fonte."},
    ]},
    {id:"menu-vitrine-banner",title:"Vitrine Banner — criar divulgação",icon:Trophy,body:"Monte artes de divulgação com capas, descrições, logo da revenda e contato. Confira a prévia antes de exportar."},
    {id:"menu-vitrine-ai",title:"Vitrine IA — artes de filmes e séries",icon:Tv,body:"Selecione títulos, cores e identidade da revenda para gerar artes. A quantidade diária disponível depende do perfil e das regras da ferramenta."},
    {id:"menu-vitrine-video",title:"Vitrine Vídeos — minha marca",icon:Tv,body:"Personalize modelos de vídeo com logo e contato. A geração pode ser mais demorada que um PNG; verifique o resultado antes de compartilhar."},
  ]},
  { id: "menu-revenda", label: "Revenda", icon: Rocket, items: [
    {id:"menu-revenda",title:"Painel Revendedor — créditos e clientes",icon:Rocket,body:"Acompanhe saldo, clientes ativos, sub-revendas e vendas. Os botões rápidos ajudam a comprar créditos, cadastrar clientes, criar sub-revendas e gerenciar planos.",bullets:[
      {label:"1 crédito",text:"Corresponde a um mês de acesso para um cliente, conforme o plano que você liberar."},
      {label:"Seu preço",text:"Você define quanto cobrar dos seus clientes."},
      {label:"Sub-revenda",text:"A criação exige o mínimo de créditos previsto pela ferramenta, atualmente dez."},
    ]},
    {id:"menu-minha-pagina",title:"Minha Página — apresentar sua revenda",icon:Globe,body:"Personalize a página pública da sua revenda com suas informações e os canais de contato disponíveis. Revise o que está público antes de compartilhar o link."},
    {id:"menu-indique",title:"Indique e Ganhe",icon:Rocket,body:"Compartilhe seu link de convite. O benefício é aplicado somente quando as condições da indicação paga forem atendidas, conforme as regras da promoção."},
    {id:"menu-conquistas",title:"Conquistas",icon:Trophy,body:"Mostra resultados e marcos disponíveis no painel para acompanhar sua evolução."},
  ]},
  { id: "menu-assinatura", label: "Assinatura e créditos", icon: BookOpen, items: [
    {id:"menu-assinatura",title:"Minha Assinatura — plano e renovação",icon:BookOpen,body:"Confira seu plano, situação de pagamento e vencimento. Se a assinatura estiver expirada, use o Pix da própria plataforma para renovar."},
    {id:"menu-comprar-credito",title:"Comprar créditos — recarregar saldo",icon:BookOpen,body:"No Painel Revendedor, abra Comprar créditos, escolha um pacote e siga as instruções do Pix. Só considere o saldo atualizado após a confirmação.",bullets:[
      {label:"Pagamento já feito?",text:"Antes de pagar novamente, confira o histórico e o comprovante. Em caso de atraso, procure o suporte.",tone:"warn"},
    ]},
  ]},
  { id: "menu-ajuda", label: "Ajuda e suporte", icon: HelpCircle, items: [
    {id:"menu-ajuda",title:"Central de Ajuda — encontrar respostas",icon:BookOpen,body:"Pesquise pela palavra-chave ou escolha uma categoria para aprender como usar cada ferramenta, com passos fáceis e exemplos."},
    {id:"menu-ajuda-clientes",title:"Ajuda para Clientes — suporte da revenda",icon:HelpCircle,body:"Se sua conta oferece uma página de ajuda pública para seus clientes, personalize as informações e compartilhe apenas o link da sua própria revenda. Nunca coloque senhas em formulários públicos."},
  ]},

 {id:"revenda-pratica",label:"Guia prático do revendedor",icon:Rocket,items:[
 {id:"comece",title:"Primeiros passos: ativar e cadastrar",icon:Rocket,body:"1. Entre em Minha Assinatura. 2. Escolha R$ 25 por mês para monitorar ou 10 créditos por R$ 60 para revender. 3. Gere o Pix e aguarde a confirmação. 4. Clique em Novo servidor, informe nome e DNS/host. 5. Aguarde as primeiras verificações."},
 {id:"alerta-telegram",title:"Configurar alertas no Telegram",icon:Send,body:"Abra a seção Alertas, configure o Telegram e confira as notificações. Os avisos de queda e recuperação ajudam a agir rapidamente. Consulte Diagnóstico e histórico antes de concluir que o servidor inteiro caiu."},
 {id:"criar-artes",title:"Criar artes com sua marca",icon:Trophy,body:"Abra Vitrine Banner, Vitrine IA ou Vitrine IA Futebol. Selecione conteúdo e modelo, personalize logo PNG, cores e WhatsApp, revise a prévia e baixe o PNG ou envie ao Telegram. Confira informações dos jogos antes de publicar."},
 {id:"pesquisa-servidor",title:"Pesquisar conteúdo de um servidor",icon:Tv,body:"Abra Conteúdo do Servidor, selecione um servidor da sua conta autorizado e pesquise filmes ou séries. A consulta depende das permissões e credenciais ativas do provedor. Nunca compartilhe sua senha."},
 {id:"revenda-creditos",title:"Créditos e indicação",icon:BookOpen,body:"No menu Minha Assinatura você encontra os pacotes de créditos. O saldo permite liberar clientes conforme as regras da revenda. Em Indique e Ganhe, compartilhe seu código para obter desconto quando uma indicação pagar."},
 {id:"solucionar",title:"Pix, DNS ou download com problema?",icon:HelpCircle,body:"Pix: confira se o código foi gerado e se o pagamento foi confirmado; se pagou e não ativou, contate o suporte. DNS: confira host, porta e histórico de falhas. Artes: revise a prévia e tente novamente. Nunca envie senhas ou tokens ao suporte público."}
 ]},

  {
    id: "start", label: "Primeiros passos", icon: Rocket,
    items: [
      {
        id: "como-funciona", title: "Como funciona o Stream Monitor?", icon: Rocket,
        body: "O Stream Monitor testa seus servidores e DNS de forma automática, 24 horas por dia. A cada ciclo ele acessa o host, mede o tempo de resposta, confere o certificado, valida o painel IPTV e guarda o resultado no histórico.",
        bullets: [
          { label: "O que monitoramos", text: "DNS/host, portas, latência, SSL, login Xtream, Player API, canais, filmes e séries." },
          { label: "Com que frequência", text: "Checagens periódicas automáticas, além de testes regionais (SP, EUA, Europa, Ásia)." },
        ],
      },
      {
        id: "cadastrar", title: "Como cadastrar um servidor", icon: ServerIcon,
        body: "Clique em \"Novo servidor\" no topo do painel, dê um nome fácil de lembrar, informe o host (domínio ou IP) e, se for IPTV, o usuário e a senha do painel. Pronto: o sistema já começa a testar.",
        bullets: [
          { label: "Dica", text: "Use nomes claros (ex.: \"Servidor Principal\") — é esse nome que aparece nos alertas e no ranking." },
        ],
      },
      {
        id: "interpretar", title: "Como interpretar os resultados", icon: Gauge,
        body: "No card de cada servidor você vê o status atual, a latência média, o uptime do período e a nota de saúde. Quanto mais verde e menor a latência, melhor.",
        bullets: [
          { label: "Uptime", text: "Percentual de tempo em que o servidor respondeu corretamente." },
          { label: "Histórico", text: "Os gráficos mostram quedas e picos de lentidão ao longo do tempo." },
        ],
      },
    ],
  },
  {
    id: "servers", label: "Servidores", icon: ServerIcon,
    items: [
      {
        id: "campos", title: "O que significa cada campo", icon: ServerIcon,
        body: "No cadastro cada campo tem um papel específico:",
        bullets: [
          { label: "Nome", text: "Identificação interna. Só você vê." },
          { label: "Host / IP", text: "O endereço do servidor, como dns.seuservidor.com ou 187.10.0.1." },
          { label: "Porta", text: "Porta usada para o teste (padrão 80/443). Em painéis IPTV costuma ser a porta do Xtream." },
          { label: "Usuário e senha", text: "Credenciais do painel IPTV, usadas apenas para validar o login. Ficam criptografadas." },
        ],
      },
      {
        id: "status", title: "Status do servidor", icon: ShieldCheck,
        body: "O sistema resume o estado atual em três cores:",
        bullets: [
          { label: "🟢 Online", text: "Servidor respondendo normalmente.", tone: "ok" },
          { label: "🟡 Atenção", text: "Servidor com lentidão ou instabilidade intermitente.", tone: "warn" },
          { label: "🔴 Offline", text: "Servidor não respondeu aos testes.", tone: "bad" },
        ],
      },
    ],
  },
  {
    id: "xtream", label: "Validação Xtream", icon: ShieldCheck,
    items: [
      {
        id: "xtream-ok", title: "Login Xtream e Player API", icon: ShieldCheck,
        body: "Quando aparece \"Login Xtream válido\", o sistema conseguiu autenticar com o usuário e a senha informados. \"Player API funcionando\" significa que conseguimos ler as informações do painel (canais, filmes, séries, validade).",
      },
      {
        id: "xtream-erros", title: "Erros comuns", icon: HelpCircle,
        body: "Se a validação falhar, o motivo costuma ser um destes:",
        bullets: [
          { label: "Usuário inválido", text: "A conta não existe ou expirou no painel.", tone: "bad" },
          { label: "Senha incorreta", text: "Confira maiúsculas/minúsculas e espaços.", tone: "bad" },
          { label: "API bloqueada", text: "O painel bloqueou consultas externas ou o IP do teste.", tone: "warn" },
          { label: "Servidor offline", text: "O host não respondeu — o problema não é a credencial.", tone: "bad" },
        ],
      },
    ],
  },
  {
    id: "score", label: "IPTV Health Score", icon: Gauge,
    items: [
      {
        id: "score-o-que", title: "O que é o Health Score", icon: Gauge,
        body: "O IPTV Health Score é uma nota de 0 a 100 que mostra a qualidade geral do servidor, juntando vários testes em um único número.",
        bullets: [
          { label: "Fatores", text: "Uptime, latência, velocidade de resposta, estabilidade e disponibilidade dos serviços." },
          { label: "🟢 90–100", text: "Excelente.", tone: "ok" },
          { label: "🟡 70–89", text: "Bom, mas com pontos a melhorar.", tone: "warn" },
          { label: "🔴 Abaixo de 70", text: "Atenção: instabilidade relevante.", tone: "bad" },
        ],
      },
    ],
  },
  {
    id: "dns", label: "DNS Intelligence", icon: Globe,
    items: [
      {
        id: "dns-info", title: "O que o DNS Intelligence mostra", icon: Globe,
        body: "A cada checagem consultamos resolvedores globais e registramos o destino do seu domínio.",
        bullets: [
          { label: "IP atual", text: "Para onde o domínio aponta agora." },
          { label: "País e cidade", text: "Localização geográfica do IP." },
          { label: "ASN / Datacenter", text: "Qual provedor hospeda o servidor (ex.: Cloudflare, OVH)." },
          { label: "⚠️ DNS alterado", text: "Detectamos que esse domínio mudou de IP — pode ser troca de servidor, proxy novo ou bloqueio.", tone: "warn" },
        ],
      },
    ],
  },
  {
    id: "speed", label: "Teste de velocidade", icon: Zap,
    items: [
      {
        id: "latencia", title: "Latência e tempo de resposta", icon: Zap,
        body: "Latência é o tempo que o sinal leva para ir e voltar. Quanto menor, melhor a experiência do cliente final.",
        bullets: [
          { label: "50 ms", text: "Excelente.", tone: "ok" },
          { label: "200 ms", text: "Atenção: o cliente pode sentir travadas ao trocar de canal.", tone: "warn" },
          { label: "Tempo de resposta", text: "Quanto o servidor demora para devolver a primeira resposta após o pedido." },
        ],
      },
    ],
  },
  {
    id: "streams", label: "Teste de Streams", icon: Tv,
    items: [
      {
        id: "streams-info", title: "Como testamos os streams", icon: Tv,
        body: "O sistema tenta abrir conteúdos reais do painel, simulando um player, e registra o resultado.",
        bullets: [
          { label: "Live, Filmes e Séries", text: "Cada categoria é testada separadamente." },
          { label: "✅ Abriu corretamente", text: "O stream respondeu e começou a transmitir.", tone: "ok" },
          { label: "❌ Falhou", text: "O conteúdo não abriu no tempo esperado.", tone: "bad" },
          { label: "⏱ Tempo para iniciar", text: "Quanto tempo levou até o vídeo começar." },
        ],
      },
    ],
  },
  {
    id: "ranking", label: "Ranking IPTV", icon: Trophy,
    items: [
      {
        id: "ranking-info", title: "Como o ranking é calculado", icon: Trophy,
        body: "O ranking não é só quantidade de conteúdo: ele mede qualidade real medida pelos testes.",
        bullets: [
          { label: "Saúde do servidor", text: "Peso do Health Score no período." },
          { label: "Velocidade", text: "Latência e tempo de resposta médios." },
          { label: "Estabilidade", text: "Menos quedas = posição melhor." },
          { label: "Validações positivas", text: "Quantidade de checagens bem-sucedidas." },
        ],
      },
    ],
  },
  {
    id: "alerts", label: "Alertas", icon: Bell,
    items: [
      {
        id: "quando", title: "Quando você recebe um alerta", icon: Bell,
        body: "Os alertas avisam no momento em que algo muda, para você agir antes do cliente reclamar.",
        bullets: [
          { label: "Servidor caiu", text: "O host parou de responder aos testes.", tone: "bad" },
          { label: "DNS mudou", text: "O domínio passou a apontar para outro IP.", tone: "warn" },
          { label: "Lentidão detectada", text: "Latência acima do normal por vários ciclos.", tone: "warn" },
          { label: "Perda de desempenho", text: "Queda relevante no Health Score." },
        ],
      },
    ],
  },
  {
    id: "telegram", label: "Integração Telegram", icon: Send,
    items: [
      {
        id: "telegram-conectar", title: "Como conectar o Telegram", icon: Send,
        body: "Você pode receber todos os alertas direto no Telegram, em poucos passos.",
        bullets: [
          { label: "1. Abra o bot", text: "Fale com @MonitordeFluxoBot no Telegram e envie /start." },
          { label: "2. Copie seu Chat ID", text: "O bot responde com o seu código (Chat ID)." },
          { label: "3. Cole em Alertas", text: "Em Alertas, escolha o canal Telegram e cole o Chat ID." },
          { label: "4. Pronto", text: "As notificações passam a chegar automaticamente.", tone: "ok" },
        ],
      },
    ],
  },
  {
    id: "faq", label: "Perguntas frequentes", icon: HelpCircle,
    items: [
      { id: "faq-1", title: "Por que meu servidor aparece offline?", icon: HelpCircle, body: "Na maioria dos casos o host não respondeu dentro do tempo limite: pode ser queda real, firewall bloqueando nosso IP, porta errada ou domínio expirado. Confira o host e a porta no cadastro." },
      { id: "faq-2", title: "Por que minha nota caiu?", icon: HelpCircle, body: "O Health Score usa a média recente. Quedas, lentidão ou falhas na Player API derrubam a nota mesmo que o servidor esteja online agora. Ela sobe de novo conforme os testes voltam a passar." },
      { id: "faq-3", title: "Por que meu DNS mudou?", icon: HelpCircle, body: "Mudança de IP acontece quando o provedor troca de servidor, ativa proxy (como Cloudflare) ou faz balanceamento. Se você não fez nenhuma alteração, vale confirmar com o fornecedor." },
      { id: "faq-4", title: "Por que o teste demora?", icon: HelpCircle, body: "Testes completos abrem listas grandes e conteúdos reais. Em painéis com muitos canais e filmes, a sincronização pode levar alguns minutos na primeira vez." },
      { id: "faq-5", title: "Meus dados ficam seguros?", icon: HelpCircle, body: "Sim. Cada conta enxerga apenas os próprios servidores, os hosts não são exibidos publicamente e as credenciais Xtream são armazenadas criptografadas." },
    ],
  },
];

const STORAGE_KEY = "sm-help-read";
const TONE: Record<string, string> = {
  ok: "text-emerald-500",
  warn: "text-amber-500",
  bad: "text-destructive",
};

function HelpCenterPage() {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState<string>(CATEGORIES[0].id);
  const [read, setRead] = useState<string[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setRead(JSON.parse(raw));
    } catch { /* ignore */ }
  }, []);

  function toggleRead(id: string) {
    setRead((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }

  const q = query.trim().toLowerCase();
  const filtered = useMemo(() => {
    const match = (i: Item) =>
      !q ||
      i.title.toLowerCase().includes(q) ||
      i.body.toLowerCase().includes(q) ||
      (i.bullets ?? []).some((b) => (b.label + b.text).toLowerCase().includes(q));
    return CATEGORIES
      .map((c) => ({ ...c, items: c.items.filter(match) }))
      .filter((c) => c.items.length > 0);
  }, [q]);

  const visible = q ? filtered : filtered.filter((c) => c.id === active);
  const total = CATEGORIES.reduce((n, c) => n + c.items.length, 0);

  return (
    <div className="min-w-0 space-y-5 sm:space-y-6">
      <Card data-section="Conhecimento" className="sm-section-hero relative overflow-hidden p-6 sm:p-8 border-border/60">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_hsl(var(--primary)/0.18),transparent_60%)] pointer-events-none" />
        <div className="relative space-y-4">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-xl bg-primary/10 flex items-center justify-center">
              <BookOpen className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Central de Ajuda</h1>
              <p className="text-sm text-muted-foreground">Entenda cada grupo do menu e aprenda a usar as ferramentas, passo a passo.</p>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <SearchInput value={query} onChange={setQuery} placeholder="Buscar por palavra-chave..." />
            <Badge variant="secondary" className="w-fit">
              {read.length}/{total} tópicos lidos
            </Badge>
          </div>
        </div>
      </Card>

      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,240px)_minmax(0,1fr)] lg:gap-6">
        {/* Mobile: one compact selector instead of seventeen squashed buttons. */}
        <div className="min-w-0 lg:hidden">
          <label htmlFor="help-category" className="mb-2 block text-sm font-semibold">
            Escolha o assunto
          </label>
          <select
            id="help-category"
            value={active}
            onChange={(event) => { setQuery(""); setActive(event.target.value); }}
            className="h-12 w-full max-w-full rounded-xl border border-primary/30 bg-card px-3 text-sm font-medium text-foreground shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>{c.label} ({c.items.length})</option>
            ))}
          </select>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            {q ? "Resultados da busca em todos os assuntos." : "Selecione uma categoria para aprender sobre cada ferramenta."}
          </p>
        </div>

        <nav aria-label="Assuntos da Central de Ajuda" className="hidden min-w-0 lg:sticky lg:top-20 lg:block lg:self-start">
          <div className="flex flex-col gap-1">
            {CATEGORIES.map((c) => (
              <button
                type="button"
                key={c.id}
                aria-current={!q && active === c.id ? "page" : undefined}
                onClick={() => { setQuery(""); setActive(c.id); }}
                className={cn(
                  "flex w-full min-w-0 items-center gap-2 rounded-xl border border-transparent px-3 py-2.5 text-left text-sm font-semibold leading-snug transition-colors",
                  !q && active === c.id ? "border-primary/30 bg-primary/10 text-primary" : "hover:border-border/60 hover:bg-muted/60 text-muted-foreground",
                )}
              >
                <c.icon className="h-4 w-4 shrink-0" />
                <span className="min-w-0 break-words">{c.label}</span>
              </button>
            ))}
          </div>
        </nav>

        <div className="min-w-0 space-y-4">
          {visible.length === 0 && (
            <Card className="p-10 text-center border-dashed">
              <p className="text-sm text-muted-foreground">Nenhum tópico encontrado para "{query}".</p>
            </Card>
          )}
          {visible.map((c) => (
            <div key={c.id} className="space-y-4">
              {q && (
                <h2 className="text-sm font-semibold text-muted-foreground flex items-center gap-2 pt-2">
                  <c.icon className="h-4 w-4" /> {c.label}
                </h2>
              )}
              {c.items.map((item) => (
                <TopicCard
                  key={item.id}
                  item={item}
                  read={read.includes(item.id)}
                  onToggle={() => toggleRead(item.id)}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function TopicCard({ item, read, onToggle }: { item: Item; read: boolean; onToggle: () => void }) {
  const Icon: ComponentType<{ className?: string }> = item.icon;
  return (
    <Card className={cn(
      "rounded-2xl border-border/70 p-4 transition-colors hover:border-primary/30 sm:p-5",
      read && "border-primary/40 bg-primary/[0.03]",
    )}>
      <div className="flex items-start gap-3">
        <div className="h-9 w-9 rounded-lg bg-muted flex items-center justify-center shrink-0">
          <Icon className="h-4 w-4 text-primary" />
        </div>
        <div className="flex-1 min-w-0 space-y-3">
          <h3 className="font-semibold leading-tight">{item.title}</h3>
          <p className="text-sm text-muted-foreground leading-relaxed">{item.body}</p>
          {item.bullets && (
            <ul className="space-y-2">
              {item.bullets.map((b) => (
                <li key={b.label} className="text-sm flex flex-col sm:flex-row sm:gap-2">
                  <span className={cn("font-medium shrink-0", b.tone && TONE[b.tone])}>{b.label}</span>
                  <span className="text-muted-foreground">{b.text}</span>
                </li>
              ))}
            </ul>
          )}
          <Button size="sm" variant={read ? "secondary" : "outline"} onClick={onToggle}>
            <Check className={cn("h-4 w-4 mr-1", read ? "text-emerald-500" : "opacity-50")} />
            {read ? "Lido" : "Entendi"}
          </Button>
        </div>
      </div>
    </Card>
  );
}
