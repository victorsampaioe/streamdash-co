import { Link } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight, Wallet, KeyRound, CreditCard, Gift, MessageCircle, Sparkles, Tag, Video, Newspaper, Smartphone, Film, CalendarDays } from "lucide-react";
import "./priority-dashboard.css";

const featuredApps = [
  { name: "IBO Player", initials: "IBO", logo: "https://eelbsrenwvjazertgdok.supabase.co/storage/v1/object/public/ativeapp/app-details1704893631925x176586575932592640_app_1785258747787.jpg" },
  { name: "BOB Player", initials: "BOB", logo: "https://eelbsrenwvjazertgdok.supabase.co/storage/v1/object/public/ativeapp/app-details1704894163703x920138830586853900_app_1785276600409.jpg" },
  { name: "SmartOne", initials: "S1", logo: "https://6a9bd0424edabae5e843df4b48b6f4c6.cdn.bubble.io/f1721052735413x517835630117172740/SMARTONE%20IPTV.png" },
  { name: "9Xtream 4K", initials: "9X", logo: "https://d690eca1cc598e984c14889e63f8a117.cdn.bubble.io/f1747326312055x149432657602591700/logo%209xtream%204k%20player.png" },
];

const quickActions = [
  { to: "/app/ativacao-aplicativos", icon: Wallet, title: "Carteira", detail: "Saldo e pedidos", color: "cyan" },
  { to: "/app/tvplus-express", icon: KeyRound, title: "TV+ Express", detail: "Central de códigos", color: "blue" },
  { to: "/app/ativacao-anual", icon: CalendarDays, title: "Ativação anual", detail: "Ver opções", color: "violet" },
] as const;

const gallery = [
  { to: "/vitrine-banner", title: "Filmes e séries", detail: "Banners personalizados", photo: "/examples/vitrine-banner-lancamento-20261115.jpg", position: "50% 31%" },
  { to: "/vitrine-futebol", title: "Futebol", detail: "Jogos e destaques", photo: "/examples/demo-jogos-do-dia.jpg", position: "50% 26%" },
  { to: "/vitrine-basquete", title: "Basquete", detail: "Agenda de jogos", photo: "/examples/demo-basquete.jpg", position: "50% 28%" },
  { to: "/vitrine-ufc", title: "UFC", detail: "Lutas e eventos", photo: "/examples/demo-ufc.jpg", position: "50% 26%" },
] as const;

const tools = [
  { to: "/vitrine-ai", icon: Sparkles, title: "Artes com IA", detail: "Crie com inteligência artificial", color: "violet" },
  { to: "/vitrine-precos", icon: Tag, title: "Tabela de preços", detail: "Divulgue suas ofertas", color: "blue" },
  { to: "/vitrine-video-modelos", icon: Video, title: "Vídeos personalizados", detail: "Promoções para sua revenda", color: "violet" },
  { to: "/vitrine-noticias", icon: Newspaper, title: "Vitrine de notícias", detail: "Artes para seus clientes", color: "blue" },
  { to: "/app/whatsapp", icon: MessageCircle, title: "WhatsApp automático", detail: "Artes, pedidos e lembretes", color: "green" },
  { to: "/app/sorteios", icon: Gift, title: "Sorteios", detail: "Confira os disponíveis", color: "amber" },
  { to: "/app/subscription", icon: CreditCard, title: "Minha assinatura", detail: "Plano mensal de R$ 15,00", color: "cyan" },
] as const;

export default function PriorityDashboard() {
  return (
    <div className="sm-priority-dashboard">
      <header className="smpd-heading">
        <h1>Minha revenda</h1>
        <p>Ative aplicativos e crie artes para seus clientes.</p>
      </header>

      <section className="smpd-priorities" aria-label="Principais recursos">
        <Link to="/app/ativacao-aplicativos" className="smpd-feature smpd-activation" aria-label="Ativar aplicativos" data-testid="dashboard-activation">
          <div className="smpd-feature-copy">
            <div className="smpd-feature-icon"><Smartphone size={19}/></div>
            <h2>Ativação de aplicativos</h2>
            <p>Consulte preços e ative com Pix ou saldo da carteira.</p>
            <span className="smpd-feature-button">Ativar agora <ArrowRight size={16}/></span>
          </div>
          <div className="smpd-app-visual" aria-hidden="true">
            <div className="smpd-app-grid">
              {featuredApps.map(app => (
                <div className="smpd-app-logo" key={app.name} title={app.name}>
                  <span>{app.initials}</span>
                  <img src={app.logo} alt="" width={76} height={76} onError={event => { event.currentTarget.style.display = "none"; }}/>
                </div>
              ))}
            </div>
          </div>
        </Link>

        <Link to="/vitrine-banner" className="smpd-feature smpd-banner" aria-label="Criar banners" data-testid="dashboard-banner">
          <div className="smpd-feature-copy">
            <div className="smpd-feature-icon"><Film size={19}/></div>
            <h2>Vitrine de banners</h2>
            <p>Filmes, séries e esportes com a identidade da sua revenda.</p>
            <span className="smpd-feature-button">Criar banner <ArrowRight size={16}/></span>
          </div>
          <div className="smpd-banner-visual" aria-hidden="true">
            <img className="smpd-poster-back" src="/examples/demo-jogos-do-dia.jpg" alt="" width={180} height={225}/>
            <img className="smpd-poster-front" src="/examples/vitrine-banner-lancamento-20261115.jpg" alt="" width={200} height={250}/>
          </div>
        </Link>
      </section>

      <section className="smpd-quick" aria-label="Atalhos de ativação">
        {quickActions.map(({to, icon: Icon, title, detail, color}) => (
          <Link key={title} to={to} className="smpd-quick-card">
            <span className="smpd-icon" data-tone={color}><Icon size={21}/></span>
            <span className="smpd-quick-copy"><strong>{title}</strong><small>{detail}</small></span>
            <ArrowUpRight className="smpd-quick-arrow" size={15} aria-hidden="true"/>
          </Link>
        ))}
      </section>

      <section className="smpd-section" aria-labelledby="dashboard-vitrines-title">
        <div className="smpd-section-head">
          <div><h2 id="dashboard-vitrines-title">Suas vitrines</h2><p>Escolha o tipo de arte que quer criar.</p></div>
          <Link to="/vitrine-banner" className="smpd-text-link">Criar arte <ArrowUpRight size={14}/></Link>
        </div>
        <div className="smpd-gallery">
          {gallery.map(item => (
            <Link to={item.to} key={item.title} className="smpd-gallery-card" data-testid="dashboard-gallery-card">
              <div className="smpd-gallery-photo">
                <img src={item.photo} alt="" loading="lazy" width={320} height={240} style={{objectPosition:item.position}}/>
              </div>
              <div className="smpd-gallery-copy"><div><strong>{item.title}</strong><small>{item.detail}</small></div><span aria-hidden="true"><ArrowUpRight size={17}/></span></div>
            </Link>
          ))}
        </div>
      </section>

      <section className="smpd-section" aria-labelledby="dashboard-tools-title">
        <div className="smpd-section-head"><div><h2 id="dashboard-tools-title">Mais ferramentas</h2></div></div>
        <div className="smpd-tools">
          {tools.map(({to, icon: Icon, title, detail, color}) => (
            <Link key={title} to={to} className="smpd-tool">
              <span className="smpd-icon" data-tone={color}><Icon size={19}/></span>
              <span className="smpd-tool-copy"><strong>{title}</strong><small>{detail}</small></span>
              <ArrowRight className="smpd-tool-arrow" size={15} aria-hidden="true"/>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
