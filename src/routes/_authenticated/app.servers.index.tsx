import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState, useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import { backendConfig } from "@/lib/backend/mode";
import { fetchNativeServerSnapshot } from "@/lib/backend/native-server-snapshot";
import { fetchServerList, SERVER_LIST_QUERY_KEY, SERVER_LIST_REFRESH_MS, SERVER_LIST_STALE_MS } from "@/lib/server-list-query";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusDot } from "@/components/status-dot";
import { SearchInput } from "@/components/app-shell";
import { MobileServersList } from "@/components/servers/mobile-servers-list";
import { useSubscription } from "@/hooks/use-subscription";
import { Plus, ServerIcon, Trash2, ExternalLink, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { effectiveAccessStatus, accessStatusLabel, dnsDisplayState, iptvServiceEvidence } from "@/lib/dns-state";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/_authenticated/app/servers/")({
  component: ServersList,
});

type StatusFilter = "all" | "active" | "up" | "warning" | "down" | "paused";

const FILTERS: { key: StatusFilter; label: string; dot?: string }[] = [
  { key: "all", label: "Todos" },
  { key: "active", label: "Ativos" },
  { key: "up", label: "HTTP OK", dot: "bg-emerald-400" },
  { key: "warning", label: "Atenção", dot: "bg-amber-400" },
  { key: "down", label: "Offline", dot: "bg-rose-400" },
  { key: "paused", label: "Pausados", dot: "bg-slate-300" },
];

const mobileViewport = "(max-width: 767px)";
function subscribeMobile(onChange: () => void) {
  if (typeof window === "undefined") return () => {};
  const media = window.matchMedia(mobileViewport);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}
const mobileSnapshot = () =>
  typeof window !== "undefined" && window.matchMedia(mobileViewport).matches;
const pageSize = 40;

function ServersList() {
  if (backendConfig.mode === "cloudflare" && backendConfig.apiBase) return <NativeServersList apiBase={backendConfig.apiBase} />;
  return <LegacyServersList />;
}

function NativeServersList({ apiBase }: { apiBase: string }) {
  const [q,setQ]=useState("");
  const inventory=useQuery({queryKey:["cloudflare-server-snapshot",apiBase],queryFn:()=>fetchNativeServerSnapshot(apiBase),staleTime:20_000,refetchInterval:30_000,retry:1});
  const search=q.trim().toLocaleLowerCase("pt-BR");
  const rows=inventory.data?.filter(s=>[s.name,s.host].some(x=>(x??"").toLocaleLowerCase("pt-BR").includes(search)))??[];
  return <div className="space-y-4 pb-4 md:space-y-6">
    <h1 className="text-2xl font-bold">Servidores</h1>
    <Card className="p-4 text-sm text-muted-foreground">Dados sincronizados do D1. Nesta etapa, a leitura está disponível; edição, remoção e monitoramento em tempo real ainda não foram migrados.</Card>
    <SearchInput value={q} onChange={setQ} placeholder="Buscar servidor ou DNS..." />
    {inventory.isPending ? <p role="status">Carregando servidores...</p> :
     inventory.isError ? <Card className="p-4"><p role="alert">Não foi possível consultar a lista atual.</p><Button variant="outline" onClick={()=>void inventory.refetch()}>Tentar novamente</Button></Card> :
     <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{rows.map(s=><Card key={s.server_id} className="p-4 space-y-2"><div className="flex items-center gap-2"><ServerIcon className="h-5 w-5 text-primary"/><h2 className="font-semibold break-all">{s.name??"Servidor"}</h2></div><p className="text-sm text-muted-foreground break-all">{s.host??"DNS não informado"}</p><p className="text-sm">Último estado espelhado: {s.current_status??"Não verificado"}</p><p className="text-sm">DNS: {s.dns_status??"Não verificado"}</p></Card>)}{!rows.length&&<p>Nenhum servidor encontrado.</p>}</div>}
  </div>;
}

function LegacyServersList() {
  const [q, setQ] = useState("");
  const [target, setTarget] = useState<{ id: string; name: string } | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [visibleLimit, setVisibleLimit] = useState(pageSize);
  const mobile = useSyncExternalStore(subscribeMobile, mobileSnapshot, () => false);
  const updateSearch = (value: string) => { setQ(value); setVisibleLimit(pageSize); };
  const { data: sub } = useSubscription();
  const paused = sub ? !sub.isActive : false;
  const qc = useQueryClient();
  const { data: servers = [] } = useQuery({
    queryKey: SERVER_LIST_QUERY_KEY,
    queryFn: fetchServerList,
    staleTime: SERVER_LIST_STALE_MS,
    refetchInterval: SERVER_LIST_REFRESH_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.rpc("delete_server", { _id: id });
      if (error) throw error;
      if (data === false) throw new Error("Servidor não encontrado ou já removido");
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["servers"] }); toast.success("Servidor removido"); setTarget(null); },
    onError: (e: Error) => toast.error(e.message ?? "Falha ao remover"),
  });

  const normalizedQuery = q.trim().toLocaleLowerCase("pt-BR");
  // Also used by the table rows below; keep it in component scope.
  const isPaused = (server: (typeof servers)[number]) =>
    paused || server.monitoring_paused === true;
  const { filtered, counts } = useMemo(() => {
    const searched = normalizedQuery
      ? servers.filter(s =>
          `${s.name} ${s.description ?? ""}`.toLocaleLowerCase("pt-BR").includes(normalizedQuery))
      : servers;
    const byStatus = (s: (typeof servers)[number]) => {
      if (statusFilter === "paused") return isPaused(s);
      if (statusFilter === "active") return !isPaused(s);
      if (statusFilter === "up") return !isPaused(s) && effectiveAccessStatus(s) === "up";
      if (statusFilter === "warning") return !isPaused(s) && ["degraded", "unknown"].includes(effectiveAccessStatus(s));
      if (statusFilter === "down") return !isPaused(s) && effectiveAccessStatus(s) === "down";
      return !isPaused(s);
    };
    const counts = { all: 0, active: 0, up: 0, warning: 0, down: 0, paused: 0 };
    for (const s of searched) {
      counts.all++;
      if (isPaused(s)) { counts.paused++; continue; }
      counts.active++;
      const state = effectiveAccessStatus(s);
      if (state === "up") counts.up++;
      else if (state === "down") counts.down++;
      else if (state === "degraded" || state === "unknown") counts.warning++;
    }
    return { filtered: searched.filter(byStatus), counts };
  }, [servers, normalizedQuery, paused, statusFilter]);

  const visible = filtered.slice(0, visibleLimit);

  return (
    <div className="space-y-4 pb-4 md:space-y-6">
      <div className="md:hidden">
        <label htmlFor="server-search-mobile" className="sr-only">Buscar servidores</label>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-sky-300/80" />
          <Input
            id="server-search-mobile"
            type="search"
            value={q}
            onChange={event => updateSearch(event.target.value)}
            placeholder="Buscar servidores..."
            autoComplete="off"
            className="h-12 w-full rounded-xl border-sky-400/25 bg-card/70 pl-11 text-base shadow-sm placeholder:text-muted-foreground focus-visible:ring-sky-400/50"
          />
        </div>
      </div>
      <div data-section="Infraestrutura" className="sm-workspace-header sm-section-hero hidden md:flex">
        <div className="flex min-w-0 items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary"><ServerIcon className="h-7 w-7" /></div>
          <div className="min-w-0">
            <p className="mb-1 text-[11px] font-bold uppercase tracking-[.16em] text-primary">Infraestrutura / Inventário</p>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Meus servidores</h1>
            <p className="text-sm text-muted-foreground">Gerencie hosts, status e disponibilidade em um só lugar.</p>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
          <SearchInput value={q} onChange={updateSearch} />
          <Link to="/app/servers/new" className="w-full sm:w-auto"><Button className="w-full sm:w-auto shrink-0"><Plus className="h-4 w-4 sm:mr-1" /><span className="sm:inline">Novo</span></Button></Link>
        </div>
      </div>

      <div role="group" aria-label="Filtrar servidores" className="grid grid-cols-2 gap-2 rounded-2xl border border-sky-500/20 bg-card/60 p-3 min-[370px]:grid-cols-3 md:flex md:flex-wrap">
        {FILTERS.map(f => (
          <button
            type="button"
            key={f.key}
            aria-pressed={statusFilter === f.key}
            onClick={() => { setStatusFilter(f.key); setVisibleLimit(pageSize); }}
            className={`flex h-11 min-w-0 items-center justify-between gap-1.5 rounded-xl border px-2 text-[11px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 sm:px-3 sm:text-sm md:h-10 md:justify-start ${statusFilter === f.key
              ? "border-blue-400/70 bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-[0_5px_20px_-12px_rgba(37,99,235,.9)]"
              : "border-sky-400/20 bg-background/60 text-foreground hover:border-sky-400/50 hover:bg-sky-400/5"}`}
          >
            <span className="flex min-w-0 items-center gap-1.5 whitespace-nowrap">
              {f.dot && <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${f.dot}`} />}
              <span>{f.label}</span>
            </span>
            <span className="shrink-0 tabular-nums text-[11px] opacity-80 sm:text-xs">{counts[f.key]}</span>
          </button>
        ))}
      </div>

      {mobile ? (
        <MobileServersList
          servers={visible}
          total={filtered.length}
          isPaused={isPaused}
          onRemove={server => setTarget({ id: server.id, name: server.name })}
        />
      ) : (
        <Card className="overflow-hidden rounded-2xl border-border/70">
          <div className="overflow-x-auto scrollbar-hide">
            <table className="w-full text-sm min-w-[640px] border-separate border-spacing-0">
            <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="text-left p-3 font-medium">Nome</th>
                <th className="text-left p-3 font-medium">Status</th>
                <th className="text-left p-3 font-medium">Latência</th>
                <th className="text-left p-3 font-medium">SSL</th>
                <th className="text-right p-3 font-medium">Ações</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr><td colSpan={5} className="p-8 text-center text-muted-foreground">
                  <ServerIcon className="h-6 w-6 mx-auto mb-2 opacity-50" />
                  Nenhum servidor.
                </td></tr>
              )}
              {visible.map((s) => (
                <tr key={s.id} className="border-t border-border/60 hover:bg-primary/5 transition-colors">
                  <td className="p-3 font-medium">
                    <Link to="/app/servers/$id" params={{ id: s.id }} className="hover:text-primary">{s.name}</Link>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                      <span className={dnsDisplayState(s) === "offline" ? "text-red-400 font-semibold"
                        : ["stale","unstable"].includes(dnsDisplayState(s)) ? "text-amber-400 font-semibold"
                        : dnsDisplayState(s) === "paused" ? "text-muted-foreground" : "text-primary"}>
                        DNS: {dnsDisplayState(s) === "paused" ? "Pausado · último estado não confirmado"
                          : dnsDisplayState(s) === "disabled" ? "Desativado"
                          : dnsDisplayState(s) === "stale" ? "Sem verificação recente"
                          : dnsDisplayState(s) === "offline" ? "Offline"
                          : dnsDisplayState(s) === "unstable" ? "Instável"
                          : dnsDisplayState(s) === "online" ? "Resolvendo (não confirma IPTV)" : "Aguardando"}
                      </span>
                      <span className="text-muted-foreground">
                        {s.last_dns_check_at ? `· ${new Date(s.last_dns_check_at).toLocaleTimeString("pt-BR", {hour:"2-digit", minute:"2-digit"})}` : ""}
                      </span>
                    </div>
                  </td>
                  <td className="p-3">
                    {isPaused(s) ? (
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/50 inline-block shrink-0" />
                        <div className="leading-tight">
                          <span className="text-xs font-medium">⚪ Pausado</span>
                          <p className="text-[11px] text-muted-foreground">
                            Motivo: {(s as any).paused_reason === "no_credits" ? "Revendedor sem créditos" : "Assinatura expirada"}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <StatusDot status={effectiveAccessStatus(s)} />
                          <span className="text-xs font-medium">{accessStatusLabel(s)}</span>
                        </div>
                        {iptvServiceEvidence(s) && (
                          <div className="text-[11px] font-semibold text-amber-500" title={iptvServiceEvidence(s)?.detail}>
                            ⚠️ {iptvServiceEvidence(s)?.label}
                          </div>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="p-3 font-mono text-xs">{effectiveAccessStatus(s) === "unknown" ? "—" : `${s.last_latency_ms ?? "—"} ms`}</td>
                  <td className="p-3 font-mono text-xs">{s.ssl_days_remaining != null ? `${s.ssl_days_remaining}d` : "—"}</td>
                  <td className="p-3 text-right">
                    {s.is_public && s.public_slug && (
                      <Link to="/status/$slug" params={{ slug: s.public_slug }}>
                        <Button variant="ghost" size="icon" title="Ver página pública"><ExternalLink className="h-4 w-4" /></Button>
                      </Link>
                    )}
                    <Button variant="ghost" size="icon" onClick={() => setTarget({ id: s.id, name: s.name })} title="Remover">
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </Card>
      )}
      {visibleLimit < filtered.length && (
        <div className="flex flex-col items-center gap-2">
          <p className="text-xs tabular-nums text-muted-foreground">Exibindo {visible.length} de {filtered.length} servidores</p>
          <Button variant="outline" onClick={() => setVisibleLimit(n => n + pageSize)} className="w-full sm:w-auto">
            Carregar mais servidores
          </Button>
        </div>
      )}

      <AlertDialog open={!!target} onOpenChange={(o) => { if (!o && !del.isPending) setTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover servidor</AlertDialogTitle>
            <AlertDialogDescription>
              Isso apaga permanentemente "{target?.name}" e todo o histórico de monitoramento. Não dá para desfazer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={del.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={del.isPending}
              onClick={(e) => { e.preventDefault(); if (target) del.mutate(target.id); }}
            >
              {del.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
              {del.isPending ? "Removendo..." : "Remover"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
