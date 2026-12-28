import { createFileRoute, Link } from "@tanstack/react-router";
import { Activity, ArrowRight, ServerIcon, Bell, Globe, Zap, ShieldCheck, LineChart, Send, BookOpen, UserCheck, TrendingUp, Search, Film, Tv, CheckCircle2, Cpu, PlayCircle, Play, Pause, Volume2, VolumeX, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isChristmasQuarterlyPromoActive } from "@/lib/payments";
import {SportsVitrineUpdates} from "@/components/landing/sports-vitrine-updates";
import { LanguageSwitcher } from "@/components/i18n/language-switcher";
import { hreflangLinks } from "@/lib/i18n/public-pages";

import { FIRST_MONTH_OFFER } from "@/lib/first-month-offer";


export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Ativação de Aplicativos e Vitrines de Banners | Stream Monitor" },
      { name: "description", content: "Ativação de aplicativos via Pix, carteira de saldo e vitrines de banners personalizados para revendedores." },
      { property: "og:title", content: "Stream Monitor | Aplicativos e Vitrines" },
      { property: "og:description", content: "Ative aplicativos, crie banners e gerencie suas compras por uma assinatura de R$ 15,00 por mês." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://streammonitor.site" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Stream Monitor | Aplicativos e Artes" },
      { name: "twitter:description", content: "Ative aplicativos e crie artes profissionais com sua marca." },
    ],
    links: [{ rel: "canonical", href: "https://streammonitor.site/" }, ...hreflangLinks("home")],
  }),
  component: Landing,
});

function Landing() {
  return (
    <div className="sm-landing min-h-screen bg-background text-foreground">
      <main>
      <header className="sm-public-header border-b border-blue-400/10 backdrop-blur-xl bg-background/90 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 gap-3">
          <div className="sm-public-brand flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-blue-400/25 bg-blue-500/10"><Activity className="h-5 w-5 text-blue-400" aria-hidden="true" /></span>
            <span className="hidden font-extrabold tracking-tight text-[17px] sm:inline sm:text-xl">stream<span className="text-blue-400">monitor</span></span>
          </div>
          <div className="flex items-center gap-2">
            <LanguageSwitcher page="home" current="pt" />
            <a href="https://t.me/+RId642Ac4AFkOWFh" target="_blank" rel="noopener noreferrer">
              <Button variant="ghost" size="sm" className="hidden sm:inline-flex gap-2">
                <Send className="h-4 w-4" />Telegram
              </Button>
            </a>
            <Link to="/auth"><Button variant="ghost" size="sm" className="sm-public-login">Entrar</Button></Link>
            <Link to="/auth" search={{tab:"signup"}}><Button size="sm" className="sm-public-start rounded-xl bg-blue-500 px-4 font-semibold text-white hover:bg-blue-400">Cadastrar <ArrowRight className="hidden h-3.5 w-3.5 sm:inline" /></Button></Link>
          </div>

        </div>
      </header>


      <section className="sm-next-hero" aria-labelledby="sm-next-title">
        <div className="sm-next-hero-inner">
          <div className="sm-next-copy">
            <div className="sm-next-kicker"><span/> STREAM MONITOR · PLATAFORMA PARA REVENDAS</div>
            <h2 id="sm-next-title">Sua revenda.<br/> <span>Em outro nível.</span></h2>
            <p>Ative aplicativos, gerencie seu saldo e crie artes profissionais para seus clientes. Tudo em uma única plataforma, com a praticidade do WhatsApp e Telegram.</p>
            <div className="sm-next-actions">
              <Link to="/auth" search={{tab:"signup"}} className="sm-next-primary">Criar minha conta <ArrowRight size={19}/></Link>
              <Link to="/ativacao-de-aplicativos" className="sm-next-secondary">Explorar aplicativos</Link>
            </div>
            <div className="sm-next-trust"><span><CheckCircle2 size={15}/> Pagamentos via Pix</span><span><CheckCircle2 size={15}/> Artes personalizadas</span></div>
          </div>
          <div className="sm-next-console">
            <div className="sm-next-console-top"><span><Activity size={20}/> <strong>stream<span>monitor</span></strong></span><small>SEU ESPAÇO DE TRABALHO</small></div>
            <div className="sm-next-console-body">
              <div className="sm-next-console-head"><p>Central de soluções</p><span>01 — EXPLORE</span></div>
              <div className="sm-next-modules">
                <Link to="/ativacao-de-aplicativos" className="sm-next-module sm-next-module-main"><span className="sm-next-icon"><Tv size={25}/></span><span><strong>Ativação de aplicativos</strong><small>Licenças · Pix · Carteira</small></span><ArrowRight size={18}/></Link>
                <Link to="/app/whatsapp" className="sm-next-module sm-next-green"><span className="sm-next-icon"><MessageCircle size={23}/></span><span><strong>WhatsApp</strong><small>Atendimento e artes</small></span><ArrowRight size={16}/></Link>
                <Link to="/vitrine-banner" className="sm-next-module sm-next-violet"><span className="sm-next-icon"><Film size={23}/></span><span><strong>Vitrines</strong><small>Artes com sua marca</small></span><ArrowRight size={16}/></Link>
                <Link to="/vitrine-precos" className="sm-next-module"><span className="sm-next-icon"><Zap size={23}/></span><span><strong>Tabela de preços</strong><small>Divulgue suas ofertas</small></span><ArrowRight size={16}/></Link>
                <Link to="/app/tvplus-express" className="sm-next-module sm-next-gold"><span className="sm-next-icon"><Zap size={23}/></span><span><strong>TV+ Express</strong><small>Central de códigos</small></span><ArrowRight size={16}/></Link>
              </div>
              <div className="sm-next-console-foot"><ShieldCheck size={17}/> Recursos integrados para sua operação <span>SM / 2.0</span></div>
            </div>
          </div>
        </div>
      </section>
      <nav className="sm-next-jump" aria-label="Conheça os recursos">
        <a href="#novidade-ativacao-aplicativos"><Tv size={18}/> Aplicativos</a><a href="#novidade-whatsapp"><MessageCircle size={18}/> WhatsApp</a><a href="#novidades-vitrines"><Film size={18}/> Vitrines</a><a href="#recursos"><Activity size={18}/> Benefícios</a><a href="#precos"><Zap size={18}/> Planos</a>
      </nav>

      {/* Novidade: avisos e artes do dia no WhatsApp. */}
      <section id="novidade-whatsapp" aria-labelledby="novidade-whatsapp-titulo" className="relative isolate overflow-hidden border-b border-emerald-400/30 bg-gradient-to-r from-[#032b1f] via-[#06261f] to-[#0b1d33] px-4 py-7 text-white sm:py-9">
        <div aria-hidden="true" className="sm-home-glow pointer-events-none absolute -left-20 -top-24 h-72 w-72 rounded-full bg-emerald-400/20 blur-[100px]" />
        <div className="relative mx-auto flex max-w-6xl flex-col items-center justify-between gap-5 text-center lg:flex-row lg:text-left">
          <div className="flex flex-col items-center gap-4 lg:flex-row lg:items-start">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#25d366] text-white shadow-[0_10px_30px_rgba(37,211,102,.35)]"><MessageCircle className="h-8 w-8" /></span>
            <div>
              <p className="text-xs font-extrabold uppercase tracking-widest text-emerald-300">📲 Novidade · Agora no WhatsApp</p>
              <h2 id="novidade-whatsapp-titulo" className="mt-1 text-2xl font-black leading-tight sm:text-3xl">Avisos e artes do dia direto no seu WhatsApp</h2>
              <p className="mt-2 max-w-2xl text-sm text-slate-200">⏰ Lembrete da assinatura · ✅ ativação de aplicativos · ⚽ jogos do dia e 🔥 <b>Destaque da Rodada</b> com a sua logo e o seu número. Você escolhe o que receber e o tema da arte.</p>
            </div>
          </div>
          <Link to="/app/whatsapp" className="shrink-0 rounded-xl bg-[#25d366] px-6 py-3 font-extrabold text-slate-950 hover:bg-emerald-400">Ativar no WhatsApp</Link>
        </div>
      </section>

      {/* Novidade comercial na abertura, com logos e preços confirmados no catálogo. */}
      <section id="novidade-ativacao-aplicativos" aria-labelledby="novidade-ativacao-aplicativos-titulo" className="relative isolate overflow-hidden border-y border-blue-400/20 bg-gradient-to-b from-[#050c1c] via-[#0a1e3c] to-[#07152c] py-14 text-white sm:py-20">
        <div aria-hidden="true" className="sm-home-glow pointer-events-none absolute -right-24 -top-28 h-[420px] w-[420px] rounded-full bg-blue-500/15 blur-[110px]" />
        <div aria-hidden="true" className="sm-home-glow pointer-events-none absolute -bottom-32 left-12 h-72 w-72 rounded-full bg-cyan-400/10 blur-[100px]" />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-cyan-300/30 bg-cyan-300/10 px-4 py-2 text-xs font-extrabold uppercase tracking-[.16em] text-cyan-200"><Zap size={15} /> Novidade no Stream Monitor</span>
            <h1 id="novidade-ativacao-aplicativos-titulo" className="mt-5 text-3xl font-black leading-tight tracking-tight sm:text-4xl lg:text-5xl">Ativação de aplicativos IPTV com <span className="bg-gradient-to-r from-cyan-300 to-blue-400 bg-clip-text text-transparent">Pix pelo site ou Telegram.</span></h1>
            <p className="mt-4 text-sm leading-7 text-slate-300 sm:text-base">Escolha o reprodutor, informe o MAC do dispositivo e solicite o Pix pelo site ou diretamente no bot do Telegram. Após a confirmação do pagamento, a solicitação de ativação é enviada automaticamente.</p>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[{name:"IBO PLAYER",logo:"https://eelbsrenwvjazertgdok.supabase.co/storage/v1/object/public/ativeapp/app-details1704893631925x176586575932592640_app_1785258747787.jpg",price:"R$ 12,70",subtitle:"Licença do aplicativo",abbrev:"IBO",featured:true},{name:"BOB PLAYER",logo:"https://eelbsrenwvjazertgdok.supabase.co/storage/v1/object/public/ativeapp/app-details1704894163703x920138830586853900_app_1785276600409.jpg",price:"R$ 12,99",subtitle:"Licença do aplicativo",abbrev:"BOB",featured:false},{name:"SMARTONE IPTV",logo:"https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052735413x517835630117172740/SMARTONE%20IPTV.png",price:"R$ 17,90",subtitle:"Licença do aplicativo",abbrev:"S1",featured:false},{name:"9XTREAM 4K PLAYER",logo:"https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1747326312055x149432657602591700/logo%209xtream%204k%20player.png",price:"R$ 12,99",subtitle:"Licença do aplicativo",abbrev:"9X",featured:false},{name:"A PLUS PLAYER",logo:"https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721051046457x611743274930799900/A%20plus%20Player.png",price:"R$ 8,90",subtitle:"Licença do aplicativo",abbrev:"A+",featured:false}].map((app) => (
              <article key={app.name} className="group flex flex-col rounded-2xl border border-blue-300/20 bg-white/[.045] p-5 shadow-[0_18px_35px_rgba(0,0,0,.2)] transition-all hover:-translate-y-1 hover:border-cyan-300/50 hover:bg-blue-400/[.08]">
                <div className="flex items-start justify-between gap-3">
                  <span className="flex h-[86px] w-[86px] shrink-0 items-center justify-center rounded-2xl border border-blue-300/20 bg-[#0a1730] p-2 shadow-inner shadow-black/20">
                    <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-xl bg-white p-1.5">
                      <img
                        src={app.logo}
                        alt={`Logo do aplicativo ${app.name}`}
                        width={72}
                        height={72}
                        loading="lazy" decoding="async" fetchPriority="low"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-contain"
                        onError={(e) => { e.currentTarget.style.display = "none"; }}
                      />
                    </span>
                  </span>
                  {app.featured && <span className="rounded-full border border-cyan-300/25 bg-cyan-300/10 px-2 py-1 text-[10px] font-black uppercase tracking-widest text-cyan-200">Destaque</span>}
                </div>
                <h3 className="mt-5 min-h-12 text-base font-extrabold leading-snug">{app.name}</h3>
                <p className="mt-1 text-xs text-slate-400">{app.subtitle}</p>
                <p className="mt-auto pt-6 text-2xl font-black tracking-tight text-white">{app.price}</p>
              </article>
            ))}
          </div>
          <div className="mt-8 flex flex-col items-center justify-center gap-4 text-center">
            <div className="flex w-full flex-col items-center justify-center gap-3 sm:flex-row">
              <Link to="/ativacao-de-aplicativos" hash="catalogo" className="inline-flex min-h-12 w-full max-w-xs items-center justify-center gap-2 rounded-xl bg-blue-500 px-6 py-3 text-sm font-extrabold text-white shadow-lg shadow-blue-500/20 transition-colors hover:bg-blue-400 sm:w-auto">
                Ver aplicativos e preços <ArrowRight size={18} />
              </Link>
              <a href="https://t.me/MonitordeFluxoBot" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 w-full max-w-xs items-center justify-center gap-2 rounded-xl border border-blue-300/35 bg-blue-500/10 px-6 py-3 text-sm font-extrabold text-white transition-colors hover:bg-blue-500/20 sm:w-auto">
                <Send size={18}/> Ativar pelo Telegram
              </a>
            </div>
            <p className="text-sm font-semibold text-cyan-200">Ativação exclusiva para clientes com assinatura ativa ou créditos válidos de revenda.</p>
            <div className="space-y-2"><p className="text-sm text-slate-300">Consulte licenças e preços de IBO Player, BOB Player, SmartOne e outros aplicativos. Pague pelo Pix e acompanhe as solicitações pela sua conta ativa.</p><div className="flex flex-wrap gap-x-4 gap-y-2"><Link to="/ativacao-de-aplicativos" className="text-sm font-semibold text-cyan-300 underline underline-offset-4">Ativação de aplicativos com Pix</Link><a href="/ativar-ibo-player" className="text-sm text-cyan-300 underline underline-offset-4">Ativar IBO Player</a><a href="/ativacao-aplicativos-telegram" className="text-sm text-cyan-300 underline underline-offset-4">Ativação pelo Telegram</a></div></div>
            <p className="max-w-2xl text-xs leading-5 text-slate-400">Mais aplicativos com preços configurados estão disponíveis na central de ativações. Licenças dos reprodutores não incluem canais, filmes, séries ou assinatura de conteúdo. Confira o valor vigente no painel.</p>
          </div>
        </div>
      </section>

      <SportsVitrineUpdates />

      <section id="precos" aria-labelledby="plano-mensal-title" className="relative overflow-hidden border-b border-blue-500/15 bg-gradient-to-br from-[#091930] via-[#0b2042] to-[#081120] py-16 text-white sm:py-20">
        <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 sm:px-6 lg:grid-cols-[1fr_0.9fr]">
          <div>
            <span className="inline-flex rounded-full border border-cyan-400/30 bg-cyan-500/10 px-4 py-1.5 text-xs font-black uppercase tracking-wider text-cyan-200">Plano mensal Stream Monitor</span>
            <h2 id="plano-mensal-title" className="mt-5 text-3xl font-black tracking-tight sm:text-4xl">Sua assinatura por apenas R$ 15,00 por mês.</h2>
            <p className="mt-4 max-w-xl text-base leading-7 text-slate-300">O novo preço fixo vale para todos os clientes, inclusive nas renovações. Ativação de aplicativos, carteira de saldo e vitrines de banners em uma única plataforma.</p>
            <div className="mt-6 grid gap-3 text-sm text-slate-200 sm:grid-cols-2">
              {["Central de ativação de aplicativos","Vitrines de banners e artes","Carteira de saldo e pedidos","Atendimento via WhatsApp e Telegram"].map(item=>
                <p key={item} className="flex items-center gap-2"><CheckCircle2 size={17} className="shrink-0 text-cyan-400"/>{item}</p>
              )}
            </div>
          </div>
          <div className="rounded-[28px] border border-blue-400/40 bg-[#061225] p-6 shadow-[0_22px_65px_rgba(25,90,220,.26)] sm:p-8">
            <p className="text-xs font-bold uppercase tracking-[.18em] text-blue-200">Mensalidade com preço fixo</p>
            <div className="mt-2 flex items-end gap-2">
              <span className="text-xl font-semibold text-white">R$</span>
              <span className="text-6xl font-black tabular-nums tracking-tight text-white sm:text-7xl">{FIRST_MONTH_OFFER.priceCents / 100}</span>
              <span className="mb-2 text-2xl font-bold text-white">,00</span>
              <span className="mb-2 text-sm font-semibold text-slate-300">por mês</span>
            </div>
            <p className="mt-3 text-sm text-slate-300">R$ 15,00 a cada 30 dias, tanto na primeira assinatura quanto nas renovações.</p>
            <Link to="/auth" search={{tab:"signup"}} className="mt-7 block">
              <Button size="lg" className="min-h-14 w-full rounded-2xl bg-blue-500 px-4 text-sm font-extrabold text-white shadow-lg shadow-blue-500/25 hover:bg-blue-400 sm:text-lg">
                Cadastre-se · R$ 15/mês <ArrowRight size={20} className="ml-2"/>
              </Button>
            </Link>
            <p className="mt-3 text-center text-xs leading-5 text-slate-400">Confira o valor no painel antes do pagamento.</p>
          </div>
        </div>
      </section>

      <section id="novidades-vitrines" aria-labelledby="titulo-novas-vitrines" className="relative overflow-hidden border-y border-blue-400/20 bg-gradient-to-b from-[#07172d] via-[#0a1935] to-background py-14 sm:py-20">
        <div aria-hidden="true" className="sm-home-glow pointer-events-none absolute -top-36 right-0 h-96 w-96 rounded-full bg-blue-600/15 blur-3xl" />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6">
          <div className="mx-auto mb-9 max-w-3xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-4 py-1.5 text-xs font-extrabold uppercase tracking-[.16em] text-cyan-300">
              <Zap size={14} /> Nova atualização disponível
            </span>
            <h2 id="titulo-novas-vitrines" className="mt-5 text-3xl font-black tracking-tight text-white sm:text-4xl lg:text-5xl">
              Sua divulgação agora tem outra cara.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-300 sm:text-base">
              Conheça a <strong className="text-white">Vitrine IA</strong> e a <strong className="text-white">Vitrine Banner</strong>: duas formas de criar artes profissionais de filmes e séries com a identidade da sua revenda.
            </p>
          </div>

          <div className="grid items-stretch gap-5 lg:grid-cols-2">
            <article className="group overflow-hidden rounded-3xl border border-cyan-400/30 bg-[#071126]/95 shadow-[0_18px_70px_rgba(0,0,0,.3)]">
              <div className="relative overflow-hidden bg-[#051022] p-3 sm:p-5">
                <img src="/api/public/vitrine-exemplos/como-magica" alt="Exemplo real de Vitrine IA com arte cinematográfica de Como Mágica, capa e descrição da obra" width={1080} height={1080} loading="lazy" decoding="async" fetchPriority="low" className="mx-auto aspect-square w-full max-w-[440px] rounded-2xl object-contain shadow-2xl transition-transform duration-500 group-hover:scale-[1.015]" />
                <span className="absolute left-6 top-6 rounded-full border border-cyan-300/35 bg-[#07172f]/90 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-200">Criado com IA</span>
              </div>
              <div className="space-y-4 p-6 sm:p-7">
                <div className="flex items-center gap-3 text-cyan-300"><Cpu size={24} /><h3 className="text-2xl font-black text-white">Vitrine IA</h3></div>
                <p className="text-sm leading-relaxed text-slate-300">A inteligência artificial cria o cenário da arte conforme o filme ou série escolhido. Personalize com sua marca e produza uma divulgação única.</p>
                <p className="text-sm font-semibold text-cyan-200">5 créditos de geração por dia para cada revendedor.</p>
                <Link to="/vitrine-ai" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-500 px-5 py-3 text-sm font-bold text-white transition hover:bg-blue-400">
                  Acessar Vitrine IA <ArrowRight size={17} />
                </Link>
              </div>
            </article>

            <article className="group overflow-hidden rounded-3xl border border-blue-400/25 bg-[#071126]/95 shadow-[0_18px_70px_rgba(0,0,0,.3)]">
              <div className="relative overflow-hidden bg-[#051022] p-3 sm:p-5">
                <img src="https://assets.streammonitor.site/Tres-Horas-Para-Viver-1080x1350.png" onError={e=>{const img=e.currentTarget;if(!img.dataset.fallback){img.dataset.fallback="1";img.src="/examples/vitrine-banner-dispositivos.svg";}}} alt="Exemplo de Vitrine Banner: Três Horas Para Viver, com sinopse, dispositivos compatíveis e contato WhatsApp" width={1080} height={1350} loading="lazy" decoding="async" fetchPriority="low" className="mx-auto aspect-[4/5] w-full max-w-[440px] rounded-2xl object-contain shadow-2xl transition-transform duration-500 group-hover:scale-[1.015]" />
                <span className="absolute left-6 top-6 rounded-full border border-blue-300/35 bg-[#07172f]/90 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-blue-200">Criações ilimitadas</span>
              </div>
              <div className="space-y-4 p-6 sm:p-7">
                <div className="flex items-center gap-3 text-blue-300"><Film size={24} /><h3 className="text-2xl font-black text-white">Vitrine Banner</h3></div>
                <p className="text-sm leading-relaxed text-slate-300">Escolha o filme ou série e gere seu banner com capa, informações da obra, sua logo e WhatsApp. Simples, rápido e profissional.</p>
                <p className="text-sm font-semibold text-cyan-200">Quantas artes quiser, sem consumir créditos de IA.</p>
                <Link to="/vitrine-banner" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-blue-300/40 bg-blue-500/15 px-5 py-3 text-sm font-bold text-white transition hover:bg-blue-500/30">
                  Acessar Vitrine Banner <ArrowRight size={17} />
                </Link>
              </div>
            </article>
          </div>

          <p className="mt-9 text-center text-sm font-bold tracking-wide text-blue-200">STREAM MONITOR — SEMPRE INOVANDO.</p>
        </div>
      </section>

      <section id="recursos" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
        <h2 className="text-3xl font-bold text-center mb-12">Por que usar o Stream Monitor?</h2>
        <div className="grid md:grid-cols-3 gap-6">
          <Feature icon={<Tv className="h-5 w-5" />} title="Ativação de aplicativos" desc="Consulte licenças e faça pedidos de ativação com pagamento via Pix." />
          <Feature icon={<Zap className="h-5 w-5" />} title="Carteira de saldo" desc="Adicione saldo e agilize novos pedidos de ativação." />
          <Feature icon={<Film className="h-5 w-5" />} title="Vitrine de banners" desc="Crie artes de filmes, séries e novidades com a sua identidade visual." />
          <Feature icon={<Activity className="h-5 w-5" />} title="Artes esportivas" desc="Personalize conteúdos de futebol, basquete e UFC." />
          <Feature icon={<MessageCircle className="h-5 w-5" />} title="WhatsApp e Telegram" desc="Receba lembretes, acompanhe pedidos e configure o envio de artes." />
          <Feature icon={<ShieldCheck className="h-5 w-5" />} title="Tudo em um painel" desc="Organize sua operação e use os recursos disponíveis para sua revenda." />
        </div>
      </section>

      {isChristmasQuarterlyPromoActive() && (
        <section aria-label="Promoção de Natal" className="border-y border-emerald-400/30 bg-gradient-to-r from-red-950 via-slate-950 to-emerald-950 px-4 py-7 text-white sm:py-10">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-5 text-center sm:flex-row sm:text-left">
            <div><p className="text-xs font-extrabold uppercase tracking-widest text-amber-300">🎄 Especial de Natal · Stream Monitor</p><h2 className="mt-2 text-3xl font-black sm:text-4xl">3 meses por apenas R$ 50,00</h2><p className="mt-2 text-sm text-slate-200"><span className="line-through">De R$ 65,00</span> · Economize R$ 15,00. Para clientes novos, ativos e inativos. Até 15/12/2026 às 23h59 (Brasília).</p></div>
            <Link to="/app/subscription" className="shrink-0 rounded-xl bg-emerald-500 px-6 py-3 font-extrabold text-slate-950 hover:bg-emerald-400">Aproveitar promoção</Link>
          </div>
        </section>
      )}


      <section className="max-w-4xl mx-auto px-4 sm:px-6 py-16 sm:py-20 border-t border-border/60" itemScope itemType="https://schema.org/FAQPage">
        <h2 className="text-3xl font-bold text-center mb-12 text-primary">Perguntas Frequentes (FAQ)</h2>
        <div className="space-y-6">
          <FaqItem question="O que é o Stream Monitor?" answer="Uma plataforma para ativação de aplicativos, carteira de saldo e criação de artes personalizadas para revendedores." />
          <FaqItem question="Como ativar aplicativos?" answer="Acesse a central de ativação, escolha o aplicativo e preencha os dados solicitados. Pague via Pix ou com o saldo disponível na carteira." />
          <FaqItem question="Posso criar banners com minha marca?" answer="Sim. Use as vitrines de filmes, séries, esportes e tabelas de preços para personalizar suas artes." />
          <FaqItem question="Posso receber novidades no WhatsApp e Telegram?" answer="Sim! Configure os canais disponíveis no seu painel para receber lembretes, confirmações de pedidos e artes." />
          <FaqItem question="Quanto custa o plano mensal?" answer="O plano mensal custa R$ 15,00 por 30 dias, para novos clientes e renovações." />
          <FaqItem question="Como contratar?" answer="Crie sua conta gratuitamente, acesse Minha Assinatura e escolha o plano mensal ou outra opção disponível no painel." />
        </div>
      </section>

      <section className="relative isolate overflow-hidden border-y border-blue-500/15 bg-[#071225]">
        <div className="sm-home-glow pointer-events-none absolute -right-36 -top-44 h-[440px] w-[440px] rounded-full bg-blue-600/20 blur-[110px]" />
        <div className="sm-home-glow pointer-events-none absolute -bottom-48 -left-40 h-[420px] w-[420px] rounded-full bg-blue-700/20 blur-[110px]" />
        <div className="relative mx-auto max-w-5xl px-5 py-16 text-center sm:px-8 sm:py-24">
          <div className="mx-auto mb-7 flex h-14 w-14 items-center justify-center rounded-2xl border border-blue-400/30 bg-blue-500/15 text-blue-400 shadow-lg shadow-blue-600/10">
            <Activity className="h-7 w-7" />
          </div>
          <h2 className="mx-auto max-w-3xl text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl">
            Pronto para profissionalizar <span className="text-blue-400">sua operação?</span>
          </h2>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
            Centralize suas ativações, organize suas compras e divulgue sua revenda com artes profissionais.
          </p>
          <div className="mx-auto mt-9 flex w-full max-w-md flex-col justify-center gap-3 sm:max-w-none sm:flex-row">
            <Link to="/auth" search={{tab:"signup"}} className="w-full sm:w-auto">
              <Button size="lg" className="h-12 w-full rounded-xl bg-blue-600 px-8 font-semibold text-white shadow-lg shadow-blue-600/20 hover:bg-blue-500 sm:w-auto">
                Começar agora <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
            <a href="https://t.me/+RId642Ac4AFkOWFh" target="_blank" rel="noopener noreferrer" className="w-full sm:w-auto">
              <Button size="lg" variant="outline" className="h-12 w-full rounded-xl border-blue-300/30 bg-white/5 px-7 text-white hover:bg-white/10 hover:text-white sm:w-auto">
                <Send className="mr-2 h-4 w-4" /> Canal de Novidades
              </Button>
            </a>
          </div>
        </div>
      </section>

      <footer className="border-t border-white/10 bg-[#050C19] text-slate-300">
        <div className="mx-auto grid max-w-6xl gap-10 px-6 py-12 sm:grid-cols-2 sm:px-8 lg:grid-cols-[1.5fr_1fr_1fr] lg:gap-14 lg:py-16">
          <div className="space-y-4">
            <div className="flex items-center gap-3 text-white">
              <Activity className="h-7 w-7 text-blue-400" />
              <span className="text-xl font-extrabold tracking-tight">stream<span className="text-blue-400">monitor</span></span>
            </div>
            <p className="max-w-xs text-sm leading-relaxed text-slate-400">Ativação de aplicativos, carteira de saldo e criação de artes em uma única plataforma.</p>
          </div>
          <div>
            <h3 className="mb-4 text-xs font-bold uppercase tracking-[.16em] text-white">Plataforma</h3>
            <nav aria-label="Links da plataforma" className="grid gap-3 text-sm">
              <Link to="/vitrine-banner" className="w-fit hover:text-blue-400">Vitrine de banners</Link>
              <Link to="/vitrine-futebol" className="w-fit hover:text-blue-400">Artes esportivas</Link>
              <Link to="/app/whatsapp" className="w-fit hover:text-blue-400">WhatsApp automático</Link>
              <Link to="/ativacao-de-aplicativos" className="w-fit hover:text-blue-400">Ativação de aplicativos</Link><a href="/ativar-smartone" className="w-fit hover:text-blue-400">Ativar SmartOne IPTV</a><a href="/ativar-bob-player" className="w-fit hover:text-blue-400">Ativar BOB Player</a><a href="/ativar-9xtream" className="w-fit hover:text-blue-400">Ativar 9Xtream</a>
            </nav>
          </div>
          <div>
            <h3 className="mb-4 text-xs font-bold uppercase tracking-[.16em] text-white">Links úteis</h3>
            <nav aria-label="Links úteis" className="grid gap-3 text-sm">
              <Link to="/auth" className="w-fit hover:text-blue-400">Entrar na plataforma</Link>
              <a href="https://t.me/+RId642Ac4AFkOWFh" target="_blank" rel="noopener noreferrer" className="w-fit hover:text-blue-400">Telegram</a>
              <Link to="/privacidade" className="w-fit hover:text-blue-400">Privacidade e anúncios</Link>
              <a href="/es" hrefLang="es" lang="es" className="w-fit hover:text-blue-400">Español</a>
              <a href="/en" hrefLang="en" lang="en" className="w-fit hover:text-blue-400">English</a>
            </nav>
          </div>
        </div>
        <div className="border-t border-white/10 px-6 py-5 text-center text-xs text-slate-500">
          © {new Date().getFullYear()} Stream Monitor. Todos os direitos reservados.
          <span className="mx-2" aria-hidden="true">·</span>
          Dados esportivos: <a href="https://sportscore.com/" rel="dofollow" target="_blank"
            className="text-slate-400 underline-offset-2 hover:text-blue-300 hover:underline"
            title="Sports data by SportScore">Powered by SportScore</a>
        </div>
      </footer>

      </main>
    </div>
  );
}


function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="text-center">
      <div className="text-3xl font-bold text-primary mb-1">{value}</div>
      <div className="text-xs uppercase tracking-wider text-muted-foreground">{label}</div>
    </div>
  );
}

function FaqItem({ question, answer }: { question: string; answer: string }) {
  return (
    <div className="rounded-xl border border-border/60 bg-card/40 p-6 shadow-sm hover:shadow-md transition-shadow">
      <h3 className="font-bold mb-2 flex items-center gap-2 text-primary" itemProp="mainEntity" itemScope itemType="https://schema.org/Question">
        <span className="h-2 w-2 rounded-full bg-primary" />
        <span itemProp="name">{question}</span>
      </h3>
      <div itemProp="acceptedAnswer" itemScope itemType="https://schema.org/Answer">
        <p className="text-sm text-muted-foreground leading-relaxed" itemProp="text">{answer}</p>
      </div>
    </div>
  );
}

function Feature({ icon, title, desc }: { icon: React.ReactNode; title: string; desc: string }) {
  return (
    <div className="rounded-xl border border-border/60 bg-card/60 p-6 hover:border-primary/50 transition-colors">
      <div className="h-10 w-10 rounded-lg bg-accent flex items-center justify-center text-primary mb-4">{icon}</div>
      <h3 className="font-semibold mb-2">{title}</h3>
      <p className="text-sm text-muted-foreground">{desc}</p>
    </div>
  );
}


