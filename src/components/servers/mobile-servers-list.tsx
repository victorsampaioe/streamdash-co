import { Link } from "@tanstack/react-router";
import { ExternalLink, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { accessStatusLabel, dnsDisplayState, effectiveAccessStatus, iptvServiceEvidence } from "@/lib/dns-state";
import type { fetchServerList } from "@/lib/server-list-query";

type ServerRow = Awaited<ReturnType<typeof fetchServerList>>[number];

const statusStyles: Record<string, string> = {
  up: "border-emerald-500/35 bg-emerald-500/10 text-emerald-200",
  degraded: "border-amber-500/40 bg-amber-500/10 text-amber-200",
  down: "border-rose-500/40 bg-rose-500/10 text-rose-200",
  unknown: "border-slate-400/35 bg-slate-400/10 text-muted-foreground",
  paused: "border-slate-400/35 bg-slate-400/10 text-muted-foreground",
};
const dotStyles: Record<string, string> = {
  up: "bg-emerald-400",
  degraded: "bg-amber-400",
  down: "bg-rose-400",
  unknown: "bg-slate-400",
  paused: "bg-slate-400",
};
const shortStatus: Record<string, string> = {
  up: "HTTP respondendo",
  degraded: "Serviço degradado",
  down: "Offline",
  unknown: "Aguardando",
  paused: "Pausado",
};

function dnsLabel(s: ServerRow) {
  const state = dnsDisplayState(s);
  const label = state === "paused" ? "Pausado · estado não confirmado"
    : state === "disabled" ? "Desativado"
    : state === "stale" ? "Sem verificação recente"
    : state === "offline" ? "Offline"
    : state === "unstable" ? "Instável"
    : state === "online" ? "Resolvendo (não confirma IPTV)" : "Aguardando";
  const color = state === "offline" ? "text-rose-400"
    : ["stale", "unstable"].includes(state) ? "text-amber-400"
    : state === "online" ? "text-sky-400" : "text-muted-foreground";
  return { label, color };
}

export function MobileServersList({
  servers,
  total,
  isPaused,
  onRemove,
}: {
  servers: ServerRow[];
  total: number;
  isPaused: (server: ServerRow) => boolean;
  onRemove: (server: ServerRow) => void;
}) {
  return (
    <section aria-label="Servidores" className="overflow-hidden rounded-2xl border border-sky-500/25 bg-card/80 shadow-[0_12px_40px_-30px_rgba(30,100,220,.35)]">
      <div className="flex items-center justify-between border-b border-border/60 bg-muted/30 px-4 py-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">
        <span>Nome ({total})</span>
        <span>Status</span>
      </div>
      {servers.length === 0 && (
        <p className="px-4 py-10 text-center text-sm text-muted-foreground">Nenhum servidor encontrado.</p>
      )}
      {servers.map(server => {
        const paused = isPaused(server);
        const status = paused ? "paused" : effectiveAccessStatus(server);
        const dns = dnsLabel(server);
        const service = paused ? null : iptvServiceEvidence(server);
        return (
          <article key={server.id} className="border-b border-border/45 px-4 py-3.5 last:border-b-0">
            <div className="flex min-w-0 items-start justify-between gap-2">
              <Link
                to="/app/servers/$id"
                params={{ id: server.id }}
                className="min-w-0 flex-1 truncate text-[15px] font-bold leading-7 text-foreground hover:text-sky-400"
              >
                {server.name}
              </Link>
              <span
                className={`inline-flex min-h-7 max-w-[56%] shrink-0 items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] font-semibold leading-tight ${statusStyles[status] ?? statusStyles.unknown}`}
                title={paused ? "Servidor pausado" : accessStatusLabel(server)}
              >
                <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${dotStyles[status] ?? dotStyles.unknown}`} />
                <span className="whitespace-normal">{shortStatus[status] ?? shortStatus.unknown}</span>
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs">
              <span className={`min-w-0 break-words ${dns.color}`}>DNS: {dns.label}</span>
              {server.last_dns_check_at && (
                <time dateTime={server.last_dns_check_at} className="shrink-0 tabular-nums text-muted-foreground">
                  · {new Date(server.last_dns_check_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                </time>
              )}
            </div>
            {service && <p className="mt-1.5 text-[11px] font-semibold text-amber-300" title={service.detail}>⚠️ {service.label}</p>}
            <div className="mt-2 flex min-w-0 items-center justify-between gap-2">
              <span className="text-[11px] text-muted-foreground">
                HTTP: {effectiveAccessStatus(server) === "unknown" || server.last_latency_ms == null
                  ? "—" : `${server.last_latency_ms} ms`}
                <span className="mx-2 opacity-50">·</span>
                SSL: {server.ssl_days_remaining != null ? `${server.ssl_days_remaining} dias` : "—"}
              </span>
              <div className="flex shrink-0 items-center">
                {server.is_public && server.public_slug && (
                  <Link to="/status/$slug" params={{ slug: server.public_slug }} title="Ver página pública">
                    <Button variant="ghost" size="icon" className="h-9 w-9" aria-label={`Ver página pública de ${server.name}`}>
                      <ExternalLink className="h-4 w-4" />
                    </Button>
                  </Link>
                )}
                <Button variant="ghost" size="icon" className="h-9 w-9"
                  aria-label={`Remover ${server.name}`} onClick={() => onRemove(server)}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            </div>
          </article>
        );
      })}
    </section>
  );
}
