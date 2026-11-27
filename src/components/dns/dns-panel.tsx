import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  RefreshCw, Cloud, ShieldCheck, Globe, Activity, ArrowDown, Check, AlertTriangle, Clock,
} from "lucide-react";
import {
  LineChart, Line, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid, AreaChart, Area,
} from "recharts";
import { runDnsCheckNow, acknowledgeDnsAlert } from "@/lib/dns.functions";
import {dnsDisplayState} from "@/lib/dns-state";
import { RadarInteligenteDns } from "@/components/dns/radar-inteligente-dns";

type PingSample = {checkedAt:string;status:"reachable"|"packet_loss"|"no_reply"|"unknown";avgMs:number|null;minMs:number|null;maxMs:number|null;lossPct:number|null;sent:number|null;received:number|null};
type PingHistory = {state:"available"|"stale"|"pending"|"paused";items:PingSample[]};
async function getPingHistory(serverId:string):Promise<PingHistory>{
 const {data:{session},error}=await supabase.auth.getSession();
 const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
 if(error||!session?.access_token||!key)throw Error("Sessão expirada");
 const response=await fetch("https://streammonitor-dns-history.victorsampaio133.workers.dev/v1/history/ping?serverId="+encodeURIComponent(serverId),{headers:{Authorization:"Bearer "+session.access_token,"x-sm-public-key":key},cache:"no-store",signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw Error("Consulta indisponível");
 const result=await response.json();
 if(!["available","stale","pending","paused"].includes(result?.state)||!Array.isArray(result?.items))throw Error("Resposta inválida");
 return result as PingHistory;
}
export function PingPanel({serverId}:{serverId:string}){
 const q=useQuery({queryKey:["icmp-ping-history",serverId],queryFn:()=>getPingHistory(serverId),staleTime:60000,refetchInterval:60000,retry:1});
 const sample=q.data?.items[0];
 const state=q.data?.state;
 const fresh=state==="available"&&sample&&sample.status!=="unknown";
 const label=q.isPending?"Consultando":q.isError?"Consulta indisponível":state==="paused"?"Monitoramento pausado":state==="stale"?"Medição desatualizada":!fresh?"Aguardando medição válida":sample.status==="reachable"?"Respondendo ao ping":sample.status==="packet_loss"?"Perda de pacotes detectada":"Sem resposta ICMP";
 const metric=(v:number|null|undefined,unit:string)=>typeof v==="number"&&Number.isFinite(v)?v.toLocaleString("pt-BR",{maximumFractionDigits:1})+" "+unit:"—";
 return <Card className="space-y-3 p-4">
  <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="flex items-center gap-2 font-semibold"><Activity size={18}/> Conectividade de rede · Ping ICMP</h3><Badge variant="outline" className={fresh&&sample.status==="reachable"?"text-emerald-500":"text-amber-500"}>{label}</Badge></div>
  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[["Latência média",metric(fresh?sample.avgMs:null,"ms")],["Mínima",metric(fresh?sample.minMs:null,"ms")],["Máxima",metric(fresh?sample.maxMs:null,"ms")],["Perda de pacotes",metric(fresh?sample.lossPct:null,"%")]].map(([name,value])=><div key={name} className="rounded-xl border bg-background/40 p-3"><p className="text-xs text-muted-foreground">{name}</p><p className="mt-1 text-lg font-bold tabular-nums">{value}</p></div>)}</div>
  {sample&&state!=="paused"&&<p className="text-xs text-muted-foreground">Última medição: {new Date(sample.checkedAt).toLocaleString("pt-BR")} · {fresh&&sample.sent!==null?sample.received+"/"+sample.sent+" pacotes recebidos":"Sem resultado recente conclusivo"}</p>}
  <p className="text-xs text-muted-foreground">Sondagens realizadas em rotação no Brasil. A falta de resposta ICMP, isoladamente, não confirma queda do serviço. DNS e HTTP são verificados separadamente.</p>
 </Card>;
}

type Diagnosis = {dns:string;http:string;ping:string;diagnostic:string;dnsAt:string|null;httpAt:string|null;pingAt:string|null;healthyMinutes:number;httpCode:number|null};
type DiagnosisResponse = {state:"available"|"pending"|"paused";diagnosis:Diagnosis|null};
const diagnosisLabels:Record<string,string>={resolved:"Resolução confirmada",negative_confirmed:"Ausência confirmada",negative_pending:"Aguardando confirmação",partial:"Resolução parcial",recovering:"Recuperação em confirmação",stale:"Sem medição recente",inconclusive:"Inconclusivo",responding:"HTTP respondendo",redirect_unverified:"Redirecionamento não validado",http_failure:"Falha HTTP observada",http_limited:"Resposta HTTP limitada",reachable:"Respondendo ao ping",packet_loss:"Perda de pacotes",no_reply:"Sem resposta ICMP",no_recent_sample:"Sem amostra recente"};
const diagnosisSummary:Record<string,string>={conflicting_evidence:"Evidências divergentes; nova verificação necessária.",dns_failure_evidence:"Falha de resolução confirmada pelas consultas DNS.",http_failure_dns_resolves:"O domínio resolve, mas há falha no acesso HTTP.",dns_http_responding_not_playback:"DNS e HTTP respondem. A reprodução de conteúdo não foi confirmada por esses testes.",insufficient_recent_evidence:"Não há evidências recentes suficientes para concluir.",needs_confirmation:"Diagnóstico em confirmação; não confundir com queda definitiva."};
async function getDiagnosis(serverId:string):Promise<DiagnosisResponse>{
 const {data:{session},error}=await supabase.auth.getSession();
 const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
 if(error||!session?.access_token||!key)throw Error("Sessão expirada");
 const response=await fetch("https://streammonitor-dns-history.victorsampaio133.workers.dev/v1/diagnosis?serverId="+encodeURIComponent(serverId),{headers:{Authorization:"Bearer "+session.access_token,"x-sm-public-key":key},cache:"no-store",signal:AbortSignal.timeout(30000)});
 if(!response.ok)throw Error("Consulta indisponível");
 const result=await response.json();
 if(!["available","pending","paused"].includes(result?.state))throw Error("Resposta inválida");
 return result as DiagnosisResponse;
}
function DiagnosisPanel({serverId}:{serverId:string}){
 const q=useQuery({queryKey:["monitor-diagnosis-v2",serverId],queryFn:()=>getDiagnosis(serverId),refetchInterval:60000,staleTime:30000,retry:1});
 const d=q.isError?null:q.data?.diagnosis;
 const time=(at:string|null)=>at&&Number.isFinite(Date.parse(at))?new Date(at).toLocaleTimeString("pt-BR"):"—";
 const entries=d?[{label:"Resolução DNS",value:d.dns,at:d.dnsAt},{label:"Acesso HTTP",value:d.http,at:d.httpAt},{label:"Conectividade ICMP",value:d.ping,at:d.pingAt}]:[];
 return <Card className="space-y-3 p-4">
  <h3 className="flex items-center gap-2 font-semibold"><ShieldCheck size={20}/> Diagnóstico inteligente</h3>
  <p className="text-sm text-muted-foreground">{d?diagnosisSummary[d.diagnostic]??"Aguardando confirmação.":q.isError?"Diagnóstico temporariamente indisponível.":q.data?.state==="paused"?"Monitoramento pausado.":"Aguardando evidências recentes."}</p>
  {d&&<div className="grid gap-2 sm:grid-cols-3">{entries.map(e=><div key={e.label} className="rounded-xl border p-3"><p className="text-xs text-muted-foreground">{e.label}</p><p className="mt-1 text-sm font-semibold">{diagnosisLabels[e.value]??"Em análise"}</p><p className="mt-1 text-xs text-muted-foreground">Medição: {time(e.at)}</p></div>)}</div>}
  {d?.dns==="recovering"&&<p className="text-xs text-muted-foreground">Recuperação DNS: {d.healthyMinutes}/6 medições consecutivas; mínimo de cinco minutos.</p>}
  <p className="text-xs text-muted-foreground">A ausência de resposta ao ping não confirma indisponibilidade. O diagnóstico não altera diretamente o estado dos incidentes.</p>
 </Card>;
}

type ResolverResult = {
  code: string; name: string; country: string; ok: boolean;
  ips: string[]; response_ms: number | null; ttl: number | null; error: string | null;
};
type PropagationRegion = { code: string; name: string; flag: string; ok: boolean; matches: boolean; ips: string[] };

function scoreTone(score: number) {
  if (score >= 90) return { label: "Excelente", cls: "text-success", bar: "bg-success" };
  if (score >= 70) return { label: "Bom", cls: "text-primary", bar: "bg-primary" };
  if (score >= 50) return { label: "Atenção", cls: "text-warning", bar: "bg-warning" };
  return { label: "Crítico", cls: "text-destructive", bar: "bg-destructive" };
}

function fmtGap(seconds: number | null) {
  if (seconds == null) return "—";
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  if (d > 0) return `${d}d ${h}h`;
  const m = Math.floor((seconds % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export function DnsPanel({ serverId }: { serverId: string }) {
  const qc = useQueryClient();
  const runNow = useServerFn(runDnsCheckNow);
  const ackAlert = useServerFn(acknowledgeDnsAlert);
  const [checking, setChecking] = useState(false);

  const { data: dnsLive } = useQuery({
    queryKey: ["dns-live-status", serverId],
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("servers")
        .select("dns_status, dns_health_score, last_dns_check_at, dns_failure_count, dns_enabled, monitoring_paused, dns_recovery_last_probe_at, dns_recovery_success_streak")
        .eq("id", serverId).maybeSingle();
      if (error) throw error;
      return data;
    },
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
  });

  const { data: snapshots = [], isLoading, isError: snapshotsError } = useQuery({
    queryKey: ["dns-snapshots", serverId],
    queryFn: async () => {
      const { data, error } = await supabase.from("dns_snapshots").select("*")
        .eq("server_id", serverId)
        .order("checked_at", { ascending: false }).limit(80);
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 10_000,
    refetchInterval: checking ? 5_000 : 30_000,
    refetchOnWindowFocus: true,
  });

  const { data: history = [] } = useQuery({
    queryKey: ["dns-ip-history", serverId],
    queryFn: async () =>
      (await supabase.from("dns_ip_history").select("*").eq("server_id", serverId)
        .order("changed_at", { ascending: false }).limit(30)).data ?? [],
  });

  const { data: alerts = [] } = useQuery({
    queryKey: ["dns-alerts", serverId],
    queryFn: async () =>
      (await supabase.from("dns_alerts").select("*").eq("server_id", serverId)
        .is("acknowledged_at", null).order("created_at", { ascending: false }).limit(20)).data ?? [],
    refetchInterval: 15_000,
  });

  const latest = snapshots[0];
  const series = useMemo(
    () =>
      [...snapshots].reverse().map((s) => ({
        t: new Date(s.checked_at).toLocaleString([], { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }),
        ms: s.avg_response_ms ?? 0,
        score: s.health_score ?? 0,
        prop: s.propagation_pct ?? 0,
        up: s.status === "down" ? 0 : 100,
      })),
    [snapshots],
  );

  async function handleRun() {
    if (checking) return;
    setChecking(true);
    try {
      const r = await runNow({ data: { serverId } });
      toast.success(`DNS atualizado — Health Score ${r.score}%`);
      // As consultas são atualizadas sem reiniciar toda a tela.
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["dns-snapshots", serverId] }),
        qc.invalidateQueries({ queryKey: ["dns-live-status", serverId] }),
        qc.invalidateQueries({ queryKey: ["dns-ip-history", serverId] }),
        qc.invalidateQueries({ queryKey: ["dns-alerts", serverId] }),
      ]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível verificar o DNS. Tente novamente.");
    } finally {
      setChecking(false);
    }
  }

  async function ack(id: string) {
    await ackAlert({ data: { alertId: id } });
    qc.invalidateQueries({ queryKey: ["dns-alerts", serverId] });
  }

  const resolvers = (latest?.resolvers ?? []) as unknown as ResolverResult[];
  const propagation = (latest?.propagation ?? []) as unknown as PropagationRegion[];
  const records = (latest?.records ?? {}) as Record<string, string[]>;
  const tone = scoreTone(latest?.health_score ?? 0);
  const liveState = dnsDisplayState(dnsLive ?? {});

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-card/70 px-4 py-3">
        <div className="flex items-center gap-2 text-sm">
          <span className="h-2.5 w-2.5 rounded-full bg-primary" />
          <span className="font-medium">Estado do DNS</span>
          <span className={liveState === "offline" ? "font-bold text-red-400"
            : liveState === "stale" || liveState === "unstable" ? "font-bold text-amber-400"
            : liveState === "paused" ? "font-semibold text-muted-foreground" : "font-semibold text-primary"}>
            {liveState === "paused" ? "Monitoramento pausado · último estado não é atual"
              : liveState === "disabled" ? "Desativado"
              : liveState === "stale" ? "Sem verificação DNS recente"
              : liveState === "offline" ? "DNS offline confirmado"
              : liveState === "unstable" ? "DNS instável · aguardando confirmação"
              : liveState === "online" ? "DNS resolve · não confirma funcionamento do IPTV" : "Aguardando"}
          </span>
        </div>
        <span className="text-xs text-muted-foreground">
          {dnsLive?.last_dns_check_at
            ? `Última checagem: ${new Date(dnsLive.last_dns_check_at).toLocaleTimeString("pt-BR")}`
            : "Ainda sem checagem"}
        </span>
      </div>
      <DiagnosisPanel serverId={serverId} />
      <PingPanel serverId={serverId} />
      <RadarInteligenteDns serverId={serverId} />

      {dnsLive?.dns_enabled !== false && !dnsLive?.monitoring_paused &&
        (dnsLive?.dns_status === "offline" || Number(dnsLive?.dns_recovery_success_streak ?? 0) > 0) && (
        <Card className="border-blue-400/30 bg-blue-500/5 px-4 py-3" role="status">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-sm font-bold text-blue-300">
              <RefreshCw size={16} className="animate-spin" />
              Fila de Recuperação Inteligente
            </span>
            <Badge variant="outline" className="border-blue-400/30 text-blue-300">
              Prioridade alta · próximo ciclo disponível
            </Badge>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {Number(dnsLive?.dns_recovery_success_streak ?? 0) > 0
              ? "Primeira resposta saudável confirmada. Aguardando mais uma verificação independente antes do alerta de retorno."
              : "DNS offline confirmado. Sondas prioritárias procuram a recuperação sem confundir DNS com disponibilidade do servidor."}
          </p>
          {dnsLive?.dns_recovery_last_probe_at && (
            <p className="mt-1 text-xs text-muted-foreground">
              Última verificação da fila: {new Date(dnsLive.dns_recovery_last_probe_at).toLocaleString("pt-BR")}
            </p>
          )}
        </Card>
      )}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h3 className="font-medium">Inteligência de DNS</h3>
          <p className="text-xs text-muted-foreground">
            {latest ? `Última análise: ${new Date(latest.checked_at).toLocaleString()}` : "Ainda não analisado"}
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={handleRun} disabled={checking || liveState === "paused" || liveState === "disabled"} aria-busy={checking}>
          <RefreshCw className={`h-4 w-4 mr-1 ${checking ? "animate-spin" : ""}`} />
          {checking ? "Verificando DNS..." : "Verificar DNS agora"}
        </Button>
      </div>

      {checking && (
        <div role="status" className="rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-primary">
          Consultando os resolvedores DNS. Você pode continuar navegando enquanto a análise é executada.
        </div>
      )}
      {snapshotsError && (
        <div role="alert" className="rounded-lg border border-destructive/25 p-3 text-sm text-destructive">
          Não foi possível atualizar o histórico DNS. Os dados exibidos podem estar desatualizados.
        </div>
      )}
      {!latest && !isLoading && !snapshotsError && (
        <Card className="p-8 text-center text-sm text-muted-foreground border-dashed">
          Clique em <strong>Analisar agora</strong> para checar resolvedores, propagação, proxy Cloudflare, DNSSEC e WHOIS.
        </Card>
      )}

      {latest && (
        <>
          {alerts.length > 0 && (
            <Card className="p-4 space-y-2 border-warning/40">
              <h4 className="text-sm font-medium flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-warning" /> Alertas inteligentes</h4>
              <ul className="space-y-2">
                {alerts.map((a) => (
                  <li key={a.id} className="flex items-start justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <div className="font-medium break-words">{a.title}</div>
                      {a.detail && <div className="text-xs text-muted-foreground font-mono break-all">{a.detail}</div>}
                      <div className="text-[11px] text-muted-foreground">{new Date(a.created_at).toLocaleString()}</div>
                    </div>
                    <Button size="sm" variant="ghost" className="shrink-0" onClick={() => ack(a.id)}>
                      <Check className="h-4 w-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <div className="grid gap-4 md:grid-cols-3">
            <Card className="p-5 md:col-span-1">
              <div className="text-xs text-muted-foreground mb-1">DNS Health Score</div>
              <div className={`text-4xl font-semibold ${tone.cls}`}>{latest.health_score ?? 0}%</div>
              <div className="h-2 rounded-full bg-muted mt-3 overflow-hidden">
                <div className={`h-full ${tone.bar}`} style={{ width: `${latest.health_score ?? 0}%` }} />
              </div>
              <div className={`text-sm mt-2 ${tone.cls}`}>{tone.label}</div>
            </Card>

            <Card className="p-5 md:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-4">
              <Stat icon={<Cloud className="h-4 w-4" />} label="Proxy Cloudflare" value={latest.cloudflare_proxy ? "Ativo" : "DNS Only"} />
              <Stat icon={<Activity className="h-4 w-4" />} label="Resposta média" value={latest.avg_response_ms != null ? `${latest.avg_response_ms}ms` : "—"} />
              <Stat icon={<Clock className="h-4 w-4" />} label="TTL" value={latest.ttl_seconds != null ? `${latest.ttl_seconds}s` : "—"} />
              <Stat icon={<ShieldCheck className="h-4 w-4" />} label="DNSSEC" value={latest.dnssec == null ? "—" : latest.dnssec ? "Válido" : "Inativo"} />
            </Card>
          </div>

          {/* Comparação de resolvedores */}
          <Card className="p-5">
            <h4 className="text-sm font-medium mb-3">Comparação entre resolvedores</h4>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="text-muted-foreground">
                  <tr className="text-left">
                    <th className="py-2 pr-4 font-medium">Resolver</th>
                    <th className="py-2 pr-4 font-medium">IP</th>
                    <th className="py-2 pr-4 font-medium">Tempo</th>
                    <th className="py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {resolvers.map((r) => {
                    const divergent = r.ok && latest.primary_ip != null && !r.ips.includes(latest.primary_ip);
                    return (
                      <tr key={r.code} className="border-t border-border/40">
                        <td className="py-2 pr-4">{r.name}<div className="text-[11px] text-muted-foreground">{r.country}</div></td>
                        <td className="py-2 pr-4 font-mono break-all">{r.ips.join(", ") || "—"}</td>
                        <td className="py-2 pr-4 font-mono">{r.response_ms != null ? `${r.response_ms} ms` : "—"}</td>
                        <td className="py-2">
                          {!r.ok ? <Badge variant="destructive">{r.error ?? "falha"}</Badge>
                            : divergent ? <Badge variant="outline" className="text-warning">⚠ divergente</Badge>
                            : <Badge variant="outline" className="text-success">✅ ok</Badge>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="grid gap-4 md:grid-cols-2">
            {/* Propagação */}
            <Card className="p-5">
              <h4 className="text-sm font-medium mb-1">Propagação</h4>
              <div className="text-3xl font-semibold mb-3">{latest.propagation_pct ?? 0}%</div>
              <div className="h-2 rounded-full bg-muted mb-4 overflow-hidden">
                <div className="h-full bg-primary" style={{ width: `${latest.propagation_pct ?? 0}%` }} />
              </div>
              <ul className="space-y-1.5 text-sm">
                {propagation.map((p) => (
                  <li key={p.code} className="flex items-center justify-between">
                    <span>{p.flag} {p.name}</span>
                    <span className="font-mono text-xs">
                      {p.matches ? "✅" : p.ok ? "⏳" : "⚠"} {p.ips[0] ?? "—"}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>

            {/* Informações avançadas */}
            <Card className="p-5 space-y-2">
              <h4 className="text-sm font-medium flex items-center gap-2 mb-2"><Globe className="h-4 w-4" /> Informações avançadas</h4>
              <Row label="ASN" value={latest.asn ?? "—"} />
              <Row label="Datacenter / Org" value={latest.datacenter ?? "—"} />
              <Row label="País / Cidade" value={[latest.city, latest.country].filter(Boolean).join(", ") || "—"} />
              <Row label="IPv4" value={latest.ipv4?.join(", ") || "—"} mono />
              <Row label="IPv6" value={latest.ipv6?.join(", ") || "—"} mono />
              <Row label="Nameservers" value={latest.nameservers?.join(", ") || "—"} mono />
              <Row label="Registrar" value={latest.registrar ?? "—"} />
              <Row
                label="Expiração do domínio"
                value={latest.domain_expires_at ? new Date(latest.domain_expires_at).toLocaleDateString() : "—"}
              />
            </Card>
          </div>

          {/* Registros */}
          <Card className="p-5">
            <h4 className="text-sm font-medium mb-3">Registros encontrados</h4>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {["A", "AAAA", "CNAME", "MX", "TXT", "NS", "SRV"].map((t) => (
                <div key={t} className="rounded-lg border border-border/60 p-3">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold">{t}</span>
                    <Badge variant="outline" className="text-[10px]">{records[t]?.length ?? 0}</Badge>
                  </div>
                  <div className="text-[11px] font-mono text-muted-foreground break-all line-clamp-4">
                    {records[t]?.length ? records[t].join("\n") : "—"}
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* Diagnóstico */}
          <Card className="p-5">
            <h4 className="text-sm font-medium mb-3">Diagnóstico automático</h4>
            <ul className="space-y-1.5 text-sm text-muted-foreground list-disc pl-5">
              {(latest.diagnosis ?? []).map((d: string, i: number) => <li key={i}>{d}</li>)}
            </ul>
          </Card>

          {/* Gráficos */}
          <div className="grid gap-4 md:grid-cols-2">
            <Chart title="Tempo de resposta DNS" data={series} dataKey="ms" unit="ms" color="var(--color-primary)" />
            <Chart title="Health Score ao longo do tempo" data={series} dataKey="score" unit="%" color="var(--color-success)" />
            <Chart title="Histórico de propagação" data={series} dataKey="prop" unit="%" color="var(--color-warning)" area />
            <Chart title="Disponibilidade do DNS" data={series} dataKey="up" unit="%" color="var(--color-primary)" area />
          </div>

          {/* Histórico de mudanças */}
          <Card className="p-5">
            <h4 className="text-sm font-medium mb-3">Histórico de mudanças de IP</h4>
            {history.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma mudança registrada.</p>
            ) : (
              <ul className="space-y-3">
                {history.map((h) => (
                  <li key={h.id} className="text-sm">
                    <div className="text-xs text-muted-foreground">
                      {new Date(h.changed_at).toLocaleDateString()} · {new Date(h.changed_at).toLocaleTimeString()}
                      {h.seconds_since_previous != null && ` · ${fmtGap(h.seconds_since_previous)} desde a anterior`}
                    </div>
                    <div className="font-mono text-xs mt-1">{h.old_ip ?? "—"}</div>
                    <ArrowDown className="h-3 w-3 text-muted-foreground my-0.5" />
                    <div className="font-mono text-xs font-medium">{h.new_ip ?? "—"}</div>
                    {h.old_asn !== h.new_asn && (
                      <div className="text-[11px] text-warning mt-0.5">ASN: {h.old_asn ?? "—"} → {h.new_asn ?? "—"}</div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div>
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1">{icon}{label}</div>
      <div className="text-sm font-medium break-words">{value}</div>
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3 text-xs">
      <span className="text-muted-foreground shrink-0">{label}</span>
      <span className={`text-right break-all ${mono ? "font-mono" : ""}`}>{value}</span>
    </div>
  );
}

function Chart({
  title, data, dataKey, unit, color, area,
}: {
  title: string;
  data: Array<Record<string, string | number>>;
  dataKey: string;
  unit: string;
  color: string;
  area?: boolean;
}) {
  return (
    <Card className="p-5">
      <h4 className="text-sm font-medium mb-3">{title}</h4>
      <div className="h-52">
        <ResponsiveContainer width="100%" height="100%">
          {area ? (
            <AreaChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" opacity={0.4} />
              <XAxis dataKey="t" tick={{ fontSize: 10 }} stroke="var(--color-muted-foreground)" />
              <YAxis tick={{ fontSize: 10 }} stroke="var(--color-muted-foreground)" unit={unit} />
              <Tooltip contentStyle={{ background: "var(--color-card)", border: "1px solid var(--color-border)", borderRadius: 8, fontSize: 12 }} />
              <Area type="monotone" dataKey={dataKey} stroke={color} fill={color} fillOpacity={0.15} strokeWidth={2} />
            </AreaChart>
          ) : (
            <LineChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" opacity={0.4} />
              <XAxis dataKey="t" tick={{ fontSize: 10 }} stroke="var(--color-muted-foreground)" />
              <YAxis tick={{ fontSize: 10 }} stroke="var(--color-muted-foreground)" unit={unit} />
              <Tooltip contentStyle={{ background: "var(--color-card)", border: "1px solid var(--color-border)", borderRadius: 8, fontSize: 12 }} />
              <Line type="monotone" dataKey={dataKey} stroke={color} strokeWidth={2} dot={false} />
            </LineChart>
          )}
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
