import { createFileRoute, redirect, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { getTmdbFeed } from "@/lib/tmdb.functions";
import { getRadarJobStatus, startRadarSyncJob } from "@/lib/radar-jobs.functions";
import { recalculateRadarAvailability } from "@/lib/radar-admin.functions";
import { Loader2, RefreshCw } from "lucide-react";

import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Brain, Search, Star, Server, Film, Tv, Sparkles, TrendingUp, Clapperboard, CircleHelp, CheckCircle2, Clock3 } from "lucide-react";
import { toast } from "sonner";
import { useSubscription } from "@/hooks/use-subscription";


export const Route = createFileRoute("/_authenticated/app/inteligencia/")({
  // Content catalog is switched off (see CONTENT_CATALOG_ENABLED); send visitors to the dashboard.
  beforeLoad: () => {
    throw redirect({ to: "/app" });
  },
  component: ContentIntelligence,
  head: () => ({
    meta: [
      { title: "Inteligência de Conteúdo | Stream Monitor" },
      { name: "description", content: "Lançamentos do TMDB cruzados com o catálogo dos seus servidores IPTV." },
    ],
  }),
});

const FEEDS = [
  { k: "movie_recent", l: "🎬 Detectados recentemente" },
  { k: "movie_upcoming", l: "🔜 Próximos lançamentos" },
  { k: "movie_popular", l: "🔥 Filmes populares" },
  { k: "tv_recent", l: "📺 Séries recentes" },
  { k: "tv_popular", l: "⭐ Séries populares" },
] as const;

const IMG = "https://image.tmdb.org/t/p/w342";

function year(d: string | null) {
  return d ? d.slice(0, 4) : "—";
}

function ContentIntelligence() {
  const [feed, setFeed] = useState<(typeof FEEDS)[number]["k"]>("movie_recent");
  const [term, setTerm] = useState("");
  const [query, setQuery] = useState("");
  const run = useServerFn(getTmdbFeed);

  const qc = useQueryClient();
  const jobStatus = useServerFn(getRadarJobStatus);
  const startJob = useServerFn(startRadarSyncJob);
  const recalcAction = useServerFn(recalculateRadarAvailability);

  const { data: subInfo } = useSubscription();
  const isAdmin = subInfo?.profile?.email === 'victorsampaio133@gmail.com' || subInfo?.profile?.role === 'admin';

  const statusQuery = useQuery({
    queryKey: ["radar-job-status"],
    queryFn: () => jobStatus(),
    enabled: !!isAdmin,
    retry: false,
    staleTime: 15_000,
    refetchInterval: query => {
      const job = (query.state.data as any)?.job;
      return job && ["queued", "running"].includes(job.status) ? 10_000 : false;
    },
  });

  const job = (statusQuery.data as any)?.job as
    | {
        status: string;
        processed: number;
        total_servers: number;
        success_count: number;
        failed_count: number;
        movies_found: number;
        series_found: number;
      }
    | null
    | undefined;
  const running = job && (job.status === "queued" || job.status === "running");

  const startMutation = useMutation({
    mutationFn: () => startJob(),
    onSuccess: () => {
      toast.success("Sincronização iniciada em segundo plano. Pode fechar o navegador.");
      qc.invalidateQueries({ queryKey: ["radar-job-status"] });
    },
    onError: (e: Error) => toast.error("Erro ao iniciar sincronização: " + e.message),
  });

  const recalcMutation = useMutation({
    mutationFn: () => recalcAction(),
    onSuccess: (res: any) => {
      toast.success(`Recálculo concluído! ${res.total} registros atualizados.`);
      qc.invalidateQueries({ queryKey: ["tmdb-feed"] });
    },
    onError: (e: Error) => toast.error("Erro no recálculo: " + e.message),
  });


  const { data, isLoading, error } = useQuery({
    queryKey: ["tmdb-feed", feed, query],
    queryFn: () =>
      run({ data: { feed, query: query === "ranking_mode" ? undefined : query || undefined, ranking: query === "ranking_mode" } }),
    staleTime: 10 * 60_000,
  });

  return (
    <div className="space-y-5">
      <section data-section="Radar IPTV" className="relative overflow-hidden rounded-3xl border border-sky-500/25 bg-gradient-to-br from-[#102e57] via-[#081b36] to-card p-4 shadow-[0_20px_65px_-45px_rgba(14,165,233,.6)] sm:p-7">
        <div className="pointer-events-none absolute -right-12 -top-12 h-52 w-52 rounded-full bg-sky-500/10 blur-3xl" />
        <div className="relative space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full border border-sky-400/25 bg-sky-400/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-widest text-sky-200">
            <Brain className="h-4 w-4" /> Inteligência e catálogo
          </span>
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">Radar de <span className="text-sky-400">Conteúdo</span></h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">Descubra filmes e séries no catálogo monitorado. A disponibilidade no seu servidor é confirmada ao abrir os detalhes do título.</p>
          </div>
          <form
            className="flex flex-col gap-2 sm:max-w-xl sm:flex-row"
            onSubmit={e => { e.preventDefault(); setQuery(term.trim()); }}
          >
            <label className="relative min-w-0 flex-1">
              <span className="sr-only">Buscar filmes e séries</span>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-sky-300" />
              <Input className="h-12 rounded-xl border-sky-400/30 bg-slate-950/65 pl-10 text-base text-white placeholder:text-slate-400"
                type="search" placeholder="Qual filme ou série você procura?" value={term}
                onChange={e => setTerm(e.target.value)} maxLength={120} />
            </label>
            <div className="flex gap-2">
              <Button type="submit" className="h-12 flex-1 rounded-xl bg-blue-600 px-5 text-white hover:bg-blue-500 sm:flex-none"><Search className="mr-2 h-4 w-4" />Buscar</Button>
              {query && <Button type="button" variant="outline" className="h-12 rounded-xl border-sky-400/30 px-4" onClick={() => {setTerm("");setQuery("");}}>Limpar</Button>}
            </div>
          </form>
          <div className="flex flex-wrap gap-2 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/20 bg-white/5 px-3 py-1.5"><Server className="h-3.5 w-3.5 text-sky-300" />
              {typeof data?.totalServers === "number" ? `${data.totalServers} servidores com catálogo sincronizado` : "Consultando catálogos..."}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/20 bg-white/5 px-3 py-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> Dados do TMDB e do catálogo monitorado</span>
          </div>
        </div>
      </section>

      {isAdmin && (
        <div className="flex flex-wrap items-center gap-4 bg-muted/30 p-3 rounded-lg border border-primary/10">
          <div className="text-sm font-semibold flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            Radar de Conteúdo (Admin)
          </div>
          <div className="h-4 w-px bg-border hidden sm:block" />
          <Button
            size="sm"
            variant="outline"
            className="bg-primary/5 border-primary/20 hover:bg-primary/10"
            onClick={() => startMutation.mutate()}
            disabled={startMutation.isPending || !!running}
          >
            {startMutation.isPending || running ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <Sparkles className="h-4 w-4 mr-2" />
            )}
            {running ? "Sincronizando em segundo plano..." : "🔄 Sincronizar conteúdos agora"}
          </Button>

          <Button
            size="sm"
            variant="ghost"
            className="text-muted-foreground hover:text-primary"
            onClick={() => recalcMutation.mutate()}
            disabled={recalcMutation.isPending}
          >
            {recalcMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <RefreshCw className="h-4 w-4 mr-2" />
            )}
            Recalcular disponibilidade
          </Button>

          {job && (
            <div className="text-xs text-muted-foreground">
              Servidores {job.processed ?? 0}/{job.total_servers ?? 0} · 🎬 {(job.movies_found ?? 0).toLocaleString("pt-BR")} ·
              📺 {(job.series_found ?? 0).toLocaleString("pt-BR")} · ✅ {job.success_count ?? 0} · ❌ {job.failed_count ?? 0}
            </div>
          )}
        </div>
      )}



      <section className="space-y-3" aria-label="Categorias do Radar">
        <div className="flex items-center gap-2"><Clapperboard className="h-5 w-5 text-sky-400" /><h2 className="text-lg font-bold">Explorar conteúdos</h2></div>
        <div className="flex gap-2 overflow-x-auto pb-2 [scrollbar-width:thin]">
          {FEEDS.map(f => (
            <Button
              key={f.k}
              size="sm"
              className={`h-10 shrink-0 rounded-xl px-3 text-xs sm:text-sm ${feed === f.k && !query && !data?.ranking ? "bg-blue-600 text-white hover:bg-blue-500" : "border-sky-500/20 bg-card/70 hover:bg-sky-500/10"}`}
              variant={feed === f.k && !query && !data?.ranking ? "default" : "outline"}
              onClick={() => { setFeed(f.k); setQuery(""); setTerm(""); }}
            >{f.l}</Button>
          ))}
          {isAdmin && <Button size="sm" variant={data?.ranking ? "default" : "outline"}
            className="h-10 shrink-0 rounded-xl" onClick={() => setQuery("ranking_mode")}>
            <TrendingUp className="mr-1 h-4 w-4" /> Ranking
          </Button>}
        </div>
        {query && query !== "ranking_mode" && <p className="text-xs text-muted-foreground">Buscando por <strong className="text-foreground">{query}</strong>. Toque em um título para verificar os servidores.</p>}
        <p className="flex items-start gap-2 rounded-xl border border-sky-500/15 bg-sky-500/5 p-3 text-xs leading-relaxed text-muted-foreground">
          <CircleHelp className="mt-0.5 h-4 w-4 shrink-0 text-sky-400"/>
          O número exibido nos cards é uma referência do catálogo global, não uma confirmação no servidor da sua revenda. Para saber onde o título foi encontrado, abra os detalhes.
        </p>
      </section>

      {error ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          Não foi possível carregar o TMDB. {(error as Error).message}
        </Card>
      ) : isLoading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6" aria-label="Carregando títulos" role="status">
          {Array.from({ length: 10 }).map((_, i) => (<div key={i} className="aspect-[2/3] animate-pulse rounded-2xl bg-card" />))}
        </div>
      ) : data?.ranking ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {data.ranking.map((s: any, i: number) => (
            <Card key={i} className="p-5 flex items-center justify-between border-primary/20 bg-primary/5">
              <div className="flex items-center gap-3">
                <div className="text-2xl font-bold text-primary/40 italic">#{i + 1}</div>
                <div>
                  <div className="font-semibold text-lg">{s.name}</div>
                  <div className="text-xs text-muted-foreground">Total: {s.total} conteúdos</div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-emerald-500 font-bold text-xl">+{s.updates}</div>
                <div className="text-[10px] text-muted-foreground uppercase tracking-wider">Últimos 7 dias</div>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5 xl:grid-cols-6">
          {data?.items?.map(it => {
            const found = Math.max(0, Number(it.found_count) || 0);
            const rating = Number(it.vote_average);
            return <Link
              key={`${it.media_type}-${it.tmdb_id}`}
              to="/app/inteligencia/$media/$id"
              params={{ media: it.media_type as "movie" | "tv", id: String(it.tmdb_id) }}
              className="group min-w-0 rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
              aria-label={`Ver detalhes de ${it.title}`}
            >
              <Card className="flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border-sky-500/15 bg-card/85 shadow-sm transition-colors hover:border-sky-400/50 hover:bg-sky-500/5">
                <div className="relative aspect-[2/3] overflow-hidden bg-muted">
                  {it.poster_path
                    ? <img src={`${IMG}${it.poster_path}`} alt={`Capa de ${it.title}`} loading="lazy" decoding="async" fetchPriority="low" className="h-full w-full object-cover" />
                    : <div className="grid h-full place-items-center text-muted-foreground">{it.media_type === "movie" ? <Film className="h-9 w-9" /> : <Tv className="h-9 w-9"/>}</div>}
                  <span className="absolute left-2 top-2 rounded-full border border-white/10 bg-slate-950/85 px-2 py-1 text-[10px] font-bold text-slate-100 backdrop-blur-sm">{it.media_type==="movie"?"Filme":"Série"}</span>
                  {Number.isFinite(rating) && rating > 0 && <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-lg bg-slate-950/85 px-2 py-1 text-[11px] font-semibold text-white"><Star className="h-3 w-3 fill-amber-400 text-amber-400" />{rating.toFixed(1)}</span>}
                </div>
                <div className="flex flex-1 flex-col gap-2 p-3">
                  <h3 className="line-clamp-2 min-h-10 text-[13px] font-bold leading-snug sm:text-sm">{it.title}</h3>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                    <span>{year(it.release_date)}</span>
                    <span>{it.media_type === "movie" ? "Filme" : "Série"}</span>
                  </div>
                  <div className={`mt-auto rounded-xl border px-2 py-2 text-[11px] leading-snug ${found > 0 ? "border-emerald-500/20 bg-emerald-500/5 text-emerald-300" : "border-border/40 bg-background/45 text-muted-foreground"}`}>
                    <div className="flex items-start gap-1.5">
                      {found > 0 ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0"/> : <Clock3 className="mt-0.5 h-3.5 w-3.5 shrink-0"/>}
                      <span>{found > 0 ? `Detectado em ${found} catálogo${found === 1 ? "" : "s"}` : "Ainda não localizado"}</span>
                    </div>
                  </div>
                  <p className="text-[11px] font-semibold text-sky-400">Ver servidores e detalhes</p>
                </div>
              </Card>
            </Link>;
          })}
          {(!data?.items || data.items.length===0) && !data?.ranking &&
            <Card className="col-span-full rounded-2xl border-dashed p-8 text-center">
              <Search className="mx-auto h-7 w-7 text-muted-foreground"/>
              <p className="mt-3 font-semibold">Nenhum título encontrado</p>
              <p className="mt-1 text-sm text-muted-foreground">Tente outra categoria ou digite um nome diferente.</p>
            </Card>}
        </div>
      )}
    </div>
  );
}
