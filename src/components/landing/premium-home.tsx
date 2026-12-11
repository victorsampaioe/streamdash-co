import {useEffect,useRef,useState} from "react";
import {Link} from "@tanstack/react-router";
import {Activity,ArrowRight,ArrowUpRight,Bell,CheckCircle2,ChevronRight,Film,Globe,LayoutGrid,Menu,MessageCircle,Radio,ServerIcon,ShieldCheck,Smartphone,Wallet,Zap,X,Monitor,Send,Pause,Play,Sparkles,Check,Layers,ArrowDown,RadioTower} from "lucide-react";
import {LanguageSwitcher} from "@/components/i18n/language-switcher";
import "./premium-home.css";

const nav=[["A plataforma","plataforma"],["Ativações","novidade-ativacao-aplicativos"],["Vitrines","vitrines"],["Monitoramento","monitoramento"],["Planos","precos"]];
const Brand=()=> <a href="/" className="smp-brand" aria-label="Stream Monitor — início"><span className="smp-brand-icon"><Activity size={25}/></span><span>stream<span>monitor</span><small>TECNOLOGIA PARA REVENDAS</small></span></a>;
const Signup=({children="Criar minha conta"}:{children?:string})=><Link to="/auth" search={{tab:"signup"}} className="smp-cta">{children}<ArrowRight size={17}/></Link>;
export function PremiumHomeHeader(){
 const [open,setOpen]=useState(false);
 return <header className="smp-header">
  <a className="smp-skip" href="#conteudo">Ir para conteúdo</a>
  <div className="smp-official"><ShieldCheck size={14}/> Plataforma oficial · streammonitor.site <a href="https://t.me/+RId642Ac4AFkOWFh" target="_blank" rel="noopener noreferrer">Canal de novidades <ArrowUpRight size={12}/></a></div>
  <div className="smp-nav"><Brand/><nav aria-label="Navegação principal" className="smp-desktop-nav">{nav.map(([label,id])=><a key={id} href={"#"+id}>{label}</a>)}</nav><div className="smp-nav-actions"><LanguageSwitcher page="home" current="pt"/><Link to="/auth" className="smp-login">Entrar</Link><Signup children="Começar"/><button type="button" className="smp-menu" aria-label={open?"Fechar menu":"Abrir menu"} aria-expanded={open} aria-controls="smp-mobile-menu" onClick={()=>setOpen(!open)}>{open?<X/>:<Menu/>}</button></div></div>
  {open&&<nav id="smp-mobile-menu" aria-label="Navegação móvel" className="smp-mobile-nav">{nav.map(([label,id])=><a key={id} href={"#"+id} onClick={()=>setOpen(false)}>{label}<ChevronRight size={16}/></a>)}<Link to="/auth" onClick={()=>setOpen(false)}>Entrar<ChevronRight size={16}/></Link><Signup/></nav>}
 </header>;
}

const modes=[
 {id:"activate",label:"Ativação",icon:Smartphone,title:"Ative aplicativos sem complicação.",description:"Escolha o reprodutor, informe o identificador do dispositivo e acompanhe a solicitação.",steps:["Escolher aplicativo","Informar MAC / código","Confirmar pagamento Pix"],button:"Ver ativação"},
 {id:"monitor",label:"Monitoramento",icon:Activity,title:"Saiba o que acontece com seus servidores.",description:"DNS, HTTP e latência em uma visão organizada, com alertas após confirmação.",steps:["Consultar servidor","Verificar DNS e HTTP","Acompanhar alerta"],button:"Ver monitoramento"},
 {id:"vitrine",label:"Vitrines",icon:Film,title:"Sua identidade em cada divulgação.",description:"Artes de esportes, filmes e séries, personalizadas com sua marca e contato.",steps:["Escolher modelo","Personalizar sua marca","Exportar a arte"],button:"Ver vitrines"},
] as const;
type Mode=typeof modes[number]["id"];
function Demo({mode,stage}:{mode:Mode;stage:number}){
 const done=stage===2;
 return <div className="smp-demo-content">
  {mode==="activate"?<>
   <div className="smp-window-title"><div><small>CENTRAL DE ATIVAÇÕES</small><h3>Nova ativação</h3></div><span className="smp-tag">Simulação</span></div>
   <div className="smp-app-select"><span className="smp-app-icon"><Monitor size={23}/></span><div><b>Reprodutor de mídia</b><small>Licença do aplicativo</small></div><ChevronRight size={17}/></div>
   <div className="smp-field"><small>Identificador do dispositivo</small><b>00:00:00:00:00:00</b></div>
   <div className="smp-field"><small>Pagamento</small><b>Pix · confirmação automática</b></div>
   <div className={"smp-demo-result "+(done?"smp-result-good":"")}><CheckCircle2 size={18}/><div><b>{done?"Solicitação encaminhada":stage===1?"Dados preenchidos":"Escolha seu aplicativo"}</b><small>Fluxo ilustrativo · nenhuma compra realizada</small></div></div>
  </>:mode==="monitor"?<>
   <div className="smp-window-title"><div><small>VISÃO DA OPERAÇÃO</small><h3>Monitoramento DNS</h3></div><span className="smp-tag">Simulação</span></div>
   <div className="smp-metrics"><div><small>Resolução DNS</small><b>OK</b></div><div><small>Latência</small><b>42 ms</b></div><div><small>HTTP</small><b>200</b></div></div>
   <div className="smp-chart"><div><small>Histórico ilustrativo</small><b>Disponibilidade</b></div><svg viewBox="0 0 280 78" role="img" aria-label="Exemplo de gráfico de latência"><defs><linearGradient id="smp-chart-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#4ea5ff" stopOpacity=".38"/><stop offset="100%" stopColor="#4ea5ff" stopOpacity="0"/></linearGradient></defs><path d="M0 57 L22 49 44 53 66 29 88 36 110 41 132 22 154 30 176 25 198 47 220 36 242 18 264 25 280 13 V78 H0 Z" fill="url(#smp-chart-fill)"/><path d="M0 57 L22 49 44 53 66 29 88 36 110 41 132 22 154 30 176 25 198 47 220 36 242 18 264 25 280 13" fill="none" stroke="#68b7ff" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"/></svg></div>
   <div className={"smp-demo-result "+(done?"smp-result-good":"")}><Bell size={18}/><div><b>{done?"Alerta de exemplo encaminhado":stage===1?"Verificação de exemplo concluída":"Acompanhe seu servidor"}</b><small>Dados fictícios · não representam status ao vivo</small></div></div>
  </>:<>
   <div className="smp-window-title"><div><small>ESTÚDIO DE DIVULGAÇÃO</small><h3>Vitrine esportiva</h3></div><span className="smp-tag">Simulação</span></div>
   <div className="smp-art-demo"><div><small>SUA MARCA</small><strong>JOGOS<br/><em>DO DIA</em></strong><p>PROGRAMAÇÃO ESPORTIVA</p></div><div className="smp-art-fixture"><span>A</span><b>VS</b><span>B</span></div><small className="smp-art-footer">Seu WhatsApp · Sua identidade</small></div>
   <div className={"smp-demo-result "+(done?"smp-result-good":"")}><Film size={18}/><div><b>{done?"Exemplo de arte pronto":stage===1?"Identidade personalizada":"Escolha o modelo da sua arte"}</b><small>Modelo ilustrativo · sem programação real</small></div></div>
  </>}
 </div>;
}
export function PremiumHomeHero(){
 const [mode,setMode]=useState<Mode>("activate"),[stage,setStage]=useState(0),[playing,setPlaying]=useState(false);
 const [visible,setVisible]=useState(true),hero=useRef<HTMLElement>(null);
 const active=modes.find(x=>x.id===mode)!;
 useEffect(()=>{
  const mq=window.matchMedia("(prefers-reduced-motion: reduce)");
  const apply=()=>setPlaying(!mq.matches);apply();mq.addEventListener("change",apply);
  const el=hero.current;const observer=typeof IntersectionObserver==="undefined"?null:new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting),{threshold:.12});
  if(el)observer?.observe(el);
  return()=>{mq.removeEventListener("change",apply);observer?.disconnect();};
 },[]);
 useEffect(()=>{
  if(!playing||!visible)return;
  const timer=window.setTimeout(()=>{
   if(stage<2)setStage(stage+1);
   else{setStage(0);setMode(modes[(modes.findIndex(m=>m.id===mode)+1)%modes.length].id);}
  },2700);
  return()=>window.clearTimeout(timer);
 },[playing,visible,stage,mode]);
 return <section ref={hero} className="smp-hero smp-cinema" id="plataforma">
  <div className="smp-orbits" aria-hidden="true"><i/><i/><i/><span/><span/></div>
  <div className="smp-hero-inner">
   <div className="smp-copy"><span className="smp-eyebrow"><Sparkles size={14}/> O PRÓXIMO NÍVEL DA SUA REVENDA</span><h1>Menos tarefas.<br/>Mais <span>controle.</span><br/><em>Mais tempo.</em></h1><p>Ative aplicativos IPTV, monitore seus servidores e transforme suas divulgações em artes profissionais. Tudo conectado à sua operação, inclusive pelo WhatsApp.</p><div className="smp-hero-actions"><Signup/><a className="smp-secondary" href="#como-funciona"><Play size={15}/> Explore a plataforma</a></div><div className="smp-trust"><ShieldCheck size={16}/> Assinatura mensal de R$ 25 <span>·</span> Cadastro online</div></div>
   <div className="smp-product">
    <div className="smp-product-glow"/><div className="smp-device-label"><span/> SEU PAINEL, SEM COMPLICAÇÃO</div>
    <div className="smp-demo-shell">
     <div className="smp-browser"><span><i/><i/><i/></span><small><ShieldCheck size={12}/> Stream Monitor · demonstração</small><LayoutGrid size={15}/></div>
     <div role="group" aria-label="Escolher demonstração" className="smp-demo-tabs">{modes.map(m=><button type="button" aria-pressed={mode===m.id} key={m.id} onClick={()=>{setPlaying(false);setMode(m.id);setStage(0);}}><m.icon size={17}/>{m.label}</button>)}</div>
     <div key={mode} className="smp-scene"><Demo mode={mode} stage={stage}/></div>
     <div className="smp-demo-controls"><div aria-label={"Etapa "+(stage+1)+" de 3"}>{active.steps.map((step,i)=><span key={step} className={i<=stage?"is-active":""} title={step}/>)}</div><button type="button" aria-label={playing?"Pausar demonstração":"Reproduzir demonstração"} onClick={()=>setPlaying(!playing)}>{playing?<Pause size={15}/>:<Play size={15}/>} {playing?"Pausar":"Reproduzir"}</button><button type="button" onClick={()=>{setPlaying(false);if(stage===2){setStage(0);setMode(modes[(modes.findIndex(m=>m.id===mode)+1)%modes.length].id);}else setStage(stage+1);}}>Avançar<ArrowRight size={15}/></button></div>
    </div>
    <div className="smp-phone" aria-hidden="true"><div className="smp-phone-notch"/><div className="smp-phone-top"><MessageCircle size={15}/> WhatsApp</div><div className="smp-phone-message"><small>STREAM MONITOR · EXEMPLO</small><b>{mode==="activate"?"Ativação recebida":mode==="monitor"?"Alerta de servidor":"Sua arte está pronta"}</b><p>{mode==="activate"?"Acompanhe a solicitação pelo painel.":mode==="monitor"?"Verifique as informações da sua operação.":"Divulgue com a sua identidade."}</p><Check size={14}/></div><div className="smp-phone-bottom">Notificações no celular</div></div>
    <div className="smp-floating"><span className="smp-floating-icon"><MessageCircle size={21}/></span><div><b>Notificações no seu celular</b><small>WhatsApp e Telegram</small></div><CheckCircle2 size={17}/></div>
   </div>
  </div>
  <div className="smp-hero-bottom"><span><Zap size={19}/> Ativação com Pix</span><span><Activity size={19}/> DNS e disponibilidade</span><span><Film size={19}/> Artes com sua marca</span><span><MessageCircle size={19}/> Atendimento conectado</span></div>
  <a className="smp-explore" href="#solucoes-premium"><ArrowDown size={16}/> Explore as soluções</a>
 </section>;
}
const services=[
 {icon:Smartphone,name:"Ativação de aplicativos",desc:"Licenças de reprodutores, Pix, acompanhamento e saldo da carteira.",href:"#novidade-ativacao-aplicativos",n:"01"},
 {icon:Activity,name:"DNS Radar",desc:"Verifique disponibilidade, resolução DNS, latência e histórico de incidentes.",href:"#monitoramento",n:"02"},
 {icon:Film,name:"Vitrines profissionais",desc:"Futebol, basquete, UFC, filmes e séries com a identidade da sua revenda.",href:"#vitrines",n:"03"},
 {icon:MessageCircle,name:"WhatsApp e Telegram",desc:"Avisos, ativações e artes com os recursos disponíveis na sua conta.",href:"#novidade-whatsapp",n:"04"},
 {icon:Wallet,name:"Carteira",desc:"Adicione saldo para agilizar futuras ativações sem gerar um Pix a cada pedido.",href:"#novidade-ativacao-aplicativos",n:"05"},
 {icon:ShieldCheck,name:"Gestão para revendas",desc:"Acompanhe sua operação e explore as ferramentas de gestão da plataforma.",href:"#precos",n:"06"},
];
export function PremiumServices(){return <section className="smp-section smp-editorial" id="solucoes-premium"><div className="smp-section-head"><span className="smp-kicker">UM ECOSSISTEMA, VÁRIAS SOLUÇÕES</span><h2>Você cuida dos clientes.<br/><span>A tecnologia cuida do resto.</span></h2><p>Ferramentas conectadas para simplificar a rotina da sua revenda.</p></div><div className="smp-services">{services.map((s,i)=><a className={"smp-service smp-tile-"+i} href={s.href} key={s.n}><div><span className="smp-feature-icon"><s.icon size={25}/></span><span className="smp-number">{s.n} / 06</span></div><h3>{s.name}</h3><p>{s.desc}</p>{i===0?<div className="smp-mini-flow" aria-hidden="true"><span><Smartphone size={18}/> App</span><ChevronRight size={17}/><span><Zap size={18}/> Pix</span><ChevronRight size={17}/><span><CheckCircle2 size={18}/> Solicitação</span></div>:i===1?<div className="smp-mini-radar" aria-hidden="true"><i/><i/><i/><b/><span>DNS · HTTP · SSL</span></div>:i===2?<div className="smp-mini-art" aria-hidden="true"><span>FUTEBOL</span><span>UFC</span><span>BASQUETE</span></div>:null}<span className="smp-card-link">Conhecer recurso <ArrowUpRight size={16}/></span></a>)}</div></section>;}
export function PremiumBrandStudio(){
 const [theme,setTheme]=useState<"blue"|"red"|"violet">("blue"),[branded,setBranded]=useState(true);
 return <section className="smp-brand-section"><div className="smp-section smp-brand-layout"><div className="smp-section-head"><span className="smp-kicker">SUA REVENDA, SUA IDENTIDADE</span><h2>Uma arte profissional.<br/><span>Com a sua cara.</span></h2><p>Experimente mudar o tema e veja como uma vitrine pode valorizar sua marca. Futebol, basquete e UFC em modelos disponíveis no painel.</p><div className="smp-brand-controls"><div role="group" aria-label="Tema ilustrativo">{(["blue","red","violet"] as const).map(t=><button key={t} type="button" aria-pressed={theme===t} className={"smp-swatch "+t} onClick={()=>setTheme(t)}>{t==="blue"?"Azul":t==="red"?"Vermelho":"Roxo"}</button>)}</div><button type="button" className="smp-brand-toggle" aria-pressed={branded} onClick={()=>setBranded(!branded)}><CheckCircle2 size={17}/>{branded?"Sua identidade: ativa":"Sua identidade: desativada"}</button></div><a href="#vitrines" className="smp-secondary">Conhecer as vitrines <ArrowRight size={16}/></a></div><div className={"smp-brand-visual "+theme}><div className="smp-poster-back one"/><div className="smp-poster-back two"/><div className="smp-poster"><div className="smp-poster-label"><Sparkles size={13}/> VITRINE ILUSTRATIVA</div><div className="smp-poster-head"><small>PROGRAMAÇÃO ESPORTIVA</small><strong>JOGOS<br/><em>DO DIA</em></strong></div><div className="smp-poster-games">{[1,2,3].map(i=><div key={i}><span>A</span><b>VS</b><span>B</span><small>JOGO {i}</small></div>)}</div><div className="smp-poster-foot">{branded?<><Activity size={19}/><b>SUA MARCA</b><span>Seu WhatsApp</span></>:<span>Modelo sem personalização</span>}</div></div><div className="smp-studio-label"><Layers size={18}/> Temas e identidade personalizáveis</div></div></div></section>;
}
export function usePremiumScrollEffects(){
 useEffect(()=>{
  if(window.matchMedia("(prefers-reduced-motion: reduce)").matches||typeof IntersectionObserver==="undefined")return;
  const nodes=Array.from(document.querySelectorAll<HTMLElement>(".sm-premium-home .smp-section-head, .sm-premium-home .smp-service, .sm-premium-home .smp-steps article, .sm-premium-home .smp-brand-visual"));
  const observer=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){e.target.classList.remove("smp-await");e.target.classList.add("smp-revealed");observer.unobserve(e.target);}}, {threshold:.12});
  nodes.forEach(el=>{if(el.getBoundingClientRect().top>window.innerHeight+40){el.classList.add("smp-await");observer.observe(el);}});
  return()=>{observer.disconnect();nodes.forEach(el=>el.classList.remove("smp-await","smp-revealed"));};
 },[]);
}
export function PremiumHowItWorks(){return <section id="como-funciona" className="smp-how"><div className="smp-section"><div className="smp-section-head"><span className="smp-kicker">COMEÇAR É SIMPLES</span><h2>Do cadastro à operação.</h2><p>Três passos para começar a usar a central da sua revenda.</p></div><div className="smp-steps">{[{i:"01",t:"Crie sua conta",d:"Cadastre-se no Stream Monitor e conheça os recursos do painel."},{i:"02",t:"Escolha o acesso",d:"Contrate seu plano ou utilize créditos de revenda válidos, conforme as condições da conta."},{i:"03",t:"Organize sua operação",d:"Configure servidores, ative aplicativos, personalize suas artes e conecte os alertas."}].map(s=><article key={s.i}><span>{s.i}</span><h3>{s.t}</h3><p>{s.d}</p></article>)}</div><div className="smp-center"><Signup/></div></div></section>;}
export function PremiumProofIntro(){return <div className="smp-section smp-proof"><div className="smp-section-head"><span className="smp-kicker">EXPERIÊNCIAS REAIS</span><h2>Informação que ajuda<br/>você a agir.</h2><p>Conheça os casos reais já publicados pelo Stream Monitor. Resultados individuais não são garantia de antecipação ou de ausência de falhas.</p></div></div>;}
