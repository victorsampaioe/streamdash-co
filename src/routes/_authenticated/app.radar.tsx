import type { ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Activity, AlertTriangle, CheckCircle2, Clock3, ExternalLink, Globe2, MapPin, RefreshCw, ShieldAlert, WifiOff } from "lucide-react";
import { getRadarSnapshot } from "@/lib/radar.functions";
import type { ExternalIncident } from "@/lib/radar.server";

export const Route = createFileRoute("/_authenticated/app/radar")({
  component: RadarPage,
});

const statusText: Record<ExternalIncident["status"], string> = {
  operational: "Normal",
  degraded: "Instável",
  partial_outage: "Falha parcial",
  major_outage: "Falha geral",
  maintenance: "Manutenção",
  unknown: "Não verificado",
};
const statusColor: Record<ExternalIncident["status"], string> = {
  operational: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  degraded: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  partial_outage: "border-orange-500/30 bg-orange-500/10 text-orange-300",
  major_outage: "border-rose-500/30 bg-rose-500/10 text-rose-300",
  maintenance: "border-sky-500/30 bg-sky-500/10 text-sky-300",
  unknown: "border-slate-500/30 bg-slate-500/10 text-slate-300",
};
const hour = (date: string | null | undefined) => {
  if (!date || !Number.isFinite(Date.parse(date))) return "Sem atualização";
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle:"short",timeStyle:"short" }).format(new Date(date));
};

function RadarPage() {
  const { data, isPending, isFetching, isError, refetch } = useQuery({
    queryKey: ["radar-snapshot-v4"],
    queryFn: () => getRadarSnapshot(),
    staleTime: 90_000,
    refetchInterval: 120_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    retry: 1,
  });
  if (isPending && !data) return <div className="space-y-4" role="status" aria-live="polite">
    <div className="h-44 animate-pulse rounded-2xl bg-card/80" />
    <div className="grid gap-3 sm:grid-cols-3">{[1,2,3].map(i=><div key={i} className="h-28 animate-pulse rounded-xl bg-card/70" />)}</div>
  </div>;
  if (!data) return <div className="rounded-2xl border border-amber-500/30 bg-card p-6">
    <h1 className="text-xl font-bold">Radar Brasil indisponível</h1>
    <p className="mt-2 text-sm text-muted-foreground">Não foi possível consultar as fontes agora. Isso não confirma uma queda dos servidores.</p>
    <button className="mt-4 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white" onClick={()=>void refetch()}>Tentar novamente</button>
  </div>;

  const services = data.externalIncidents;
  const verified = services.filter(s=>s.status!=="unknown");
  const affected = services.filter(s=>["degraded","partial_outage","major_outage"].includes(s.status));
  const normal = services.filter(s=>s.status==="operational").length;
  const fresh = verified.length;
  const regions = data.brazil ?? [];
  const regionalEnough = regions.some(x=>x.status!=="insufficient");

  return (
    <main className="sm-page sm-page-radar min-w-0 space-y-5 pb-8">
      <section data-section="Radar Brasil" className="relative overflow-hidden rounded-3xl border border-sky-500/30 bg-gradient-to-br from-[#10274d] via-[#07172f] to-background p-5 shadow-[0_20px_60px_-45px_rgba(30,130,240,.7)] sm:p-7">
        <div className="absolute right-0 top-0 h-44 w-44 rounded-full bg-sky-500/10 blur-3xl" aria-hidden="true" />
        <div className="relative flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-sky-400/25 bg-sky-400/10 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-sky-300"><Globe2 className="h-4 w-4" /> Inteligência de conectividade</span>
            <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">Radar <span className="text-sky-400">Brasil</span></h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">Confira incidentes confirmados por serviços de infraestrutura e, quando houver sondas brasileiras recentes, veja sinais de falha por região.</p>
          </div>
          <button type="button" disabled={isFetching} onClick={()=>void refetch()} className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-sky-400/30 bg-sky-500/15 px-4 text-sm font-bold text-sky-100 transition hover:bg-sky-500/25 disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${isFetching?"animate-spin":""}`}/>{isFetching?"Atualizando...":"Atualizar radar"}</button>
        </div>
        <p className="relative mt-4 flex items-center gap-2 text-xs text-slate-400"><Clock3 className="h-3.5 w-3.5" /> Última coleta: {hour(data.generated_at)} (horário de Brasília)</p>
      </section>

      <section aria-label="Resumo de infraestrutura" className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Metric icon={<Globe2 className="h-4 w-4"/>} value={services.length} label="Fontes públicas" description="Consultadas" />
        <Metric icon={<CheckCircle2 className="h-4 w-4 text-emerald-400"/>} value={normal} label="Operacionais" description="Status oficial normal" />
        <Metric icon={<AlertTriangle className="h-4 w-4 text-amber-400"/>} value={affected.length} label="Com problemas" description="Informados pela fonte" />
        <Metric icon={<Activity className="h-4 w-4 text-sky-400"/>} value={fresh} label="Verificadas" description="Responderam à consulta" />
      </section>

      {(isError || verified.length!==services.length) && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-xs text-amber-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Algumas fontes não responderam. Elas aparecem como <strong>Não verificado</strong>, e não como online ou offline. Consulte novamente mais tarde.</span>
        </div>
      )}

      <section className="space-y-3">
        <div className="flex items-center gap-2"><MapPin className="h-5 w-5 text-sky-400" /><h2 className="text-lg font-bold">Verificações no Brasil</h2></div>
        <p className="text-sm text-muted-foreground">Mostramos apenas medições reais e recentes dos seus servidores. Um teste de DNS ou HTTP não garante que os canais IPTV estejam funcionando.</p>
        {regions.length===0 ? (
          <div className="flex items-start gap-3 rounded-2xl border border-sky-500/20 bg-card/80 p-4">
            <WifiOff className="mt-0.5 h-5 w-5 shrink-0 text-sky-300" />
            <div><h3 className="font-semibold">Aguardando medições brasileiras</h3><p className="mt-1 text-sm text-muted-foreground">Não há sondas recentes do Brasil suficientes para dizer se existe uma falha regional. As medições globais da Cloudflare não são tratadas como sondas brasileiras.</p></div>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {regions.map(r=><div key={r.code} className="rounded-2xl border border-border/60 bg-card/80 p-4">
              <div className="flex items-center justify-between gap-2"><span className="font-bold">{r.label}</span>
              <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${r.status==="normal"?statusColor.operational:r.status==="down"?statusColor.major_outage:r.status==="attention"?statusColor.degraded:statusColor.unknown}`}>{r.status==="normal"?"Sem falha relevante":r.status==="down"?"Falhas observadas":r.status==="attention"?"Instabilidade":"Dados insuficientes"}</span></div>
              <p className="mt-2 text-xs text-muted-foreground">{r.samples} servidores medidos · {r.responding} respondendo · {r.degraded} instáveis · {r.down} com falha</p>
              <p className="mt-2 text-xs text-muted-foreground">Última sonda: {hour(r.checkedAt)}</p>
            </div>)}
          </div>
        )}
        {!regionalEnough && <p className="text-xs text-muted-foreground">Para confirmar uma falha regional, são necessárias várias medições independentes e recentes. Enquanto isso, o estado da região fica inconclusivo.</p>}
        <div className="flex flex-col gap-2 rounded-xl border border-sky-500/20 bg-sky-500/5 p-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-relaxed text-muted-foreground">Quer fazer uma conferência gratuita? Abra o seu servidor e use a verificação DNS mundial (Globalping), que inclui o Brasil quando há sondas disponíveis.</p>
          <Link to="/app/servers" className="shrink-0 rounded-lg bg-sky-600 px-3 py-2 text-center text-xs font-bold text-white hover:bg-sky-500">Meus servidores</Link>
        </div>
        {data.regionSourceError && <p className="text-xs text-amber-300">As medições regionais não puderam ser consultadas nesta atualização.</p>}
      </section>

      <section className="space-y-3">
        <div className="flex items-center gap-2"><ShieldAlert className="h-5 w-5 text-sky-400"/><h2 className="text-lg font-bold">Status das plataformas</h2></div>
        <p className="text-sm text-muted-foreground">APIs públicas e gratuitas dos próprios provedores. A indisponibilidade de um serviço global não significa automaticamente falha de IPTV no Brasil.</p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {services.map(service=><article key={service.provider} className="min-w-0 rounded-2xl border border-border/60 bg-card/85 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h3 className="min-w-0 text-base font-bold">{service.provider}</h3>
              <span className={`rounded-full border px-2.5 py-1 text-xs font-bold ${statusColor[service.status]}`}>{statusText[service.status]}</span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{service.status==="unknown"?"A fonte não respondeu nesta consulta.":service.summary}</p>
            {service.description && <p className="mt-2 line-clamp-2 text-sm text-amber-200">{service.description}</p>}
            <p className="mt-3 text-xs text-muted-foreground">Pode afetar: {service.impact ?? "serviços relacionados"}</p>
            <div className="mt-4 flex items-center justify-between gap-2 border-t border-border/50 pt-3">
              <span className="text-xs text-muted-foreground">{hour(service.last_check_at)}</span>
              <a href={service.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-bold text-sky-300 hover:text-sky-200">Status oficial <ExternalLink className="h-3.5 w-3.5"/></a>
            </div>
          </article>)}
        </div>
      </section>

      <section className="rounded-2xl border border-border/60 bg-card/70 p-4 sm:p-5">
        <h2 className="flex items-center gap-2 text-base font-bold"><Clock3 className="h-4 w-4 text-sky-400" /> Histórico registrado</h2>
        <p className="mt-1 text-xs text-muted-foreground">Ocorrências previamente armazenadas. Podem ser anteriores à coleta atual, pois consultar esta tela não cria alertas novos.</p>
        {data.history.length===0
          ? <p className="mt-4 text-sm text-muted-foreground">Nenhum incidente registrado.</p>
          : <div className="mt-3 space-y-2">{data.history.slice(0,12).map(h=><div key={h.id} className="flex min-w-0 flex-col gap-1 border-b border-border/40 py-2 last:border-0 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="font-semibold">{h.service_name}</p><p className="line-clamp-2 text-xs text-muted-foreground">{h.description}</p></div><span className="shrink-0 text-xs text-muted-foreground">{hour(h.started_at)}</span></div>)}</div>
        }
      </section>
    </main>
  );
}
function Metric({icon,label,value,description}:{icon:ReactNode;label:string;value:number;description:string}){
  return <div className="sm-radar-metric rounded-2xl border border-sky-500/15 bg-card/80 p-3.5">
    <div className="flex items-center gap-2 text-sky-300">{icon}<span className="text-xs font-semibold text-muted-foreground">{label}</span></div>
    <div className="mt-2 text-2xl font-extrabold tabular-nums">{value}</div>
    <p className="mt-1 text-[11px] text-muted-foreground">{description}</p>
  </div>;
}
