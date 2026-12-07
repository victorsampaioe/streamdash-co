/**
 * Public marketing pages in Spanish and English.
 * Portuguese pages stay in their original routes and files; these are
 * parallel translations linked through hreflang and the language switcher.
 * Payments remain Pix in BRL, so every locale states that clearly.
 */

export type Locale = "pt" | "es" | "en";
export type PageKey = "home" | "iptv" | "dns" | "resellers" | "apps";

export const SITE_URL = "https://streammonitor.site";

/** Equivalent path of each public page in every language. */
export const PAGE_PATHS: Record<PageKey, Record<Locale, string>> = {
  home: { pt: "/", es: "/es", en: "/en" },
  iptv: { pt: "/monitoramento-iptv", es: "/es/monitoreo-iptv", en: "/en/iptv-monitoring" },
  dns: { pt: "/monitoramento-dns", es: "/es/monitoreo-dns", en: "/en/dns-monitoring" },
  resellers: { pt: "/revendedor-stream-monitor", es: "/es/revendedores", en: "/en/resellers" },
  apps: {
    pt: "/ativacao-de-aplicativos",
    es: "/es/activacion-de-aplicaciones",
    en: "/en/app-activation",
  },
};

export const LOCALE_LABELS: Record<
  Locale,
  { short: string; name: string; htmlLang: string; ogLocale: string }
> = {
  pt: { short: "PT", name: "Português", htmlLang: "pt-BR", ogLocale: "pt_BR" },
  es: { short: "ES", name: "Español", htmlLang: "es", ogLocale: "es_LA" },
  en: { short: "EN", name: "English", htmlLang: "en", ogLocale: "en_US" },
};

export const OG_IMAGE =
  "https://storage.googleapis.com/gpt-engineer-file-uploads/zowG5KmEoBQiJwfUQDz2ZUEdQ2a2/social-images/social-1783131758542-ChatGPT_Image_3_de_jul._de_2026,_23_22_19.webp";

export const TELEGRAM_CHANNEL = "https://t.me/+RId642Ac4AFkOWFh";
export const TELEGRAM_BOT = "https://t.me/MonitordeFluxoBot";

/** head() helper: title, description, canonical and hreflang alternates. */
export function localizedHead(
  page: PageKey,
  locale: Exclude<Locale, "pt">,
  title: string,
  description: string,
) {
  const url = SITE_URL + PAGE_PATHS[page][locale];
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { property: "og:url", content: url },
      { property: "og:locale", content: LOCALE_LABELS[locale].ogLocale },
      { property: "og:image", content: OG_IMAGE },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
      { name: "twitter:image", content: OG_IMAGE },
    ],
    links: [{ rel: "canonical", href: url }, ...hreflangLinks(page)],
  };
}

export function hreflangLinks(page: PageKey) {
  const paths = PAGE_PATHS[page];
  return [
    { rel: "alternate", hrefLang: "pt-BR", href: SITE_URL + paths.pt },
    { rel: "alternate", hrefLang: "es", href: SITE_URL + paths.es },
    { rel: "alternate", hrefLang: "en", href: SITE_URL + paths.en },
    { rel: "alternate", hrefLang: "x-default", href: SITE_URL + paths.pt },
  ];
}

/* ------------------------------------------------------------------ */
/* Shared chrome (header, footer, payment notice)                      */
/* ------------------------------------------------------------------ */

export type ChromeCopy = {
  login: string;
  signup: string;
  back: string;
  navIptv: string;
  navDns: string;
  navApps: string;
  navResellers: string;
  footerTagline: string;
  footerPlatform: string;
  footerLinks: string;
  footerTelegram: string;
  footerRights: string;
  paymentNoticeTitle: string;
  paymentNotice: string;
  paymentNoticeCta: string;
  panelLanguageNote: string;
  languageLabel: string;
};

export const CHROME: Record<"es" | "en", ChromeCopy> = {
  es: {
    login: "Iniciar sesión",
    signup: "Registrarse",
    back: "← Volver al inicio",
    navIptv: "Monitoreo IPTV",
    navDns: "Monitoreo DNS",
    navApps: "Activación de aplicaciones",
    navResellers: "Para revendedores",
    footerTagline:
      "Tecnología para monitorear servidores, DNS e infraestructura en una sola plataforma.",
    footerPlatform: "Plataforma",
    footerLinks: "Enlaces útiles",
    footerTelegram: "Canal de Telegram",
    footerRights: "Todos los derechos reservados.",
    paymentNoticeTitle: "Pagos en reales (BRL) vía Pix",
    paymentNotice:
      "Por ahora, la suscripción y las activaciones se pagan con Pix, el sistema de pagos instantáneos de Brasil. ¿Estás fuera de Brasil? Escríbenos por Telegram y te indicamos cómo contratar.",
    paymentNoticeCta: "Hablar por Telegram",
    panelLanguageNote: "El panel de la cuenta todavía está en portugués.",
    languageLabel: "Idioma",
  },
  en: {
    login: "Log in",
    signup: "Sign up",
    back: "← Back to home",
    navIptv: "IPTV monitoring",
    navDns: "DNS monitoring",
    navApps: "App activation",
    navResellers: "For resellers",
    footerTagline: "Technology to monitor servers, DNS and infrastructure in a single platform.",
    footerPlatform: "Platform",
    footerLinks: "Useful links",
    footerTelegram: "Telegram channel",
    footerRights: "All rights reserved.",
    paymentNoticeTitle: "Payments in Brazilian reais (BRL) via Pix",
    paymentNotice:
      "For now, the subscription and app activations are paid with Pix, Brazil's instant payment system. Outside Brazil? Message us on Telegram and we will tell you how to sign up.",
    paymentNoticeCta: "Message us on Telegram",
    panelLanguageNote: "The account dashboard is still in Portuguese.",
    languageLabel: "Language",
  },
};

/* ------------------------------------------------------------------ */
/* Home                                                                */
/* ------------------------------------------------------------------ */

export type HomeCopy = {
  title: string;
  description: string;
  heroBadge: string;
  heroTitle: string;
  heroHighlight: string;
  heroText: string;
  heroCta: string;
  heroSecondary: string;
  capabilities: { label: string; detail: string }[];
  appsBadge: string;
  appsTitle: string;
  appsHighlight: string;
  appsText: string;
  appsSubtitle: string;
  appsFeatured: string;
  appsCta: string;
  appsTelegramCta: string;
  appsEligibility: string;
  appsDisclaimer: string;
  alertBadge: string;
  alertTitle: string;
  alertHighlight: string;
  alertText: string;
  alertOurs: string;
  alertOursDate: string;
  alertGap: string;
  alertTheirs: string;
  alertTheirsDate: string;
  alertCardOneLabel: string;
  alertCardOneTitle: string;
  alertCardOneAlt: string;
  alertCardOneNote: string;
  alertCardTwoLabel: string;
  alertCardTwoTitle: string;
  alertCardTwoAlt: string;
  alertCardTwoNote: string;
  alertScreenshotsNote: string;
  testimonialBadge: string;
  testimonialTitle: string;
  testimonialHighlight: string;
  testimonialQuotes: string[];
  testimonialNote: string;
  pricingLabel: string;
  pricingPeriod: string;
  pricingText: string;
  pricingCta: string;
  pricingNote: string;
  solutionsEyebrow: string;
  solutionsTitle: string;
  solutionsText: string;
  solutions: { key: PageKey; title: string; text: string; cta: string }[];
  featuresTitle: string;
  features: { title: string; text: string }[];
  faqTitle: string;
  faq: [string, string][];
  ctaTitle: string;
  ctaHighlight: string;
  ctaText: string;
  ctaPrimary: string;
  ctaSecondary: string;
};

export const HOME: Record<"es" | "en", HomeCopy> = {
  es: {
    title: "Monitoreo de servidores IPTV y DNS con alertas en Telegram | Stream Monitor",
    description:
      "Monitoreo IPTV para revendedores: DNS, disponibilidad, latencia y alertas en Telegram cuando se confirma una falla. Activación de aplicaciones IBO Player, BOB Player y SmartOne.",
    heroBadge: "Inteligencia para tu operación",
    heroTitle: "¿Se cayó tu servidor?",
    heroHighlight: "Entérate antes de que tus clientes reclamen.",
    heroText:
      "Monitorea el DNS, la disponibilidad y la latencia de tus servidores. Recibe alertas en Telegram cuando se confirma una falla, todo en un panel creado para revendedores, por R$ 25 al mes.",
    heroCta: "Crear mi cuenta",
    heroSecondary: "Soluciones para revendedores",
    capabilities: [
      { label: "DNS", detail: "Disponibilidad" },
      { label: "HTTP", detail: "Latencia" },
      { label: "IPTV", detail: "Diagnóstico" },
    ],
    appsBadge: "Novedad en Stream Monitor",
    appsTitle: "Activación de aplicaciones IPTV",
    appsHighlight: "por la web o por Telegram.",
    appsText:
      "Elige el reproductor, indica la dirección MAC del dispositivo y solicita el pago por la web o directamente en el bot de Telegram. Cuando se confirma el pago, la solicitud de activación se envía automáticamente.",
    appsSubtitle: "Licencia de la aplicación",
    appsFeatured: "Destacado",
    appsCta: "Ver aplicaciones y precios",
    appsTelegramCta: "Activar por Telegram",
    appsEligibility:
      "Activación exclusiva para clientes con suscripción activa o créditos de reventa válidos.",
    appsDisclaimer:
      "Hay más aplicaciones disponibles en la central de activaciones. Las licencias de los reproductores no incluyen canales, películas, series ni suscripciones de contenido. Consulta el precio vigente en el panel.",
    alertBadge: "Recibe la alerta antes que el comunicado",
    alertTitle: "El problema ocurrió.",
    alertHighlight: "Tú ya lo sabías.",
    alertText:
      "En un caso real que nos compartieron, Stream Monitor detectó una falla de resolución DNS y envió la alerta por Telegram a las 06:02:07. El comunicado del servicio sobre el mantenimiento llegó a las 08:38.",
    alertOurs: "Alerta Stream Monitor",
    alertOursDate: "12 de noviembre de 2026 · Telegram",
    alertGap: "unas 2 h 36 min de diferencia",
    alertTheirs: "Comunicado posterior del servicio",
    alertTheirsDate: "Mensaje de mantenimiento por WhatsApp",
    alertCardOneLabel: "01 · Aviso anticipado",
    alertCardOneTitle: "Telegram · Stream Monitor",
    alertCardOneAlt:
      "Captura real de la alerta de Stream Monitor en Telegram a las 06:02:07, indicando una falla de resolución DNS confirmada",
    alertCardOneNote:
      "Aviso enviado automáticamente con diagnóstico DNS. El monitoreo DNS por sí solo no determina la disponibilidad del video.",
    alertCardTwoLabel: "02 · Aviso posterior",
    alertCardTwoTitle: "Comunicado del servicio",
    alertCardTwoAlt:
      "Captura del comunicado de mantenimiento del servicio por WhatsApp a las 08:38",
    alertCardTwoNote:
      "Las dos capturas muestran los horarios de este caso, no un tiempo de anticipación garantizado para todas las fallas.",
    alertScreenshotsNote: "Capturas originales en portugués.",
    testimonialBadge: "Testimonio real de un cliente",
    testimonialTitle: "Mientras otros esperan el aviso,",
    testimonialHighlight: "nuestros clientes ya actúan.",
    testimonialQuotes: [
      "“Vengo a agradecer por el sistema, te encontré en Google y en YouTube.”",
      "“El sistema me avisa que se cayó e inmediatamente cambio el DNS.”",
      "“Mis clientes: CERO PROBLEMAS.”",
      "“Incluso cuando ellos me avisan tarde, yo me entero primero.”",
    ],
    testimonialNote:
      "Traducción de fragmentos de un mensaje espontáneo recibido por WhatsApp, sin datos personales. Es una experiencia individual, no una garantía de ausencia de fallas.",
    pricingLabel: "Acceso a la plataforma · mensual",
    pricingPeriod: "/mes",
    pricingText: "Plan mensual de 30 días. Contratación y pago desde el panel de la cuenta.",
    pricingCta: "Regístrate por R$ 25/mes",
    pricingNote:
      "Crea tu cuenta gratis y elige el plan mensual dentro del panel. No es una prueba gratuita automática.",
    solutionsEyebrow: "Monitoreo para tu operación",
    solutionsTitle: "Descubre qué está causando la inestabilidad de tus servidores",
    solutionsText:
      "Cada problema exige un diagnóstico diferente. Monitorea la resolución de nombres, la disponibilidad de la aplicación y las notificaciones para actuar con información verificable.",
    solutions: [
      {
        key: "iptv",
        title: "Monitoreo de servidores IPTV",
        text: "Verifica el estado del servidor, la latencia y el comportamiento de los endpoints autorizados. Distingue una caída total de una inestabilidad de la API.",
        cta: "Conoce el monitoreo IPTV →",
      },
      {
        key: "dns",
        title: "Monitoreo DNS",
        text: "Sigue la resolución DNS, los cambios de IP y la propagación para detectar fallas de dominio antes de confundirlas con una caída del servidor.",
        cta: "Ver funciones DNS →",
      },
      {
        key: "resellers",
        title: "Sistema para revendedores IPTV",
        text: "Organiza servidores, alertas y el seguimiento de la infraestructura en un panel pensado para reventas.",
        cta: "Conocer la solución para reventa →",
      },
    ],
    featuresTitle: "¿Por qué usar Stream Monitor?",
    features: [
      {
        title: "Monitoreo 24 horas",
        text: "DNS, HTTP, latencia y certificado SSL verificados sin parar, desde varias regiones.",
      },
      {
        title: "Diagnóstico inteligente",
        text: "Sistema contra falsos positivos con ráfagas de confirmación y análisis detallado de fallas.",
      },
      {
        title: "Alertas en Telegram",
        text: "Notificaciones en Telegram tras confirmar la falla, con historial para investigar incidentes.",
      },
      {
        title: "Monitoreo IPTV real",
        text: "Monitoreo dedicado de paneles IPTV con Health Score exclusivo y verificación de flujo.",
      },
      {
        title: "Análisis de contenido",
        text: "Sigue el contenido reciente y el estado de los servidores IPTV con integración TMDB.",
      },
      {
        title: "Sistema para revendedores",
        text: "Estructura completa para administrar subrevendedores con un sistema de créditos independiente.",
      },
    ],
    faqTitle: "Preguntas frecuentes",
    faq: [
      [
        "¿Qué es Stream Monitor?",
        "Es una plataforma profesional de monitoreo 24 horas para servidores IPTV, DNS e infraestructura, enfocada en el diagnóstico de fallas y en alertas tras la confirmación.",
      ],
      [
        "¿Cómo funciona el monitoreo IPTV?",
        "El sistema verifica la disponibilidad de la API y el estado de los flujos, y genera un Health Score de 0 a 100 %, avisando sobre cualquier inestabilidad detectada.",
      ],
      [
        "¿Recibo alertas en Telegram?",
        "Sí. Stream Monitor envía notificaciones en tiempo real por Telegram para que identifiques problemas y organices la respuesta de tu operación.",
      ],
      [
        "¿Puedo usarlo para reventa?",
        "Sí. Ofrecemos un sistema completo para que los revendedores administren sus propias redes de monitoreo con autonomía.",
      ],
      [
        "¿Cuánto cuesta el plan mensual?",
        "El plan mensual cuesta R$ 25 por 30 días, pagado con Pix en reales. Los planes y créditos de reventa pueden tener otros precios.",
      ],
      [
        "¿Puedo contratar desde fuera de Brasil?",
        "Los pagos se hacen por ahora con Pix en reales. Si estás en otro país, escríbenos por Telegram y te ayudamos.",
      ],
    ],
    ctaTitle: "¿Listo para profesionalizar",
    ctaHighlight: "tu operación?",
    ctaText:
      "Centraliza el monitoreo, sigue tus servidores y ten más control sobre tu infraestructura.",
    ctaPrimary: "Empezar ahora",
    ctaSecondary: "Canal de novedades",
  },
  en: {
    title: "IPTV server and DNS monitoring with Telegram alerts | Stream Monitor",
    description:
      "IPTV monitoring for resellers: DNS, availability, latency and Telegram alerts when a failure is confirmed. App activation for IBO Player, BOB Player and SmartOne.",
    heroBadge: "Intelligence for your operation",
    heroTitle: "Is your server down?",
    heroHighlight: "Find out before your customers complain.",
    heroText:
      "Monitor the DNS, availability and latency of your servers. Get Telegram alerts when a failure is confirmed, all in a dashboard built for resellers, for R$ 25 a month.",
    heroCta: "Create my account",
    heroSecondary: "Solutions for resellers",
    capabilities: [
      { label: "DNS", detail: "Availability" },
      { label: "HTTP", detail: "Latency" },
      { label: "IPTV", detail: "Diagnostics" },
    ],
    appsBadge: "New in Stream Monitor",
    appsTitle: "IPTV app activation",
    appsHighlight: "on the website or on Telegram.",
    appsText:
      "Choose the player, enter the device MAC address and request the payment on the website or directly in the Telegram bot. Once the payment is confirmed, the activation request is sent automatically.",
    appsSubtitle: "App license",
    appsFeatured: "Featured",
    appsCta: "See apps and prices",
    appsTelegramCta: "Activate on Telegram",
    appsEligibility:
      "Activation is available only to customers with an active subscription or valid reseller credits.",
    appsDisclaimer:
      "More apps are available in the activation center. Player licenses do not include channels, movies, series or any content subscription. Check the current price in the dashboard.",
    alertBadge: "Get the alert before the announcement",
    alertTitle: "The problem happened.",
    alertHighlight: "You already knew.",
    alertText:
      "In a real case shared with us, Stream Monitor detected a DNS resolution failure and sent the Telegram alert at 06:02:07. The service's maintenance announcement came at 08:38.",
    alertOurs: "Stream Monitor alert",
    alertOursDate: "November 12, 2026 · Telegram",
    alertGap: "about 2 h 36 min earlier",
    alertTheirs: "Later announcement from the service",
    alertTheirsDate: "Maintenance message on WhatsApp",
    alertCardOneLabel: "01 · Early warning",
    alertCardOneTitle: "Telegram · Stream Monitor",
    alertCardOneAlt:
      "Real screenshot of the Stream Monitor Telegram alert at 06:02:07, reporting a confirmed DNS resolution failure",
    alertCardOneNote:
      "Alert sent automatically with a DNS diagnosis. DNS monitoring alone does not determine whether video is available.",
    alertCardTwoLabel: "02 · Later notice",
    alertCardTwoTitle: "Service announcement",
    alertCardTwoAlt: "Screenshot of the service's maintenance announcement on WhatsApp at 08:38",
    alertCardTwoNote:
      "Both screenshots show the times in this case, not a guaranteed head start for every failure.",
    alertScreenshotsNote: "Original screenshots in Portuguese.",
    testimonialBadge: "Real customer testimonial",
    testimonialTitle: "While others wait for the announcement,",
    testimonialHighlight: "our customers are already acting.",
    testimonialQuotes: [
      "“I came to thank you for the system, I found you on Google and on YouTube.”",
      "“The system tells me it went down and I change the DNS right away.”",
      "“My customers: ZERO PROBLEMS.”",
      "“Even when they notify me late, I know first.”",
    ],
    testimonialNote:
      "Translated excerpts from an unsolicited WhatsApp message, personal details removed. This is one customer's experience, not a guarantee that failures will never happen.",
    pricingLabel: "Platform access · monthly",
    pricingPeriod: "/month",
    pricingText: "30-day monthly plan. Sign up and pay from your account dashboard.",
    pricingCta: "Sign up for R$ 25/month",
    pricingNote:
      "Create your account for free and choose the monthly plan inside the dashboard. This is not an automatic free trial.",
    solutionsEyebrow: "Monitoring for your operation",
    solutionsTitle: "Find out what is making your servers unstable",
    solutionsText:
      "Each problem needs a different diagnosis. Monitor name resolution, application availability and notifications so you can act on verifiable information.",
    solutions: [
      {
        key: "iptv",
        title: "IPTV server monitoring",
        text: "Check server status, latency and the behavior of authorized endpoints. Tell a full outage apart from API instability.",
        cta: "Learn about IPTV monitoring →",
      },
      {
        key: "dns",
        title: "DNS monitoring",
        text: "Track DNS resolution, IP changes and propagation to catch domain failures before mistaking them for a server outage.",
        cta: "See DNS features →",
      },
      {
        key: "resellers",
        title: "IPTV reseller system",
        text: "Organize servers, alerts and infrastructure tracking in a dashboard designed for resellers.",
        cta: "See the reseller solution →",
      },
    ],
    featuresTitle: "Why use Stream Monitor?",
    features: [
      {
        title: "24/7 monitoring",
        text: "DNS, HTTP, latency and SSL certificates checked nonstop from several regions.",
      },
      {
        title: "Smart diagnostics",
        text: "False-positive protection with confirmation bursts and detailed failure analysis.",
      },
      {
        title: "Telegram alerts",
        text: "Telegram notifications after a failure is confirmed, with history to investigate incidents.",
      },
      {
        title: "Real IPTV monitoring",
        text: "Dedicated monitoring of IPTV panels with an exclusive Health Score and stream checks.",
      },
      {
        title: "Content analysis",
        text: "Track recent content and IPTV server status with TMDB integration.",
      },
      {
        title: "Reseller system",
        text: "A complete structure to manage sub-resellers with an independent credit system.",
      },
    ],
    faqTitle: "Frequently asked questions",
    faq: [
      [
        "What is Stream Monitor?",
        "A professional 24/7 monitoring platform for IPTV servers, DNS and infrastructure, focused on failure diagnosis and alerts after confirmation.",
      ],
      [
        "How does IPTV monitoring work?",
        "The system checks API availability and stream status and produces a Health Score from 0 to 100%, warning you about any instability it detects.",
      ],
      [
        "Do I get alerts on Telegram?",
        "Yes. Stream Monitor sends real-time Telegram notifications so you can spot problems and organize your response.",
      ],
      [
        "Can I use it as a reseller?",
        "Yes. We offer a complete system for resellers to manage their own monitoring networks independently.",
      ],
      [
        "How much is the monthly plan?",
        "The monthly plan costs R$ 25 for 30 days, paid with Pix in Brazilian reais. Reseller plans and credits may have different prices.",
      ],
      [
        "Can I sign up from outside Brazil?",
        "Payments are currently made with Pix in Brazilian reais. If you are in another country, message us on Telegram and we will help.",
      ],
    ],
    ctaTitle: "Ready to take",
    ctaHighlight: "your operation pro?",
    ctaText:
      "Centralize monitoring, keep track of your servers and gain more control over your infrastructure.",
    ctaPrimary: "Get started",
    ctaSecondary: "News channel",
  },
};

/* ------------------------------------------------------------------ */
/* Inner pages                                                         */
/* ------------------------------------------------------------------ */

export type InfoPageCopy = {
  title: string;
  description: string;
  heading: string;
  intro: string;
  blocks: { title: string; text?: string; items?: string[] }[];
  highlightsTitle?: string;
  highlights?: string[];
  ctaTitle: string;
  ctaButton: string;
  ctaHref: string;
};

export const INFO_PAGES: Record<Exclude<PageKey, "home">, Record<"es" | "en", InfoPageCopy>> = {
  iptv: {
    es: {
      title: "Monitoreo de servidores IPTV | Stream Monitor",
      description:
        "Monitoreo de servidores IPTV para revendedores: sigue la disponibilidad, el DNS y la latencia, y recibe alertas en Telegram cuando haya fallas.",
      heading: "Monitoreo IPTV: sigue tus servidores y evita sorpresas",
      intro:
        "Monitorear un servidor IPTV va más allá de un simple ping. Implica verificar si la API responde, si los flujos de video están activos y si la latencia permite una buena experiencia para el usuario final.",
      blocks: [
        {
          title: "Beneficios",
          items: [
            "Más visibilidad para investigar las quejas de los clientes",
            "Verificación de disponibilidad y diagnóstico de contenido",
            "Historial de verificaciones e incidentes",
          ],
        },
        {
          title: "IPTV Health Score",
          text: "Nuestra tecnología analiza varios parámetros y genera una nota de 0 a 100 % para tu servidor, lo que facilita detectar inestabilidades antes de que se vuelvan críticas.",
        },
        {
          title: "Diagnóstico de servidores y DNS",
          text: "Distingue la resolución de dominio, las respuestas HTTP, la latencia y el comportamiento de la API para investigar caídas con más contexto y menos falsas alarmas.",
        },
        {
          title: "Diagnóstico avanzado",
          text: "Haz pruebas profundas de tu contenido (películas y series) simulando reproductores reales, verificando TTFB, velocidad de lectura e integridad de los flujos.",
        },
        {
          title: "¿Servidor IPTV caído o error local?",
          text: "Una pantalla negra no prueba una caída total. Compara el DNS, la respuesta de la API, las verificaciones recientes y la red del cliente antes de concluir que toda la infraestructura está fuera de servicio.",
        },
      ],
      ctaTitle: "¿Listo para tener control total de tu IPTV?",
      ctaButton: "Empezar ahora",
      ctaHref: "/auth?tab=signup",
    },
    en: {
      title: "IPTV server monitoring | Stream Monitor",
      description:
        "IPTV server monitoring for resellers: track availability, DNS and latency, and get Telegram alerts when something fails.",
      heading: "IPTV monitoring: keep an eye on your servers and avoid surprises",
      intro:
        "Monitoring an IPTV server goes beyond a simple ping. It means checking whether the API responds, whether video streams are live and whether latency allows a good experience for the end user.",
      blocks: [
        {
          title: "Benefits",
          items: [
            "More visibility to investigate customer complaints",
            "Availability checks and content diagnostics",
            "History of checks and incidents",
          ],
        },
        {
          title: "IPTV Health Score",
          text: "Our technology analyzes several parameters and gives your server a score from 0 to 100%, making it easier to spot instability before it becomes critical.",
        },
        {
          title: "Server and DNS diagnostics",
          text: "Separate domain resolution, HTTP responses, latency and API behavior to investigate outages with more context and fewer false alarms.",
        },
        {
          title: "Advanced diagnostics",
          text: "Run in-depth tests on your content (movies and series) that simulate real players, checking TTFB, read speed and stream integrity.",
        },
        {
          title: "IPTV server down, or a local error?",
          text: "A black screen does not prove a full outage. Compare DNS, the API response, recent checks and the customer's network before concluding the whole infrastructure is down.",
        },
      ],
      ctaTitle: "Ready to take full control of your IPTV?",
      ctaButton: "Get started",
      ctaHref: "/auth?tab=signup",
    },
  },
  dns: {
    es: {
      title: "Monitoreo DNS para IPTV | Stream Monitor",
      description:
        "Monitoreo DNS para revendedores IPTV: resolución, cambios de IP y propagación, con alertas en Telegram cuando un dominio deja de resolver.",
      heading: "Monitoreo DNS: detecta fallas de dominio antes que tus clientes",
      intro:
        "Muchas veces el servidor está funcionando y el problema es el dominio que no resuelve. Stream Monitor verifica tu DNS desde resolvedores independientes y te avisa cuando la falla se confirma.",
      blocks: [
        {
          title: "Qué verificamos",
          items: [
            "Resolución del dominio en resolvedores independientes",
            "Cambios de IP y propagación",
            "Historial de fallas y recuperaciones",
          ],
        },
        {
          title: "Menos falsas alarmas",
          text: "La alerta solo se envía después de fallas consecutivas confirmadas, para no despertarte por un error pasajero.",
        },
        {
          title: "Actúa rápido",
          text: "Con la alerta en Telegram, puedes cambiar a otro DNS antes de que se acumulen los reclamos de tus clientes.",
        },
        {
          title: "DNS no es todo",
          text: "Una falla de DNS no significa que el video esté caído. Por eso el DNS se analiza junto con HTTP, latencia y la API del panel.",
        },
      ],
      ctaTitle: "Empieza a monitorear tus dominios",
      ctaButton: "Crear mi cuenta",
      ctaHref: "/auth?tab=signup",
    },
    en: {
      title: "DNS monitoring for IPTV | Stream Monitor",
      description:
        "DNS monitoring for IPTV resellers: resolution, IP changes and propagation, with Telegram alerts when a domain stops resolving.",
      heading: "DNS monitoring: catch domain failures before your customers do",
      intro:
        "Often the server is working and the problem is a domain that does not resolve. Stream Monitor checks your DNS from independent resolvers and warns you once the failure is confirmed.",
      blocks: [
        {
          title: "What we check",
          items: [
            "Domain resolution on independent resolvers",
            "IP changes and propagation",
            "History of failures and recoveries",
          ],
        },
        {
          title: "Fewer false alarms",
          text: "Alerts are sent only after consecutive confirmed failures, so a passing glitch will not wake you up.",
        },
        {
          title: "Act fast",
          text: "With the Telegram alert, you can switch to another DNS before customer complaints pile up.",
        },
        {
          title: "DNS is not everything",
          text: "A DNS failure does not mean the video is down. That is why DNS is analyzed together with HTTP, latency and the panel API.",
        },
      ],
      ctaTitle: "Start monitoring your domains",
      ctaButton: "Create my account",
      ctaHref: "/auth?tab=signup",
    },
  },
  resellers: {
    es: {
      title: "Reventa IPTV: monitoreo para revendedores | Stream Monitor",
      description:
        "Reventa IPTV con monitoreo profesional: control de servidores, alertas de inestabilidad, DNS y gestión de clientes.",
      heading: "Reventa IPTV con el monitoreo de Stream Monitor",
      intro:
        "Para quienes trabajan con reventa IPTV: ofrece monitoreo de servidores, DNS, historial de incidentes y alertas para una operación de reventa más organizada.",
      blocks: [
        {
          title: "Sistema de créditos",
          text: "Compra paquetes de créditos con descuento progresivo y úsalos para activar clientes o subrevendedores.",
        },
        {
          title: "Panel multinivel",
          text: "Administra todo tu árbol de revendedores en una interfaz intuitiva, con control total de saldos y permisos.",
        },
        {
          title: "Monitoreo y alertas",
          text: "Sigue el DNS, la disponibilidad y las fallas, y configura alertas para cada operación sin depender de consultas manuales.",
        },
        {
          title: "¿Por qué monitorear tus DNS?",
          text: "Cuando muchos clientes reportan inestabilidad al mismo tiempo, tener datos de DNS, HTTP e incidentes evita probar cada dominio a mano y ayuda a distinguir problemas pasajeros de fallas persistentes.",
        },
      ],
      highlightsTitle: "Ventajas para revendedores",
      highlights: [
        "Precios diferenciados",
        "Alertas por Telegram",
        "Páginas personalizadas",
        "Marca blanca (opcional)",
        "Historial de incidentes",
        "API de integración",
      ],
      ctaTitle: "Empieza tu reventa hoy",
      ctaButton: "Empezar ahora",
      ctaHref: "/auth?tab=signup",
    },
    en: {
      title: "IPTV reselling: monitoring for resellers | Stream Monitor",
      description:
        "IPTV reselling with professional monitoring: server control, instability alerts, DNS and customer management.",
      heading: "IPTV reselling with Stream Monitor",
      intro:
        "For people working in IPTV reselling: offer server monitoring, DNS, incident history and alerts for a more organized reseller operation.",
      blocks: [
        {
          title: "Credit system",
          text: "Buy credit packs with progressive discounts and use them to activate customers or sub-resellers.",
        },
        {
          title: "Multi-level dashboard",
          text: "Manage your whole reseller tree in an intuitive interface, with full control over balances and permissions.",
        },
        {
          title: "Monitoring and alerts",
          text: "Track DNS, availability and failures, and set alerts for each operation without manual checks.",
        },
        {
          title: "Why monitor your DNS?",
          text: "When many customers report instability at once, having DNS, HTTP and incident data saves you from testing each domain by hand and helps tell passing glitches from persistent failures.",
        },
      ],
      highlightsTitle: "Reseller advantages",
      highlights: [
        "Special pricing",
        "Telegram alerts",
        "Custom pages",
        "White label (optional)",
        "Incident history",
        "Integration API",
      ],
      ctaTitle: "Start your reseller business today",
      ctaButton: "Get started",
      ctaHref: "/auth?tab=signup",
    },
  },
  apps: {
    es: {
      title: "Activación de aplicaciones IPTV: IBO Player, BOB Player y SmartOne | Stream Monitor",
      description:
        "Activa licencias de IBO Player, BOB Player, SmartOne, 9Xtream y A Plus Player por la web o por Telegram, indicando la MAC del dispositivo.",
      heading: "Activación de aplicaciones IPTV",
      intro:
        "Elige el reproductor, indica la dirección MAC del dispositivo y solicita el pago por la web o en el bot de Telegram. Cuando se confirma el pago, la solicitud de activación se envía automáticamente.",
      blocks: [
        {
          title: "Cómo funciona",
          items: [
            "Elige la aplicación en el catálogo",
            "Copia la MAC exactamente como aparece en la TV",
            "Paga y sigue el pedido en «Mis activaciones»",
          ],
        },
        {
          title: "Revisa la versión",
          text: "Aplicaciones con nombres parecidos (por ejemplo BOB Player y BOB Pro) no son la misma licencia. Compara el nombre y el icono antes de pagar.",
        },
        {
          title: "Pago aprobado, licencia pendiente",
          text: "El pago aprobado no confirma que el proveedor terminó la activación. Consulta el historial y, si hace falta, envía al soporte el número del pedido. Evita compras duplicadas.",
        },
        {
          title: "Qué incluye",
          text: "Las licencias de los reproductores no incluyen canales, películas, series ni suscripciones de contenido.",
        },
      ],
      highlightsTitle: "Aplicaciones disponibles",
      highlights: [
        "IBO Player",
        "BOB Player",
        "SmartOne IPTV",
        "9Xtream 4K Player",
        "A Plus Player",
      ],
      ctaTitle: "Ver el catálogo y los precios",
      ctaButton: "Abrir el catálogo",
      ctaHref: "/ativacao-de-aplicativos#catalogo",
    },
    en: {
      title: "IPTV app activation: IBO Player, BOB Player and SmartOne | Stream Monitor",
      description:
        "Activate IBO Player, BOB Player, SmartOne, 9Xtream and A Plus Player licenses on the website or on Telegram using the device MAC address.",
      heading: "IPTV app activation",
      intro:
        "Choose the player, enter the device MAC address and request the payment on the website or in the Telegram bot. Once the payment is confirmed, the activation request is sent automatically.",
      blocks: [
        {
          title: "How it works",
          items: [
            "Pick the app in the catalog",
            "Copy the MAC exactly as shown on the TV",
            "Pay and follow the order under “My activations”",
          ],
        },
        {
          title: "Check the version",
          text: "Apps with similar names (for example BOB Player and BOB Pro) are not the same license. Compare the name and icon before paying.",
        },
        {
          title: "Payment approved, license pending",
          text: "An approved payment does not mean the provider has finished the activation. Check the history and, if needed, send support your order number. Avoid duplicate purchases.",
        },
        {
          title: "What is included",
          text: "Player licenses do not include channels, movies, series or any content subscription.",
        },
      ],
      highlightsTitle: "Available apps",
      highlights: [
        "IBO Player",
        "BOB Player",
        "SmartOne IPTV",
        "9Xtream 4K Player",
        "A Plus Player",
      ],
      ctaTitle: "See the catalog and prices",
      ctaButton: "Open the catalog",
      ctaHref: "/ativacao-de-aplicativos#catalogo",
    },
  },
};
