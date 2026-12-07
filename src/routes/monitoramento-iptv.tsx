import { hreflangLinks } from "@/lib/i18n/public-pages";
import { createFileRoute, Link } from '@tanstack/react-router';
import { Button } from "@/components/ui/button";
import { ShieldCheck, Zap, Bell, CheckCircle2 } from "lucide-react";

export const Route = createFileRoute('/monitoramento-iptv')({
  head: () => ({
    meta: [
      { title: "Monitoramento de Servidores IPTV | Stream Monitor" },
      { name: "description", content: "Monitoramento de servidores IPTV para revendedores: acompanhe disponibilidade, DNS, latência e receba alertas no Telegram quando houver falhas." },
      { property: "og:title", content: "Monitoramento IPTV Inteligente | Stream Monitor" },
      { property: "og:description", content: "Analise servidores IPTV, status, latência, disponibilidade e receba alertas automáticos quando houver problemas." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://streammonitor.site/monitoramento-iptv" },
      { property: "og:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/zowG5KmEoBQiJwfUQDz2ZUEdQ2a2/social-images/social-1783131758542-ChatGPT_Image_3_de_jul._de_2026,_23_22_19.webp" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://streammonitor.site/monitoramento-iptv" }, ...hreflangLinks("iptv")],
  }),
  component: IptvPage,
});

function IptvPage() {
  return (
    <main className="min-h-screen bg-background text-foreground py-16 px-4">
      <div className="max-w-4xl mx-auto">
        <Link to="/" className="text-primary hover:underline mb-8 inline-block">← Voltar para o início</Link>
        <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold mb-6">Monitoramento IPTV: acompanhe seus servidores e evite surpresas</h1>
        <p className="text-xl text-muted-foreground mb-12">
          Monitorar um servidor IPTV vai além de um simples "ping". Envolve verificar se a API está respondendo, se os fluxos de vídeo estão ativos e se a latência permite uma boa experiência para o usuário final.
        </p>

        <div className="grid md:grid-cols-2 gap-8 mb-16">
          <div className="space-y-4">
            <h2 className="text-2xl font-bold flex items-center gap-2">
              <Zap className="text-primary" /> Benefícios
            </h2>
            <ul className="space-y-2 text-muted-foreground">
              <li className="flex gap-2"><CheckCircle2 className="h-5 w-5 text-success shrink-0" /> Mais visibilidade para investigar reclamações dos clientes</li>
              <li className="flex gap-2"><CheckCircle2 className="h-5 w-5 text-success shrink-0" /> Verificação de disponibilidade e diagnóstico de conteúdo</li>
              <li className="flex gap-2"><CheckCircle2 className="h-5 w-5 text-success shrink-0" /> Histórico de verificações e incidentes</li>
            </ul>
          </div>
          <div className="space-y-4">
            <h2 className="text-2xl font-bold flex items-center gap-2">
              <ShieldCheck className="text-primary" /> IPTV Health Score
            </h2>
            <p className="text-muted-foreground text-sm leading-relaxed">
              Nossa tecnologia exclusiva analisa diversos parâmetros e gera uma nota de 0 a 100% para o seu servidor, facilitando a identificação de instabilidades antes que elas se tornem críticas.
            </p>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-8 mb-16">
          <div className="space-y-4">
            <h2 className="text-2xl font-bold flex items-center gap-2">
              <Zap className="text-primary" /> Diagnóstico de Servidores e DNS
            </h2>
            <p className="text-muted-foreground text-sm leading-relaxed">
              Diferencie resolução de domínio, respostas HTTP, latência e comportamento da API para investigar indisponibilidades com mais contexto e menos alarmes falsos.
            </p>
          </div>
          <div className="space-y-4">
            <h2 className="text-2xl font-bold flex items-center gap-2">
              <Bell className="text-primary" /> Diagnóstico Avançado
            </h2>
            <p className="text-muted-foreground text-sm leading-relaxed">
              Realize testes profundos nos seus conteúdos (filmes e séries) simulando o comportamento de players reais, verificando TTFB, velocidade de leitura e integridade de streams.
            </p>
          </div>
        </div>

        <section className="mb-10 space-y-3 rounded-2xl border border-border/60 bg-card/40 p-6">
          <h2 className="text-2xl font-bold">Servidor IPTV offline ou erro local?</h2>
          <p className="text-muted-foreground">Uma tela preta não prova queda total. Compare o DNS, a resposta da API, as checagens recentes e a rede do cliente antes de concluir que toda a infraestrutura ficou indisponível.</p>
          <p className="text-muted-foreground">Veja o passo a passo em <Link to="/blog/como-saber-se-servidor-iptv-caiu" className="font-medium text-primary underline">como saber se um servidor IPTV caiu</Link>, ou conheça o <Link to="/revendedor-stream-monitor" className="font-medium text-primary underline">sistema para revendedores IPTV</Link>.</p>
        </section>
        <div className="bg-card/50 rounded-2xl p-8 border border-border/60 mb-16 text-center">
          <h2 className="text-2xl font-bold mb-4">Pronto para ter controle total do seu IPTV?</h2>
          <Link to="/auth"><Button size="lg" className="glow-primary">Começar agora</Button></Link>
        </div>
      </div>
    </main>
  );
}
