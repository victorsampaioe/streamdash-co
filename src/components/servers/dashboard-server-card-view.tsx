import {Link} from "@tanstack/react-router";
import {Card} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {StatusDot} from "@/components/status-dot";
import {UptimeSparkline} from "@/components/uptime-sparkline";
import {ServerIcon,ChevronRight,Gauge,Globe2,Clock3} from "lucide-react";
import {effectiveAccessStatus,accessStatusLabel,isHttpCheckStale,dnsDisplayState,isDnsCheckStale,iptvServiceEvidence} from "@/lib/dns-state";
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

function healthLabel(v: number) {
  return v >= 90 ? "Excelente" : v >= 70 ? "Atenção" : "Crítico";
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

function LatencyTrend({ checks, color, source = "HTTP", demo=false }: {
  checks: Array<{ status: string; checked_at: string; latency_ms: number | null }>;
  color: string;
  source?: "HTTP" | "DNS";
  demo?:boolean;
}) {
  const values = checks.filter(c => c.latency_ms != null &&
    Number.isFinite(c.latency_ms) && c.latency_ms >= 0).slice(-16).map(c => Number(c.latency_ms));
  if (values.length < 3) return null;
  const min = Math.min(...values), max = Math.max(...values), span = Math.max(max - min, 15);
  const points = values.map((v, i) => [4 + 152 * i / (values.length - 1), 37 - 27 * (v - min) / span]);
  const line = points.map(([x,y],i) => (i ? "L" : "M") + x.toFixed(1) + "," + y.toFixed(1)).join(" ");
  return <svg viewBox="0 0 160 48" fill="none" role="img" aria-label={demo?"Tendência ilustrativa de latência":`Tendência real de latência ${source}`}
    className="h-10 w-24 shrink-0 opacity-80 sm:w-32" preserveAspectRatio="none">
    <path d={line + " L156,45 L4,45 Z"} fill={color} opacity=".12"/>
    <path d={line} stroke={color} strokeWidth="2" strokeLinecap="round"
      strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
    <circle cx={points[points.length-1][0]} cy={points[points.length-1][1]} r="2.5" fill={color}/>
  </svg>;
}

type HistoryPoint={status:string;checked_at:string;latency_ms:number|null};
export function ServerCardView({server,displayedChecks,sparkSource,demo=false}:{server:any;displayedChecks:HistoryPoint[];sparkSource:string|null;demo?:boolean}){
  const delayed = demo ? false : isHttpCheckStale(server);
  const status = demo ? "up" : effectiveAccessStatus(server);
  const score = demo ? 98 : scoreOf([server]);
  const dns = demo ? "online" : dnsDisplayState(server);
  const danger = !delayed && (status === "down" || score < 70);
  const caution = !danger && (delayed || status === "degraded" || status === "unknown" || score < 90);
  const palette = danger ? {
    border: "border-rose-400/40 hover:border-rose-400/70",
    icon: "border-rose-400/25 bg-rose-500/15 text-rose-200",
    ink: "text-rose-300", glow: "bg-rose-500/20", line: "#fb7185",
  } : caution ? {
    border: "border-amber-400/30 hover:border-amber-400/60",
    icon: "border-amber-400/25 bg-amber-500/15 text-amber-200",
    ink: "text-amber-300", glow: "bg-amber-500/15", line: "#fbbf24",
  } : {
    border: "border-emerald-400/30 hover:border-emerald-400/60",
    icon: "border-emerald-400/25 bg-emerald-500/10 text-emerald-200",
    ink: "text-emerald-300", glow: "bg-emerald-500/15", line: "#34d399",
  };
  const serviceEvidence = demo ? {label:"IPTV não verificado",detail:"Exemplo ilustrativo"} : iptvServiceEvidence(server);
  const dnsText = dns === "paused" ? "Pausado"
    : dns === "disabled" ? "Desativado"
    : dns === "stale" ? "Sem checagem recente"
    : dns === "offline" ? "OFFLINE · acesso pelo domínio"
    : dns === "unstable" ? "Instável"
    : dns === "online" ? "Resolvido (IPTV não confirmado)" : "Aguardando";
  const latency = server.last_latency_ms != null && Number.isFinite(Number(server.last_latency_ms))
    ? Number(server.last_latency_ms) : null;
  const content=(<>

      <Card className={["relative isolate flex h-full min-h-[200px] flex-col overflow-hidden rounded-[26px] border bg-[#081425] p-4 text-white shadow-[0_18px_50px_-28px_rgba(3,12,28,0.9)] transition-[transform,border-color,box-shadow] duration-300 hover:-translate-y-0.5 hover:shadow-[0_22px_55px_-24px_rgba(22,101,255,0.3)] motion-reduce:transform-none motion-reduce:transition-none sm:p-5",palette.border].join(" ")}>
        <div className={["pointer-events-none absolute -right-12 -top-20 h-44 w-44 rounded-full blur-[60px]",palette.glow].join(" ")} aria-hidden="true"/>
        <div className="relative flex min-w-0 items-start gap-3">
          <div className={["flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border shadow-inner shadow-white/[0.05]",palette.icon].join(" ")}>
            <ServerIcon className="h-5 w-5" aria-hidden="true"/>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2">
              <h3 className="truncate text-base font-extrabold tracking-tight sm:text-lg">{server.name}</h3>
              <StatusDot status={status}/>
            </div>
            <p className={["mt-0.5 text-xs font-semibold",palette.ink].join(" ")} role={delayed ? "status" : undefined}>
              {delayed ? "HTTP atrasado · disponibilidade não confirmada"
                : "Saúde " + score + "% · " +
                  (status === "down" ? "Indisponível" : status === "unknown" ? "Em análise"
                    : status === "degraded" ? "Atenção" : healthLabel(score))}
            </p>
          </div>
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.05] text-slate-300 transition-colors group-hover:border-blue-400/40 group-hover:text-blue-300">
            <ChevronRight className="h-4 w-4" aria-hidden="true"/>
          </div>
        </div>
        {dns === "offline" && <p className="relative mt-2 text-[11px] font-semibold text-rose-300" role="status">{accessStatusLabel(server)}</p>}
        {serviceEvidence && <p className="relative mt-2 text-[11px] font-semibold text-amber-300" title={serviceEvidence.detail}>⚠️ {serviceEvidence.label}</p>}
        <div className="relative mt-4 flex flex-wrap items-center gap-x-2 gap-y-2 text-[11px]">
          <span className={["inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1.5 font-semibold",
              dns === "offline" ? "border-rose-500/30 bg-rose-500/10 text-rose-300" :
              ["stale","unstable","unknown"].includes(dns) ? "border-amber-400/25 bg-amber-400/10 text-amber-200" :
              "border-sky-400/25 bg-sky-400/10 text-sky-300"].join(" ")}>
            <Globe2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true"/>
            <span className="leading-snug">DNS: {dnsText}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-400">
            <Clock3 className="h-3.5 w-3.5" aria-hidden="true"/>
            {demo ? "Há 1min · exemplo" : server.last_dns_check_at ? "Há " + timeAgo(server.last_dns_check_at) : "DNS sem checagem"}
          </span>
        </div>
        <div className="relative mt-auto flex items-end justify-between gap-3 pt-3">
          <span className="inline-flex min-w-0 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.045] px-2.5 py-2 text-xs text-slate-300">
            <Gauge className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true"/>
            Latência:
            <strong className={["font-mono tabular-nums",latency != null && latency >= 3000 ? "text-amber-300" : "text-white"].join(" ")}>
              {latency === null ? "—" : latency + " ms"}
            </strong>
          </span>
          <LatencyTrend checks={displayedChecks} color={palette.line} source={sparkSource === "DNS" ? "DNS" : "HTTP"} demo={demo}/>
        </div>
        {server.ssl_days_remaining != null &&
          <div className="relative mt-2 text-right"><Badge variant="outline" className="border-white/15 text-[10px] text-slate-300">SSL {server.ssl_days_remaining}d</Badge></div>}
        <div className="relative mt-3 border-t border-white/[0.07] pt-3">
          <UptimeSparkline checks={displayedChecks} source={sparkSource === "DNS" ? "DNS" : "HTTP"}/>
          <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500">
            <span>{demo ? "Histórico ilustrativo · simulação" : sparkSource === "DNS" ? "Histórico DNS real · não confirma IPTV"
              : sparkSource === "HTTP Cloudflare" ? "Histórico HTTP real · Cloudflare"
              : sparkSource === "HTTP" ? "Histórico HTTP real"
              : sparkSource === "HTTP antigo" ? "Histórico HTTP antigo"
              : "Aguardando medições DNS/HTTP"}</span>
            <span>Últimas {Math.min(displayedChecks.length,40)}</span>
          </div>
        </div>
      </Card>
    </>);
  return demo?<div className="group h-full" aria-label="Servidor demonstrativo — dados simulados">{content}</div>:<Link to="/app/servers/$id" params={{id:server.id}} className="group block h-full rounded-[26px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-400">{content}</Link>;
}
export function DemoServerCard(){
 const checks=Array.from({length:40},(_,i)=>({status:i===17?"degraded":"up",checked_at:new Date(Date.now()-(39-i)*60000).toISOString(),latency_ms:[42,48,37,45,52,39,44,41][i%8]}));
 return <ServerCardView demo server={{name:"Servidor exemplo",last_latency_ms:42,last_dns_check_at:null,ssl_days_remaining:null}} displayedChecks={checks} sparkSource="HTTP Cloudflare"/>;
}
