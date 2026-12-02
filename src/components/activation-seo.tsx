import {PublicActivationCatalog} from "@/components/public-activation-catalog";
import { Link } from "@tanstack/react-router";
import { ArrowRight, CreditCard, ShieldCheck, Smartphone, Send } from "lucide-react";
export type ActivationSeoPage = {path:string;title:string;description:string;heading:string;intro:string;sections:[string,string][];faq?:[string,string][]};
export function activationSeoHead(page:ActivationSeoPage){
 const url="https://streammonitor.site"+page.path;
 return {meta:[{title:page.title},{name:"description",content:page.description},{name:"robots",content:"index,follow"},{property:"og:title",content:page.title},{property:"og:description",content:page.description},{property:"og:type",content:"website"},{property:"og:url",content:url},{name:"twitter:title",content:page.title},{name:"twitter:description",content:page.description}],links:[{rel:"canonical",href:url}]};
}
const guides=[{href:"/ativacao-de-aplicativos",label:"Central de ativação de aplicativos"},{href:"/ativar-ibo-player",label:"Como ativar IBO Player"},{href:"/ativar-smartone",label:"Como ativar SmartOne IPTV"},{href:"/ativar-bob-player",label:"Como ativar BOB Player"},{href:"/ativar-9xtream",label:"Como ativar 9Xtream 4K Player"},{href:"/ativar-fun-play",label:"Como ativar Fun Play e Fun Play Pro"},{href:"/ativacao-aplicativos-telegram",label:"Ativação pelo Telegram"}];
export function ActivationSeo({page}:{page:ActivationSeoPage}){
 const isCatalog=page.path==="/ativacao-de-aplicativos";
 return <main className={isCatalog?"min-h-screen bg-[#050e1c] text-slate-100":"min-h-screen bg-background text-foreground"}>
  <div className={isCatalog?"mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-7":"mx-auto max-w-5xl px-4 py-10 sm:px-8 sm:py-16"}>
   <nav aria-label="Navegação" className={isCatalog?"mb-4 flex items-center gap-3 text-xs sm:text-sm":"mb-8 flex flex-wrap gap-3 text-sm"}><Link to="/" className="text-primary hover:underline">Stream Monitor</Link><span aria-hidden="true">/</span><span>Ativação de aplicativos</span></nav>
   {isCatalog?<><PublicActivationCatalog/><section className="mt-5 rounded-xl border border-blue-400/20 bg-[#0a1d34] p-4"><h2 className="text-lg font-bold text-slate-100">Painel de ativação de aplicativos para revendedores</h2><p className="mt-2 text-sm leading-6 text-slate-300">{page.intro}</p><p className="mt-2 text-sm leading-6 text-slate-300">Consulte o catálogo, compare os valores e escolha a licença do reprodutor. <a href="/ativar-ibo-player" className="font-semibold text-cyan-300 underline">Guia de ativação do IBO Player</a> · <a href="/ativacao-aplicativos-telegram" className="font-semibold text-cyan-300 underline">Ativação pelo Telegram</a>.</p></section></>:<section className="overflow-hidden rounded-3xl border border-blue-500/30 bg-gradient-to-br from-[#07152c] via-[#0a1e3c] to-[#050c1c] p-6 text-white sm:p-12">
    <div className="mb-5 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-cyan-300"><Smartphone size={18}/> Licenças de aplicativos</div>
    <h1 className="max-w-3xl text-3xl font-black leading-tight sm:text-5xl">{page.heading}</h1>
    <p className="mt-5 max-w-2xl text-base leading-7 text-slate-300">{page.intro}</p>
    <div className="mt-6 flex items-start gap-3 rounded-xl border border-blue-400/30 bg-blue-500/10 p-4 text-sm"><ShieldCheck className="mt-0.5 shrink-0 text-cyan-300" size={20}/><p><strong>Exclusivo para clientes ativos.</strong> A consulta é gratuita; gerar Pix de ativação e solicitar licenças exige assinatura paga vigente ou créditos válidos de revenda.</p></div>
    <div className="mt-7 flex flex-col gap-3 sm:flex-row">
      <Link to="/ativacao-de-aplicativos" hash="catalogo" className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 font-bold hover:bg-blue-500">Ver aplicativos e preços <ArrowRight size={18}/></Link>
      <Link to="/app/ativacao-aplicativos" className="inline-flex items-center justify-center gap-2 rounded-xl border border-blue-400/40 px-5 py-3 font-semibold hover:bg-blue-500/10"><CreditCard size={18}/> Já sou cliente</Link>
      <a href="https://t.me/MonitordeFluxoBot" target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center gap-2 rounded-xl border border-blue-400/40 px-5 py-3 font-semibold hover:bg-blue-500/10"><Send size={18}/> Abrir Telegram</a>
    </div>
   </section>}
   <div className={isCatalog?"mt-12 grid gap-4 border-t border-blue-500/20 pt-6":"mt-10 grid gap-4"}>{page.sections.map(([heading,body])=><section key={heading} className="rounded-2xl border border-border/70 bg-card/60 p-6"><h2 className="text-xl font-bold">{heading}</h2><p className="mt-3 leading-7 text-muted-foreground">{body}</p></section>)}</div>
   {page.faq?.length?<section className="mt-8 space-y-3"><h2 className="text-2xl font-bold">Perguntas frequentes sobre ativação de aplicativos</h2>{page.faq.map(([question,answer])=><details key={question} className="rounded-xl border border-border bg-card/60 p-4"><summary className="cursor-pointer font-semibold">{question}</summary><p className="mt-3 leading-7 text-muted-foreground">{answer}</p></details>)}</section>:null}
   <section className="mt-8 rounded-2xl border border-primary/20 bg-primary/5 p-6"><h2 className="text-xl font-bold">O que está incluído?</h2><p className="mt-3 leading-7 text-muted-foreground">A solicitação é de licença do aplicativo reprodutor, conforme o produto selecionado. Não inclui canais, filmes, séries, listas ou assinatura de conteúdo. Stream Monitor é uma plataforma independente; os nomes dos aplicativos identificam os produtos do catálogo.</p></section>
   <nav aria-label="Guias de ativação" className="mt-10 space-y-3"><h2 className="text-xl font-bold">Saiba mais sobre ativações</h2>{guides.filter(g=>g.href!==page.path).map(g=><a key={g.href} href={g.href} className="block text-primary hover:underline">{g.label}</a>)}</nav>
   <footer className="mt-12 border-t border-border pt-6 text-sm text-muted-foreground"><Link to="/" className="text-primary hover:underline">Conheça o Stream Monitor</Link> · <Link to="/privacidade" className="hover:underline">Privacidade</Link></footer>
  </div>
 </main>;
}
