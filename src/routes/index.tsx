import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useRef } from "react";
import { Activity, ArrowRight, ServerIcon, Bell, Globe, Zap, ShieldCheck, LineChart, Send, BookOpen, UserCheck, TrendingUp, Search, Film, Tv, CheckCircle2, Cpu, PlayCircle, Play, Pause, Volume2, VolumeX, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isChristmasQuarterlyPromoActive } from "@/lib/payments";
import {RxPurplePartnership} from "@/components/landing/rx-purple-partnership";
import {SportsVitrineUpdates} from "@/components/landing/sports-vitrine-updates";
import { LanguageSwitcher } from "@/components/i18n/language-switcher";
import { hreflangLinks } from "@/lib/i18n/public-pages";

import { FIRST_MONTH_OFFER } from "@/lib/first-month-offer";


export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Ativação de Aplicativos e Monitoramento IPTV | Stream Monitor" },
      { name: "description", content: "Ativação de aplicativos IPTV via Pix para revendedores: consulte licenças de IBO Player, BOB Player e SmartOne. Monitoramento DNS e alertas no Telegram." },
      { property: "og:title", content: "Stream Monitor | Monitoramento de Servidores IPTV" },
      { property: "og:description", content: "Monitoramento IPTV para revendedores: servidores, DNS, latência e alertas no Telegram. Conheça a plataforma." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://streammonitor.site" },
      { property: "og:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/zowG5KmEoBQiJwfUQDz2ZUEdQ2a2/social-images/social-1783131758542-ChatGPT_Image_3_de_jul._de_2026,_23_22_19.webp" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Stream Monitor | Monitoramento Profissional" },
      { name: "twitter:description", content: "Evite quedas no seu servidor IPTV com nosso monitoramento inteligente." },
      { name: "twitter:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/zowG5KmEoBQiJwfUQDz2ZUEdQ2a2/social-images/social-1783131758542-ChatGPT_Image_3_de_jul._de_2026,_23_22_19.webp" },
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
            <Link to="/blog" className="hidden sm:inline-flex">
              <Button variant="ghost" size="sm" className="gap-2">
                <BookOpen className="h-4 w-4" />Blog
              </Button>
            </Link>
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
            <p>Ative aplicativos, crie artes profissionais e acompanhe seus servidores. Tudo em uma única plataforma, com a praticidade do WhatsApp e Telegram.</p>
            <div className="sm-next-actions">
              <Link to="/auth" search={{tab:"signup"}} className="sm-next-primary">Criar minha conta <ArrowRight size={19}/></Link>
              <Link to="/ativacao-de-aplicativos" className="sm-next-secondary">Explorar aplicativos</Link>
            </div>
            <div className="sm-next-trust"><span><CheckCircle2 size={15}/> Pagamentos via Pix</span><span><CheckCircle2 size={15}/> Alertas automáticos</span></div>
          </div>
          <div className="sm-next-console">
            <div className="sm-next-console-top"><span><Activity size={20}/> <strong>stream<span>monitor</span></strong></span><small>SEU ESPAÇO DE TRABALHO</small></div>
            <div className="sm-next-console-body">
              <div className="sm-next-console-head"><p>Central de soluções</p><span>01 — EXPLORE</span></div>
              <div className="sm-next-modules">
                <Link to="/ativacao-de-aplicativos" className="sm-next-module sm-next-module-main"><span className="sm-next-icon"><Tv size={25}/></span><span><strong>Ativação de aplicativos</strong><small>Licenças · Pix · Carteira</small></span><ArrowRight size={18}/></Link>
                <Link to="/app/whatsapp" className="sm-next-module sm-next-green"><span className="sm-next-icon"><MessageCircle size={23}/></span><span><strong>WhatsApp</strong><small>Alertas e artes</small></span><ArrowRight size={16}/></Link>
                <Link to="/vitrine-banner" className="sm-next-module sm-next-violet"><span className="sm-next-icon"><Film size={23}/></span><span><strong>Vitrines</strong><small>Artes com sua marca</small></span><ArrowRight size={16}/></Link>
                <Link to="/monitoramento-dns" className="sm-next-module"><span className="sm-next-icon"><Globe size={23}/></span><span><strong>DNS Radar</strong><small>Diagnóstico e alertas</small></span><ArrowRight size={16}/></Link>
                <Link to="/app/tvplus-express" className="sm-next-module sm-next-gold"><span className="sm-next-icon"><Zap size={23}/></span><span><strong>TV+ Express</strong><small>Central de códigos</small></span><ArrowRight size={16}/></Link>
              </div>
              <div className="sm-next-console-foot"><ShieldCheck size={17}/> Recursos integrados para sua operação <span>SM / 2.0</span></div>
            </div>
          </div>
        </div>
      </section>
      <nav className="sm-next-jump" aria-label="Conheça os recursos">
        <a href="#novidade-ativacao-aplicativos"><Tv size={18}/> Aplicativos</a><a href="#novidade-whatsapp"><MessageCircle size={18}/> WhatsApp</a><a href="#novidades-vitrines"><Film size={18}/> Vitrines</a><a href="#recursos"><Activity size={18}/> Monitoramento</a><a href="#precos"><Zap size={18}/> Planos</a>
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
              <p className="mt-2 max-w-2xl text-sm text-slate-200">🔴 Servidor caiu e 🟢 voltou · ⏰ lembrete da assinatura · ✅ ativação de aplicativos · ⚽ jogos do dia e 🔥 <b>Destaque da Rodada</b> com a sua logo e o seu número. Você escolhe o que receber e o tema da arte.</p>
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
            {[{name:"IBO PLAYER",logo:"https://eelbsrenwvjazertgdok.supabase.co/storage/v1/object/public/ativeapp/app-details1704893631925x176586575932592640_app_1785258747787.jpg",price:"R$ 12,70",subtitle:"Licença do aplicativo",abbrev:"IBO",featured:true},{name:"BOB PLAYER",logo:"https://eelbsrenwvjazertgdok.supabase.co/storage/v1/object/public/ativeapp/app-details1704894163703x920138830586853900_app_1785276600409.jpg",price:"R$ 12,99",subtitle:"Licença do aplicativo",abbrev:"BOB",featured:false},{name:"SMARTONE IPTV",logo:"https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052735413x517835630117172740/SMARTONE%20IPTV.png",price:"R$ 12,99",subtitle:"Licença do aplicativo",abbrev:"S1",featured:false},{name:"9XTREAM 4K PLAYER",logo:"https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1747326312055x149432657602591700/logo%209xtream%204k%20player.png",price:"R$ 12,99",subtitle:"Licença do aplicativo",abbrev:"9X",featured:false},{name:"A PLUS PLAYER",logo:"https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721051046457x611743274930799900/A%20plus%20Player.png",price:"R$ 8,90",subtitle:"Licença do aplicativo",abbrev:"A+",featured:false}].map((app) => (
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
            <h2 id="plano-mensal-title" className="mt-5 text-3xl font-black tracking-tight sm:text-4xl">Seu primeiro mês por apenas R$ 15,00.</h2>
            <p className="mt-4 max-w-xl text-base leading-7 text-slate-300">Faça seu primeiro cadastro e aproveite a oferta de boas-vindas no plano mensal. Ativações de aplicativos, vitrines e monitoramento em uma única plataforma.</p>
            <div className="mt-6 grid gap-3 text-sm text-slate-200 sm:grid-cols-2">
              {["Monitoramento DNS e disponibilidade","Alertas automáticos no Telegram","Histórico de incidentes e diagnósticos","Painel leve para revendedores"].map(item=>
                <p key={item} className="flex items-center gap-2"><CheckCircle2 size={17} className="shrink-0 text-cyan-400"/>{item}</p>
              )}
            </div>
          </div>
          <div className="rounded-[28px] border border-blue-400/40 bg-[#061225] p-6 shadow-[0_22px_65px_rgba(25,90,220,.26)] sm:p-8">
            <p className="text-xs font-bold uppercase tracking-[.18em] text-blue-200">Oferta de boas-vindas · primeiro mês</p>
            <div className="mt-4 flex flex-wrap items-center gap-3"><span className="text-lg font-semibold text-slate-400 line-through">R$ 25,00</span><span className="rounded-full bg-emerald-400/15 px-3 py-1 text-xs font-black text-emerald-300">40% OFF</span></div>
            <div className="mt-2 flex items-end gap-2">
              <span className="text-xl font-semibold text-white">R$</span>
              <span className="text-6xl font-black tabular-nums tracking-tight text-white sm:text-7xl">{FIRST_MONTH_OFFER.priceCents / 100}</span>
              <span className="mb-2 text-2xl font-bold text-white">,00</span>
              <span className="mb-2 text-sm font-semibold text-slate-300">no primeiro mês</span>
            </div>
            <p className="mt-3 text-sm text-slate-300">Primeiros 30 dias por R$ 15,00. Depois, R$ 25,00/mês. Oferta para novos cadastros elegíveis, sem assinatura paga anterior.</p>
            <Link to="/auth" search={{tab:"signup"}} className="mt-7 block">
              <Button size="lg" className="min-h-14 w-full rounded-2xl bg-blue-500 px-4 text-sm font-extrabold text-white shadow-lg shadow-blue-500/25 hover:bg-blue-400 sm:text-lg">
                Cadastre-se · primeiro mês R$ 15 <ArrowRight size={20} className="ml-2"/>
              </Button>
            </Link>
            <p className="mt-3 text-center text-xs leading-5 text-slate-400">A elegibilidade e o valor final são confirmados no painel antes do pagamento.</p>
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

      <section className="sm-hero sm-landing-hero relative isolate overflow-hidden border-b border-blue-400/10">
        <div aria-hidden="true" className="sm-hero-grid pointer-events-none absolute inset-0" />
        <div aria-hidden="true" className="sm-home-glow pointer-events-none absolute -right-32 -top-28 h-[500px] w-[500px] rounded-full bg-blue-500/15 blur-[110px]" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-9 px-4 pb-14 pt-12 sm:gap-12 sm:px-8 sm:pb-20 sm:pt-20 lg:grid-cols-[1fr_1fr] lg:gap-14 lg:py-24">
          <div className="sm-hero-copy min-w-0">
            <div className="sm-hero-badge mb-6 inline-flex max-w-full items-center gap-2 rounded-full border border-blue-400/25 bg-blue-500/10 px-3.5 py-2 text-[10px] font-bold uppercase tracking-[.12em] text-blue-300 sm:text-xs">
              <Activity className="h-4 w-4 shrink-0" /> <span>Inteligência para sua operação</span>
            </div>
            <h2 className="sm-hero-heading max-w-[730px] text-[clamp(2.65rem,7.8vw,5rem)] font-black leading-[1.045] tracking-[-.065em] text-foreground">
              Seu servidor caiu?
              <span className="mt-2 block bg-gradient-to-r from-blue-400 via-blue-500 to-cyan-300 bg-clip-text text-transparent">Descubra antes que seus clientes reclamem.</span>
            </h2>
            <p className="mt-6 max-w-xl text-[15px] leading-7 text-muted-foreground sm:text-lg sm:leading-8">
              Monitore DNS, disponibilidade e latência dos seus servidores. Receba alertas no Telegram quando uma falha for confirmada — tudo em um painel criado para revendedores, com primeiro mês por R$ 15 para novos assinantes elegíveis e R$ 25/mês nas renovações.
            </p>
            <div className="sm-hero-actions mt-8 grid gap-3 sm:flex sm:flex-wrap">
              <Link to="/auth" search={{tab:"signup"}} className="block">
                <Button size="lg" className="sm-primary-cta h-13 w-full rounded-xl bg-blue-600 px-7 text-sm font-bold text-white shadow-lg shadow-blue-600/20 hover:bg-blue-500 sm:w-auto sm:text-base">
                  Criar minha conta <ArrowRight className="ml-1 h-4 w-4" />
                </Button>
              </Link>
              <Link to="/revendedor-stream-monitor" className="block">
                <Button variant="outline" size="lg" className="h-13 w-full rounded-xl border-blue-300/20 bg-white/[.035] px-6 text-sm font-semibold hover:bg-blue-500/10 sm:w-auto sm:text-base">
                  Soluções para revendedores
                </Button>
              </Link>
            </div>
            <div className="sm-hero-capabilities mt-8 grid grid-cols-3 gap-2 border-t border-blue-400/15 pt-6 sm:gap-4">
              {[
                { icon: <Globe className="h-4 w-4" />, label: "DNS", detail: "Disponibilidade" },
                { icon: <Zap className="h-4 w-4" />, label: "HTTP", detail: "Latência" },
                { icon: <Activity className="h-4 w-4" />, label: "IPTV", detail: "Diagnóstico" },
              ].map((item) => (
                <div key={item.label} className="min-w-0 rounded-xl border border-blue-400/10 bg-blue-500/[.035] p-3 sm:p-4">
                  <div className="mb-2 flex items-center gap-1.5 text-blue-400">{item.icon}<span className="text-sm font-bold text-foreground">{item.label}</span></div>
                  <p className="text-[11px] leading-snug text-muted-foreground sm:text-xs">{item.detail}</p>
                </div>
              ))}
            </div>
          </div>
          <div className="sm-hero-preview min-w-0">
            <div className="mb-3 flex items-center justify-between gap-3 px-1">
              <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[.13em] text-blue-300"><span className="h-2 w-2 rounded-full bg-blue-400" /> Conheça a plataforma</span>
              <span className="text-[11px] text-muted-foreground">Vídeo demonstrativo</span>
            </div>
            <PresentationVideo />
          </div>
        </div>
      </section>

      <section aria-labelledby="solucoes-monitoramento" className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
        <div className="mb-7">
          <p className="mb-2 text-xs font-bold uppercase tracking-widest text-primary">Monitoramento para sua operação</p>
          <h2 id="solucoes-monitoramento" className="text-3xl font-bold">Descubra o que está causando instabilidade nos seus servidores</h2>
          <p className="mt-3 max-w-3xl text-muted-foreground">Cada problema exige um diagnóstico diferente. Monitore a resolução de nomes, a disponibilidade da aplicação e as notificações para agir com informações verificáveis.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <Link to="/monitoramento-iptv" className="rounded-2xl border border-border/70 bg-card/50 p-6 transition-colors hover:border-primary/60">
            <h3 className="mb-2 text-xl font-bold">Monitoramento de servidores IPTV</h3>
            <p className="mb-4 text-sm leading-relaxed text-muted-foreground">Verifique o estado do servidor, latência e comportamento de endpoints autorizados. Diferencie queda geral de instabilidade da API.</p>
            <span className="font-medium text-primary">Entenda o monitoramento IPTV →</span>
          </Link>
          <Link to="/monitoramento-dns" className="rounded-2xl border border-border/70 bg-card/50 p-6 transition-colors hover:border-primary/60">
            <h3 className="mb-2 text-xl font-bold">Monitoramento DNS</h3>
            <p className="mb-4 text-sm leading-relaxed text-muted-foreground">Acompanhe resolução DNS, mudanças de IP e propagação para identificar falhas de domínio antes de confundi-las com queda de servidor.</p>
            <span className="font-medium text-primary">Verificar recursos DNS →</span>
          </Link>
          <Link to="/revendedor-stream-monitor" className="rounded-2xl border border-border/70 bg-card/50 p-6 transition-colors hover:border-primary/60">
            <h3 className="mb-2 text-xl font-bold">Sistema para revendedores IPTV</h3>
            <p className="mb-4 text-sm leading-relaxed text-muted-foreground">Organize servidores, recebimento de alertas e acompanhamento de infraestrutura em um painel pensado para revendas.</p>
            <span className="font-medium text-primary">Conhecer solução para revenda →</span>
          </Link>
        </div>
        <p className="mt-6 text-sm text-muted-foreground">Precisa investigar uma falha? Leia também <Link to="/blog/como-saber-se-servidor-iptv-caiu" className="text-primary underline">como descobrir se um servidor IPTV caiu</Link>.</p>
      </section>

      <section id="recursos" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
        <h2 className="text-3xl font-bold text-center mb-12">Por que usar o Stream Monitor?</h2>
        <div className="grid md:grid-cols-3 gap-6">
          <Feature icon={<Zap className="h-5 w-5" />} title="✅ Monitoramento 24 horas" desc="DNS, HTTP, latência e certificado SSL conferidos sem parar, de várias regiões." />
          <Feature icon={<ShieldCheck className="h-5 w-5" />} title="✅ Inteligência de diagnóstico" desc="Sistema anti-falso positivo com burst de confirmação e análise detalhada de falhas." />
          <Feature icon={<Bell className="h-5 w-5" />} title="✅ Alertas Telegram" desc="Receba notificações no Telegram após a confirmação de falhas, com histórico para investigar incidentes." />
          <Feature icon={<Activity className="h-5 w-5" />} title="✅ Monitoramento IPTV real" desc="Monitoramento dedicado de painéis IPTV com Health Score exclusivo e verificação de fluxo." />
          <Feature icon={<LineChart className="h-5 w-5" />} title="✅ Sistema para revendedores" desc="Estrutura completa para gerenciar sub-revendas com sistema de créditos independente." />
          <Feature icon={<PlayCircle className="h-5 w-5" />} title="Monitoramento e Diagnóstico" desc="Painel para acompanhamento da disponibilidade, latência e desempenho dos serviços monitorados." />
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
        <h2 className="text-3xl font-bold text-center mb-4">Mais controle para sua operação</h2>
        <p className="mx-auto mb-12 max-w-2xl text-center text-muted-foreground">Recursos que ajudam revendedores a acompanhar seus serviços e investigar instabilidades.</p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 max-w-5xl mx-auto">
          <Stat label="Disponibilidade" value="DNS e HTTP" />
          <Stat label="Alertas" value="Telegram" />
          <Stat label="Histórico" value="Incidentes" />
          <Stat label="Diagnóstico" value="IPTV" />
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

      <RxPurplePartnership />

      <section className="max-w-4xl mx-auto px-4 sm:px-6 py-16 sm:py-20 border-t border-border/60" itemScope itemType="https://schema.org/FAQPage">
        <h2 className="text-3xl font-bold text-center mb-12 text-primary">Perguntas Frequentes (FAQ)</h2>
        <div className="space-y-6">
          <FaqItem question="O que é o Stream Monitor?" answer="O Stream Monitor é uma plataforma profissional de monitoramento 24h para servidores IPTV, DNS e infraestrutura, com foco em diagnóstico de falhas e alertas após a confirmação." />
          <FaqItem question="Como funciona o monitoramento IPTV?" answer="O sistema verifica a disponibilidade da API, status de fluxos e gera um Health Score exclusivo de 0 a 100%, alertando sobre qualquer instabilidade detectada." />
          <FaqItem question="Recebo alertas no Telegram?" answer="Sim! O Stream Monitor envia notificações em tempo real no Telegram, ajudando você a identificar problemas e organizar a resposta da sua operação." />
          <FaqItem question="Posso usar para revenda?" answer="Sim, oferecemos um sistema completo para revendedores gerenciarem suas próprias redes de monitoramento com autonomia e lucratividade." />
          <FaqItem question="Quanto custa o plano mensal?" answer="O primeiro mês custa R$ 15 para novos cadastros elegíveis sem assinatura paga anterior. Depois, o plano mensal custa R$ 25 por 30 dias. Consulte sua elegibilidade no painel." />
          <FaqItem question="Como contratar?" answer="Crie sua conta gratuitamente, acesse Minha Assinatura e escolha o plano mensal ou outra opção disponível no painel. A oferta do primeiro mês aparece para contas elegíveis." />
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
            Centralize o monitoramento, acompanhe seus servidores e tenha mais controle sobre a sua infraestrutura.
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
            <p className="max-w-xs text-sm leading-relaxed text-slate-400">Tecnologia para monitorar servidores, DNS e infraestrutura em uma única plataforma.</p>
          </div>
          <div>
            <h3 className="mb-4 text-xs font-bold uppercase tracking-[.16em] text-white">Plataforma</h3>
            <nav aria-label="Links da plataforma" className="grid gap-3 text-sm">
              <Link to="/monitoramento-iptv" className="w-fit hover:text-blue-400">Monitoramento IPTV</Link>
              <Link to="/monitoramento-dns" className="w-fit hover:text-blue-400">Monitoramento DNS</Link>
              <Link to="/alertas-telegram" className="w-fit hover:text-blue-400">Alertas</Link>
              <Link to="/ativacao-de-aplicativos" className="w-fit hover:text-blue-400">Ativação de aplicativos</Link><a href="/ativar-smartone" className="w-fit hover:text-blue-400">Ativar SmartOne IPTV</a><a href="/ativar-bob-player" className="w-fit hover:text-blue-400">Ativar BOB Player</a><a href="/ativar-9xtream" className="w-fit hover:text-blue-400">Ativar 9Xtream</a>
            </nav>
          </div>
          <div>
            <h3 className="mb-4 text-xs font-bold uppercase tracking-[.16em] text-white">Links úteis</h3>
            <nav aria-label="Links úteis" className="grid gap-3 text-sm">
              <Link to="/revendedor-stream-monitor" className="w-fit hover:text-blue-400">Seja revendedor</Link>
              <Link to="/blog" className="w-fit hover:text-blue-400">Blog</Link>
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


/** The existing 16MB presentation video is the primary conversion asset.
 * It does not autoplay/download on page load, protecting mobile performance.
 */
function PresentationVideo() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState(false);

  const playVideo = async () => {
    const player = videoRef.current;
    if (!player) return;
    // Attach the media URL only in the direct user gesture; no early media requests.
    if (!player.getAttribute("src")) player.src = "/home-media/presentation-v3.mp4";
    try {
      player.muted = false;
      await player.play();
      setStarted(true);
      setPlaying(true);
      setError(false);
    } catch {
      // Some devices need muted playback before the user can enable sound.
      try {
        player.muted = true;
        await player.play();
        setMuted(true);
        setStarted(true);
        setPlaying(true);
        setError(false);
      } catch {
        setError(true);
        setPlaying(false);
      }
    }
  };

  return (
    <div className="relative min-w-0" aria-label="Vídeo de apresentação do Stream Monitor">
      <div className="sm-home-glow pointer-events-none absolute -inset-8 rounded-full bg-blue-600/15 blur-[70px]" />
      <div className="sm-preview-window relative overflow-hidden rounded-[1.35rem] border border-blue-400/25 bg-[#081223] shadow-2xl shadow-blue-600/10">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-3 sm:px-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500/20 text-blue-400"><Play className="h-4 w-4" /></span>
            Stream Monitor em ação
          </div>
          <span className="rounded-full border border-blue-400/30 bg-blue-500/10 px-2 py-1 text-[10px] font-bold text-blue-300">ASSISTA AO VÍDEO</span>
        </div>
        <div className="relative mx-auto flex min-h-[255px] items-center justify-center bg-gradient-to-br from-[#0b1c3b] via-[#060e1c] to-[#020711] py-5 sm:min-h-[360px]">
          <div className="pointer-events-none absolute inset-0 opacity-70">
            <div className="sm-home-glow absolute left-[12%] top-[15%] h-36 w-36 rounded-full bg-blue-600/20 blur-[70px]" />
            <div className="sm-home-glow absolute bottom-[10%] right-[12%] h-44 w-44 rounded-full bg-cyan-500/15 blur-[70px]" />
          </div>
          <div className="relative w-[min(75%,240px)] sm:w-[min(70%,280px)] overflow-hidden rounded-[1.5rem] border-[5px] border-slate-700/75 bg-slate-950 shadow-[0_15px_60px_rgba(0,0,0,0.7)]" style={{ aspectRatio: "9 / 16" }}>
            <video
              ref={videoRef}
              preload="none"
              playsInline
              controls={started}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onEnded={() => setPlaying(false)}
              onError={() => setError(true)}
              aria-label="Demonstração em vídeo do Stream Monitor"
              className="h-full w-full object-contain"
            />
            {!started && (
              <button
                type="button"
                onClick={playVideo}
                className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-gradient-to-b from-[#102448] via-[#0a1630] to-[#030711] p-4 text-center text-white transition-colors hover:from-[#163360] focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400"
                aria-label="Reproduzir vídeo de apresentação do Stream Monitor"
              >
                <Activity className="h-10 w-10 text-blue-400" aria-hidden="true" />
                <span className="text-base font-black tracking-tight sm:text-lg">Veja como funciona</span>
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-blue-600 shadow-lg shadow-blue-600/35">
                  <Play className="ml-1 h-8 w-8 fill-white" />
                </span>
                <span className="text-xs text-slate-300">Toque para assistir com som</span>
              </button>
            )}
          </div>
          {started && !playing && !error && (
            <button type="button" onClick={playVideo} className="absolute bottom-5 left-5 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-xl">
              <Play className="mr-1 inline h-4 w-4" /> Continuar vídeo
            </button>
          )}
          {error && (
            <p role="alert" className="absolute bottom-3 left-3 right-3 rounded-lg border border-amber-500/30 bg-black/80 p-2 text-center text-xs text-amber-200">
              Não foi possível reproduzir o vídeo agora. Você pode conhecer os planos abaixo.
            </p>
          )}
        </div>
        <div className="space-y-3 border-t border-white/10 bg-[#0a1426] p-4 sm:p-5">
          <p className="text-center text-sm font-medium text-slate-200">Conheça a plataforma antes de escolher seu plano.</p>
          <Link to="/auth" search={{tab:"signup"}} className="block">
            <Button className="h-12 w-full rounded-xl bg-blue-600 text-base font-bold text-white hover:bg-blue-500">
              Criar minha conta e assinar <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </Link>
          <p className="text-center text-xs text-slate-400">Cadastro simples · Planos disponíveis dentro do painel</p>
        </div>
      </div>
    </div>
  );
}

