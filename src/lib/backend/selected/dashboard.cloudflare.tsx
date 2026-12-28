import { Link } from "@tanstack/react-router";
import { ArrowRight, Smartphone, Wallet, Film, Trophy, Sparkles, MessageCircle, KeyRound, Gift, CreditCard } from "lucide-react";

export default function Dashboard() {
  const resources = [
    { to: "/app/ativacao-aplicativos", icon: Smartphone, title: "Ativação de aplicativos", description: "Escolha o aplicativo, consulte preços e faça sua ativação." },
    { to: "/app/ativacao-aplicativos", icon: Wallet, title: "Carteira de saldo", description: "Adicione saldo e acompanhe seus pedidos." },
    { to: "/vitrine-banner", icon: Film, title: "Vitrine de banners", description: "Crie artes de filmes e séries com sua marca." },
    { to: "/vitrine-futebol", icon: Trophy, title: "Artes de futebol", description: "Personalize jogos e destaques do dia." },
    { to: "/vitrine-basquete", icon: Trophy, title: "Basquete", description: "Crie a agenda de jogos para seus clientes." },
    { to: "/vitrine-ufc", icon: Trophy, title: "UFC", description: "Divulgue os eventos e lutas." },
    { to: "/vitrine-precos", icon: Sparkles, title: "Tabela de preços", description: "Divulgue seus serviços e ofertas." },
    { to: "/vitrine-ai", icon: Sparkles, title: "Artes com IA", description: "Explore os modelos disponíveis." },
    { to: "/app/tvplus-express", icon: KeyRound, title: "TV+ Express", description: "Acesse a central de códigos." },
    { to: "/app/ativacao-anual", icon: KeyRound, title: "Ativação anual", description: "Consulte as opções de ativação anual." },
    { to: "/app/whatsapp", icon: MessageCircle, title: "WhatsApp automático", description: "Configure artes e avisos de pedidos." },
    { to: "/app/sorteios", icon: Gift, title: "Sorteios", description: "Confira os sorteios disponíveis." },
    { to: "/app/subscription", icon: CreditCard, title: "Minha assinatura", description: "Gerencie sua assinatura mensal de R$ 15,00." },
  ] as const;
  return (
    <main className="mx-auto max-w-6xl space-y-7 p-4 sm:p-6">
      <section className="rounded-3xl border border-blue-400/20 bg-gradient-to-br from-blue-600/20 via-card to-violet-500/10 p-6 sm:p-9">
        <p className="text-sm font-bold text-primary">Seu painel Stream Monitor</p>
        <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">Ative, crie e divulgue.</h1>
        <p className="mt-3 max-w-xl text-muted-foreground">Tudo para sua revenda: ativação de aplicativos, carteira e artes personalizadas.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/app/ativacao-aplicativos" className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-primary-foreground">Ativar aplicativos <ArrowRight className="h-4 w-4" /></Link>
          <Link to="/vitrine-banner" className="inline-flex items-center gap-2 rounded-xl border border-border bg-background/60 px-5 py-3 text-sm font-bold">Criar banners <ArrowRight className="h-4 w-4" /></Link>
        </div>
      </section>
      <section>
        <h2 className="mb-4 text-xl font-bold">Seus recursos</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {resources.map(({to, icon: Icon, title, description}) => (
            <Link key={title} to={to} className="group flex items-start gap-4 rounded-2xl border border-border bg-card p-5 transition hover:border-primary/50">
              <span className="rounded-xl bg-primary/10 p-3 text-primary"><Icon className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1"><strong className="block font-bold">{title}</strong><span className="mt-1 block text-sm text-muted-foreground">{description}</span></span>
              <ArrowRight className="mt-1 h-4 w-4 text-muted-foreground group-hover:text-primary" />
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
