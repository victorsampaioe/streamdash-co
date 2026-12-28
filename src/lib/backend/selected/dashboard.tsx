import {ServerCardView} from "@/components/servers/dashboard-server-card-view";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { fetchServerList, SERVER_LIST_QUERY_KEY, SERVER_LIST_REFRESH_MS, SERVER_LIST_STALE_MS } from "@/lib/server-list-query";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatusDot } from "@/components/status-dot";
import { UptimeSparkline } from "@/components/uptime-sparkline";
import { SearchInput } from "@/components/app-shell";
import { ArrowRight, Plus, ServerIcon, HeartPulse, Tv, AlertCircle, CreditCard, Activity, Wifi, WifiOff, ChevronRight, Gauge, Globe2, Clock3, Smartphone, Sparkles } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useSubscription } from "@/hooks/use-subscription";
import { getAnnualPromo } from "@/lib/annual-promo.functions";
import { formatBRL, isChristmasQuarterlyPromoActive } from "@/lib/payments";
import { effectiveAccessStatus, accessStatusLabel, isHttpCheckStale, dnsDisplayState, isDnsCheckStale, iptvServiceEvidence } from "@/lib/dns-state";



export default function Dashboard() {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "up" | "down" | "degraded">("all");

  const { data: profile } = useQuery({
    queryKey: ["me-profile"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return null;
      const { data } = await supabase.from("profiles").select("full_name, email").eq("id", u.user.id).maybeSingle();
      return data;
    },
    staleTime: 60_000,
  });

  const { data: servers = [], refetch } = useQuery({
    queryKey: SERVER_LIST_QUERY_KEY,
    queryFn: fetchServerList,
    staleTime: SERVER_LIST_STALE_MS,
    refetchInterval: SERVER_LIST_REFRESH_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
  });

  // PostgreSQL emits a high volume of health/check events. Refetching on
  // every probe caused dozens of redundant queries and visible UI jitter.
  // The normal 30s refresh handles status changes; only inventory membership
  // changes get an immediate, coalesced refresh.
  useEffect(() => {
    let pending: ReturnType<typeof setTimeout> | undefined;
    const scheduleRefresh = () => {
      if (pending !== undefined) return;
      pending = setTimeout(() => {
        pending = undefined;
        if (document.visibilityState === "visible") void refetch();
      }, 1_500);
    };
    const ch = supabase
      .channel("dash-servers")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "servers" }, scheduleRefresh)
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "servers" }, scheduleRefresh)
      .subscribe();
    return () => {
      if (pending !== undefined) clearTimeout(pending);
      void supabase.removeChannel(ch);
    };
  }, [refetch]);

  const filtered = useMemo(() => {
    return servers.filter((s) => {
      // Ocultar servidores pausados/sem serviço da lista principal de monitoramento
      if (s.monitoring_paused) return false;
      if (filter !== "all" && effectiveAccessStatus(s) !== filter) return false;
      if (query && !`${s.name} ${s.description ?? ""}`.toLowerCase().includes(query.toLowerCase())) return false;
      return true;
    });
  }, [servers, filter, query]);

  const counts = useMemo(() => {
    const active = servers.filter(s => !s.monitoring_paused);
    return {
      total: active.length,
      up: active.filter((s) => effectiveAccessStatus(s) === "up").length,
      down: active.filter((s) => effectiveAccessStatus(s) === "down").length,
      degraded: active.filter((s) => effectiveAccessStatus(s) === "degraded").length,
      unknown: active.filter((s) => effectiveAccessStatus(s) === "unknown").length,
    };
  }, [servers]);

  const freshForHealth = useMemo(() => servers.filter(s => !s.monitoring_paused && !isHttpCheckStale(s)), [servers]);
  const health = useMemo(() => freshForHealth.length ? scoreOf(freshForHealth) : null, [freshForHealth]);
  const healthReliable = freshForHealth.length > 0 && freshForHealth.length >= counts.total * 0.8;
  const iptvHealth = useMemo(() => {
    const list = servers.filter((s: any) => s.health_score != null);
    if (!list.length) return null;
    return Math.round(list.reduce((sum: number, s: any) => sum + s.health_score, 0) / list.length);
  }, [servers]);

  const firstName = (profile?.full_name || profile?.email || "").split(/[\s@]/)[0] || "";

  const { data: sub } = useSubscription();
  const isReseller = sub?.profile?.is_reseller;
  const credits = sub?.profile?.credits ?? 0;
  const isExpired = sub?.isExpired;
  const readAnnualPromo = useServerFn(getAnnualPromo);
  const { data: annualPromo } = useQuery({
    queryKey: ["annual-promo-20261119"],
    queryFn: () => readAnnualPromo(),
    enabled: !!sub,
    refetchInterval: 15_000,
    staleTime: 10_000,
  });

  return (
    <div className="space-y-6">
      <Card className="flex flex-col items-start gap-4 border-emerald-400/40 bg-emerald-500/10 p-5 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-xs font-bold uppercase tracking-wider text-emerald-500">Novidade</p><h2 className="mt-1 text-2xl font-black">Novo preço fixo: R$ 15,00/mês</h2><p className="mt-1 text-sm text-muted-foreground">O mesmo valor vale para novas assinaturas e renovações do plano mensal.</p></div><Link to="/app/subscription"><Button>Minha assinatura <ArrowRight className="ml-2 h-4 w-4"/></Button></Link></Card>
      <Card className="relative overflow-hidden border-amber-400/40 bg-gradient-to-br from-amber-950/70 via-slate-950 to-emerald-950 p-5 text-white sm:p-6">
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div><p className="text-xs font-extrabold tracking-wide text-amber-300">🎁 PROGRAMA DE INDICAÇÃO</p><h2 className="mt-2 text-2xl font-black">Indique e ganhe 1 mês grátis!</h2><p className="mt-2 text-sm text-slate-200">Ganhe 30 dias de Stream Monitor por cada indicação que cumprir as regras da campanha.</p></div>
          <Link to="/app/indique-mes" className="shrink-0 rounded-xl bg-amber-400 px-5 py-3 text-center text-sm font-black text-slate-950 transition hover:bg-amber-300">Meu código de indicação <ArrowRight className="ml-1 inline h-4 w-4"/></Link>
        </div>
      </Card>
      {isChristmasQuarterlyPromoActive() && (
        <Card className="flex flex-col items-start justify-between gap-4 rounded-2xl border-2 border-emerald-400/60 bg-gradient-to-r from-red-950 via-slate-950 to-emerald-950 p-5 text-white sm:flex-row sm:items-center">
          <div className="space-y-2">
            <p className="text-xs font-extrabold uppercase tracking-wide text-amber-300">🎄 Promoção de Natal · Até 15/12</p>
            <h2 className="text-2xl font-black">3 meses por apenas R$ 50,00</h2>
            <p className="text-sm text-slate-200">De R$ 65,00 por R$ 50,00. Oferta do Stream Monitor para clientes e revendedores, inclusive com assinatura vencida.</p>
          </div>
          <Link to="/app/subscription" className="shrink-0"><Button className="w-full bg-emerald-600 hover:bg-emerald-500 sm:w-auto">Aproveitar promoção <ArrowRight className="ml-2 h-4 w-4" /></Button></Link>
        </Card>
      )}
      {annualPromo && (
        <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border-2 border-amber-400/70 bg-gradient-to-r from-amber-400/20 to-orange-600/10 p-5">
          <div className="space-y-1">
            <div className="text-xs font-extrabold uppercase tracking-wide text-amber-500">🔥 Promoção relâmpago — somente hoje até 23h59</div>
            <h2 className="text-xl font-black">Plano anual Stream Monitor por {formatBRL(annualPromo.priceCents)}</h2>
            <p className="text-sm text-muted-foreground">Oferta para todos os clientes e revendedores, inclusive com assinatura expirada.</p>
          </div>
          <Link to="/app/subscription" className="shrink-0"><Button className="w-full sm:w-auto">Aproveitar com Pix <ArrowRight className="ml-2 h-4 w-4" /></Button></Link>
        </Card>
      )}
      {isReseller && credits === 0 && (
        <Alert variant="destructive" className="bg-destructive/10 border-destructive/20 mb-6">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="font-bold">⚠️ Seus créditos acabaram</span>
              <p className="text-xs text-muted-foreground">
                Seu painel continua acessível para recarga, mas seus monitoramentos próprios estão pausados e você não pode continuar criando novos clientes/revendas até adicionar créditos.
              </p>
            </div>
            <Link to="/app/reseller">
              <Button size="sm" className="shrink-0">
                <CreditCard className="h-3.5 w-3.5 mr-1" /> Adicionar Créditos
              </Button>
            </Link>
          </AlertDescription>
        </Alert>
      )}

      {!isReseller && isExpired && (
        <Alert variant="destructive" className="bg-destructive/10 border-destructive/20 mb-6">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="font-bold">⚠️ Seu plano venceu</span>
              <p className="text-xs text-muted-foreground">
                Sua assinatura expirou. Renove para continuar utilizando o serviço e reativar seus monitoramentos.
              </p>
            </div>
            <Link to="/app/subscription">
              <Button size="sm" className="shrink-0">
                <ArrowRight className="h-3.5 w-3.5 mr-1" /> Renovar Agora
              </Button>
            </Link>
          </AlertDescription>
        </Alert>
      )}


      <section className="rounded-2xl border border-blue-500/25 bg-[#08162c] p-5 text-white sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div><p className="text-xs font-semibold text-sky-300">Meu painel</p><h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">{firstName?"Olá, "+capitalize(firstName)+"!":"Bem-vindo ao Stream Monitor!"}</h1><p className="mt-1 text-sm text-slate-300">O que você quer fazer hoje?</p></div>
          <Link to="/app/servers/new"><Button className="gap-2 rounded-xl"><Plus size={16}/>Novo servidor</Button></Link>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2 lg:grid-cols-4">
          {[
            {to:"/app/ativacao-aplicativos",title:"Ativar aplicativos",desc:"Compre licenças",icon:Smartphone,color:"text-cyan-300",bg:"bg-cyan-400/10"},
            {to:"/vitrine-futebol",title:"Criar artes",desc:"Futebol e vitrines",icon:Sparkles,color:"text-violet-300",bg:"bg-violet-400/10"},
            {to:"/app/servers",title:"Meus servidores",desc:"Monitoramento DNS",icon:ServerIcon,color:"text-emerald-300",bg:"bg-emerald-400/10"},
            {to:"/app/subscription",title:"Minha assinatura",desc:"Plano e renovação",icon:CreditCard,color:"text-blue-300",bg:"bg-blue-400/10"},
          ].map(item=><Link key={item.to} to={item.to} className="group flex min-w-0 flex-col gap-2 rounded-xl border border-white/10 bg-white/[0.035] p-3 transition hover:border-sky-400/40 hover:bg-white/[0.07] sm:flex-row sm:items-center"><span className={"flex h-9 w-9 shrink-0 items-center justify-center rounded-lg "+item.bg+" "+item.color}><item.icon size={19}/></span><span className="min-w-0 flex-1"><span className="block text-sm font-bold leading-tight">{item.title}</span><span className="mt-1 block text-[11px] text-slate-400">{item.desc}</span></span><ArrowRight className="hidden h-4 w-4 shrink-0 text-slate-400 group-hover:text-sky-300 xl:block"/></Link>)}
        </div>
      </section>
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold">Resumo dos servidores</h2><span className="text-xs text-muted-foreground">Saúde geral: <strong className={healthReliable&&health!=null?healthTone(health):"text-amber-400"}>{healthReliable?health+"%":"Dados insuficientes"}</strong></span></div>

      <section aria-label="Resumo de monitoramento" className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          { label: "Monitorando", value: counts.total, icon: ServerIcon, accent: "text-blue-400", bg: "bg-blue-500/10", line: "bg-blue-500", detail: "Servidores ativos" },
          { label: "HTTP OK", value: counts.up, icon: Wifi, accent: "text-emerald-400", bg: "bg-emerald-500/10", line: "bg-emerald-500", detail: "Conexão HTTP responde · IPTV não confirmado" },
          { label: "Atenção", value: counts.degraded, icon: Activity, accent: "text-amber-400", bg: "bg-amber-500/10", line: "bg-amber-500", detail: "Precisam de análise" },
          { label: "Offline", value: counts.down, icon: WifiOff, accent: "text-red-400", bg: "bg-red-500/10", line: "bg-red-500", detail: "Falhas identificadas" },
          { label: "Sem dados recentes", value: counts.unknown, icon: AlertCircle, accent: "text-slate-400", bg: "bg-slate-500/10", line: "bg-slate-500", detail: "HTTP atrasado ou sem confirmação" },
        ].map((item) => (
          <Card key={item.label} className="relative overflow-hidden rounded-xl border-border/60 p-3 sm:p-4">
            <span className={"absolute inset-x-0 top-0 h-[2px] " + item.line} />
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">{item.label}</span>
              <span className={"flex h-9 w-9 shrink-0 items-center justify-center rounded-xl " + item.bg + " " + item.accent}><item.icon className="h-4 w-4" /></span>
            </div>
            <div className="mt-2 text-2xl font-extrabold tracking-tight tabular-nums sm:text-3xl">{item.value}</div>
            <p className="mt-1 text-[11px] text-muted-foreground">{item.detail}</p>
          </Card>
        ))}
      </section>

      <details className="rounded-xl border border-border/60 bg-card/50">
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">Ver detalhes da saúde dos servidores</summary>
        <Card className="relative overflow-hidden rounded-2xl border-border/70 p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-foreground">Saúde geral dos servidores</h2>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Veja como estão seus servidores. Quanto maior a porcentagem, melhor a situação geral.</p>
            </div>
            <HeartPulse className="h-5 w-5 text-blue-400" />
          </div>
          <div className="flex items-baseline gap-3">
            <span className={"text-5xl font-extrabold tracking-tighter tabular-nums " + (healthReliable && health != null ? healthTone(health) : "text-amber-400")}>{healthReliable ? `${health}%` : "—"}</span>
            <span className="text-sm text-muted-foreground">{healthReliable && health != null ? healthLabel(health) : "Dados insuficientes para calcular saúde geral"}</span>
          </div>
          <div className="mt-5">
            {healthReliable && health != null ? (
              <>
                <HealthBar value={health} />
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                  Se essa nota cair, algum servidor pode estar offline, lento ou instável. Confira os cartões acima para ver onde está o problema.
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  É uma nota da saúde geral, não a porcentagem de servidores online.
                </p>
              </>
            ) : (
              <p className="text-sm text-amber-400">
                Ainda faltam verificações recentes de alguns servidores. Quando tivermos dados suficientes, a nota aparecerá aqui.
              </p>
            )}
          </div>
          {iptvHealth != null && (
            <div className="mt-5 flex items-center justify-between rounded-xl border border-border/60 bg-muted/25 px-3 py-3 text-xs">
              <span className="inline-flex items-center gap-2 text-muted-foreground"><Tv className="h-4 w-4 text-blue-400" />IPTV Health Score</span>
              <strong className={healthTone(iptvHealth)}>{iptvHealth}%</strong>
            </div>
          )}
        </Card>
      </details>

      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold">Meus servidores</h2><Link to="/app/servers" className="text-xs font-semibold text-primary">Gerenciar servidores <ArrowRight className="inline h-3 w-3"/></Link></div>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex gap-1 rounded-md border border-border/60 bg-card/60 p-1 text-xs">
          {(["all", "up", "degraded", "down"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3 py-1.5 rounded ${filter === f ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              {f === "all" ? "Todos" : f === "up" ? "HTTP OK" : f === "degraded" ? "Atenção" : "Offline"}
            </button>
          ))}
        </div>
        <SearchInput value={query} onChange={setQuery} placeholder="Buscar servidor..." />
      </div>

      {filtered.length === 0 ? (
        <Card className="p-12 text-center border-dashed">
          <ServerIcon className="h-8 w-8 mx-auto mb-3 text-muted-foreground" />
          <p className="text-sm text-muted-foreground mb-4">Nenhum servidor cadastrado.</p>
          <Link to="/app/servers/new"><Button>Cadastrar primeiro servidor</Button></Link>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 sm:gap-5">
          {filtered.map((s) => (
            <ServerCard key={s.id} server={s} />
          ))}
        </div>
      )}
    </div>
  );
}

function scoreOf(servers: any[]) {
  if (!servers.length) return 100;
  const total = servers.reduce((sum, s) => {
    const explicit = s.health_score ?? s.dns_health_score;
    if (s.dns_enabled !== false && !isDnsCheckStale(s) && s.dns_status === "offline") return sum;
    if (s.dns_enabled !== false && !isDnsCheckStale(s) && s.dns_status === "unstable") return sum + Math.min(explicit ?? 60, 60);
    if (explicit != null) return sum + explicit;
    return sum + (s.current_status === "up" ? 100 : s.current_status === "degraded" ? 60 : s.current_status === "down" ? 0 : 80);
  }, 0);
  return Math.round(total / servers.length);
}

function healthTone(v: number) {
  return v >= 90 ? "text-success" : v >= 70 ? "text-warning" : "text-destructive";
}
function healthLabel(v: number) {
  return v >= 90 ? "Excelente" : v >= 70 ? "Atenção" : "Crítico";
}

function HealthBar({ value }: { value: number }) {
  const filled = Math.round((value / 100) * 10);
  const tone = value >= 90 ? "bg-success" : value >= 70 ? "bg-warning" : "bg-destructive";
  return (
    <div className="flex gap-1">
      {Array.from({ length: 10 }, (_, i) => (
        <div key={i} className={`h-2.5 flex-1 rounded-sm ${i < filled ? tone : "bg-muted/50"}`} />
      ))}
    </div>
  );
}

function Summary({ emoji, label, value, tone }: { emoji: string; label: string; value: number; tone: string }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground mb-3 flex items-center gap-2"><span className="text-base">{emoji}</span> {label}</div>
      <div className={`text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums ${tone}`}>{value}</div>
    </div>
  );
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "agora";
  if (m < 60) return `${m}min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}


function ServerCard({ server }: { server: any }) {
  const { data: recent = [] } = useQuery({
    queryKey: ["recent-checks", server.id],
    queryFn: async () => {
      const { data } = await supabase.from("checks")
        .select("status, checked_at, latency_ms")
        .eq("server_id", server.id)
        .order("checked_at", { ascending: false }).limit(40);
      return (data ?? []).reverse();
    },
    refetchInterval: 15000,
  });
  // HTTP checks stopped updating after the monitoring migration. Cloudflare D1
  // continues recording real DNS history, so show that as a DISTINCT source
  // rather than drawing fake HTTP uptime bars.
  type HistoryPoint = {status: string; checked_at: string; latency_ms: number | null};
  const { data: dnsRecent = [] } = useQuery<HistoryPoint[]>({
    queryKey: ["cloudflare-dns-history", server.id],
    enabled: !server.monitoring_paused && server.dns_enabled !== false,
    queryFn: async () => {
      const { data: auth } = await supabase.auth.getSession();
      const accessToken = auth.session?.access_token;
      const publicKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
      if (!accessToken || !publicKey) return [];
      const response = await fetch(
        "https://streammonitor-dns-history.victorsampaio133.workers.dev/v1/history?serverId="
          + encodeURIComponent(String(server.id)),
        {
          headers: { Authorization: `Bearer ${accessToken}`, "x-sm-public-key": publicKey },
          cache: "no-store",
          signal: AbortSignal.timeout(10000),
        },
      );
      if (!response.ok) return [];
      const result: unknown = await response.json();
      const items = (result as {items?: unknown})?.items;
      if (!Array.isArray(items)) return [];
      return items.filter((item: any): item is HistoryPoint =>
        item && ["up", "down", "degraded", "unknown"].includes(item.status)
        && typeof item.checked_at === "string"
        && Number.isFinite(Date.parse(item.checked_at))
        && (item.latency_ms === null || (typeof item.latency_ms === "number" && Number.isFinite(item.latency_ms)))
      ).slice(-40);
    },
    staleTime: 120000,
    refetchInterval: 180000,
    refetchOnWindowFocus: false,
    retry: false,
  });
  // Real HTTP measurements now come from Cloudflare D1, subject to Supabase
  // authentication and per-server RLS until the independent auth cutover.
  const { data: edgeHttpRecent = [] } = useQuery<HistoryPoint[]>({
    queryKey: ["cloudflare-http-history", server.id],
    enabled: !server.monitoring_paused,
    queryFn: async () => {
      const { data: auth } = await supabase.auth.getSession();
      const accessToken = auth.session?.access_token;
      const publicKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
      if (!accessToken || !publicKey) return [];
      const response = await fetch(
        "https://streammonitor-dns-history.victorsampaio133.workers.dev/v1/history/http?serverId="
          + encodeURIComponent(String(server.id)),
        {
          headers: { Authorization: `Bearer ${accessToken}`, "x-sm-public-key": publicKey },
          cache: "no-store",
          signal: AbortSignal.timeout(10000),
        },
      );
      if (!response.ok) return [];
      const json: unknown = await response.json();
      const items = (json as {items?: unknown})?.items;
      if (!Array.isArray(items)) return [];
      return items.filter((item: any): item is HistoryPoint =>
        item && ["up", "down", "degraded", "unknown"].includes(item.status)
        && typeof item.checked_at === "string"
        && Number.isFinite(Date.parse(item.checked_at))
        && (item.latency_ms === null || (typeof item.latency_ms === "number" && Number.isFinite(item.latency_ms)))
      ).slice(-40);
    },
    staleTime: 120000,
    refetchInterval: 180000,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const httpLastChecked = recent.length ? Date.parse(recent[recent.length - 1].checked_at) : NaN;
  const httpFresh = Number.isFinite(httpLastChecked) && Date.now() - httpLastChecked < 60 * 60 * 1000;
  const edgeLastChecked = edgeHttpRecent.length ? Date.parse(edgeHttpRecent[edgeHttpRecent.length - 1].checked_at) : NaN;
  const edgeHttpFresh = Number.isFinite(edgeLastChecked) && Date.now() - edgeLastChecked < 60 * 60 * 1000;
  const hasDnsHistory = dnsRecent.length > 0;
  const displayedChecks = edgeHttpFresh ? edgeHttpRecent : httpFresh ? recent : hasDnsHistory ? dnsRecent : recent;
  const sparkSource = edgeHttpFresh ? "HTTP Cloudflare" : httpFresh ? "HTTP" : hasDnsHistory ? "DNS" : recent.length ? "HTTP antigo" : null;
  return <ServerCardView server={server} displayedChecks={displayedChecks} sparkSource={sparkSource}/>;
}
