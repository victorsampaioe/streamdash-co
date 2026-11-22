import { Activity, BookOpen, Clock3, ExternalLink, LockKeyhole, ShieldCheck, ShieldAlert } from "lucide-react";

export type RadarAdminDiagnostics = {
  sources: Array<{
    id:string;label:string;homepage:string|null;feedUrl:string|null;
    feedFormat:string|null;usageRights:string|null;
    approved:boolean;enabled:boolean;lastFetchedAt:string|null;
  }>;
  evidence:Array<{
    id:string;sourceId:string;recordKey:string;host:string;
    evidenceKind:string;network:string|null;verdict:string;verification:string;
    observedAt:string;effectiveAt:string|null;expiresAt:string|null;
    documentUrl:string|null;sha256:string|null;
  }>;
  recentRuns:Array<{
    id:string;type:string;startedAt:string;finishedAt:string|null;
    examined:number;changed:number;errorCode:string|null;
  }>;
  deliveryQueue:Array<{status:string;count:number}>;
  ownershipSnapshotVerifiedUntil:number;
  costs:{tracking:string;currency:string|null;amount:number|null};
  apiLimits:{tracking:string;remaining:number|null};
};

function when(value:string|null|undefined){
  if(!value || !Number.isFinite(Date.parse(value)))return "Sem registro";
  return new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short",timeZone:"America/Fortaleza"}).format(new Date(value));
}
function safeLink(value:string|null|undefined){
  if(!value)return null;
  try{const u=new URL(value);return u.protocol==="https:" && !u.username && !u.password ? u.href : null;}catch{return null;}
}
/** Never import this admin-only component into the reseller route/bundle. */
export function RadarSourceDiagnostics({data}:{data:RadarAdminDiagnostics|undefined}){
  if(!data)return <section className="rounded-2xl border border-amber-500/20 bg-card/80 p-5">
    <h2 className="font-bold">Fontes e diagnósticos internos</h2>
    <p className="mt-2 text-sm text-muted-foreground">A API administrativa ainda não disponibilizou o relatório completo de fontes. Os dados técnicos permanecem protegidos no banco.</p>
  </section>;
  const enabled=data.sources.filter(x=>x.approved&&x.enabled).length;
  const held=data.deliveryQueue.find(x=>x.status==="held")?.count??0;
  return <section className="space-y-4" aria-label="Inteligência DNS — Fontes e Diagnósticos">
    <header className="rounded-2xl border border-sky-500/25 bg-gradient-to-r from-[#10274b] to-card p-5">
      <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-sky-300"><LockKeyhole className="h-4 w-4"/>Somente administradores autorizados</span>
      <h2 className="mt-3 text-xl font-extrabold sm:text-2xl">Inteligência DNS — Fontes e Diagnósticos</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Rastreamento interno de proveniência, consultas, evidências e execução. Essas informações não devem ser repassadas aos revendedores.</p>
    </header>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div className="rounded-xl border border-border/60 bg-card p-4"><p className="text-xs text-muted-foreground">Fontes cadastradas</p><p className="mt-2 text-2xl font-bold tabular-nums">{data.sources.length}</p></div>
      <div className="rounded-xl border border-border/60 bg-card p-4"><p className="text-xs text-muted-foreground">Ativas e aprovadas</p><p className="mt-2 text-2xl font-bold tabular-nums">{enabled}</p></div>
      <div className="rounded-xl border border-border/60 bg-card p-4"><p className="text-xs text-muted-foreground">Evidências recentes</p><p className="mt-2 text-2xl font-bold tabular-nums">{data.evidence.length}</p></div>
      <div className="rounded-xl border border-border/60 bg-card p-4"><p className="text-xs text-muted-foreground">Alertas retidos</p><p className="mt-2 text-2xl font-bold tabular-nums">{held}</p></div>
    </div>
    <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4 text-sm">
      <p className="flex items-center gap-2 font-semibold text-amber-300"><ShieldAlert className="h-4 w-4"/>Verificação antes de liberar</p>
      <p className="mt-1 text-muted-foreground">A propriedade dos servidores precisa ser validada com registros atuais. Uma classificação inconclusiva não confirma bloqueio. Nenhum alerta é liberado nesta tela.</p>
      <p className="mt-2 text-xs text-muted-foreground">Custos: {data.costs.tracking==="not_configured"?"não monitorados pela integração":String(data.costs.amount)} · Limites de API: {data.apiLimits.tracking==="not_configured"?"não monitorados pela integração":String(data.apiLimits.remaining)}</p>
    </div>
    <details className="group rounded-2xl border border-border/60 bg-card/75 p-4 sm:p-5" open>
      <summary className="cursor-pointer font-bold"><ShieldCheck className="mr-2 inline h-4 w-4 text-sky-400"/>Cadastro das fontes ({data.sources.length})</summary>
      <div className="mt-3 space-y-3">
        {data.sources.length===0&&<p className="text-sm text-muted-foreground">Nenhuma fonte cadastrada nesta instalação.</p>}
        {data.sources.map(src=><article key={src.id} className="rounded-xl border border-border/55 bg-background/40 p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2"><strong className="break-words">{src.label||src.id}</strong>
            <span className={`rounded-full border px-2 py-1 text-xs ${src.approved&&src.enabled?"border-emerald-500/30 text-emerald-300":"border-amber-500/30 text-amber-300"}`}>{src.approved&&src.enabled?"Aprovada e ativa":"Não habilitada"}</span></div>
          <p className="mt-2 text-xs text-muted-foreground">ID: {src.id} · Última consulta: {when(src.lastFetchedAt)}</p>
          <p className="mt-1 break-words text-xs text-muted-foreground">Formato: {src.feedFormat||"Não informado"} · Direitos de uso: {src.usageRights||"Pendente de registro"}</p>
          <div className="mt-2 flex flex-wrap gap-4 text-xs">
            {safeLink(src.homepage)&&<a href={safeLink(src.homepage)!} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sky-300">Origem <ExternalLink className="h-3 w-3"/></a>}
            {safeLink(src.feedUrl)&&<a href={safeLink(src.feedUrl)!} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sky-300">Endpoint documentado <ExternalLink className="h-3 w-3"/></a>}
          </div>
        </article>)}
      </div>
    </details>
    <details className="rounded-2xl border border-border/60 bg-card/75 p-4 sm:p-5">
      <summary className="cursor-pointer font-bold"><BookOpen className="mr-2 inline h-4 w-4 text-sky-400"/>Evidências e documentos ({data.evidence.length})</summary>
      <div className="mt-3 max-h-[480px] space-y-2 overflow-auto">
        {!data.evidence.length&&<p className="text-sm text-muted-foreground">Não há registros de fontes verificadas para exibir.</p>}
        {data.evidence.map(ev=><article key={ev.id} className="rounded-lg border border-border/50 p-3 text-xs leading-5">
          <p className="break-all font-semibold">{ev.host} · {ev.evidenceKind}</p>
          <p className="text-muted-foreground">Fonte: {ev.sourceId} · Veredito: {ev.verdict} · Validação: {ev.verification}</p>
          <p className="text-muted-foreground">Rede: {ev.network||"Não informada"} · Observado: {when(ev.observedAt)} · Vigência: {when(ev.effectiveAt)}</p>
          {safeLink(ev.documentUrl)&&<a href={safeLink(ev.documentUrl)!} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sky-300">Consultar documento original <ExternalLink className="h-3 w-3"/></a>}
        </article>)}
      </div>
    </details>
    <details className="rounded-2xl border border-border/60 bg-card/75 p-4 sm:p-5">
      <summary className="cursor-pointer font-bold"><Activity className="mr-2 inline h-4 w-4 text-sky-400"/>Execuções, erros e auditoria ({data.recentRuns.length})</summary>
      <div className="mt-3 max-h-[420px] space-y-2 overflow-auto">
        {!data.recentRuns.length&&<p className="text-sm text-muted-foreground">Nenhuma execução registrada.</p>}
        {data.recentRuns.map(run=><div key={run.id} className="rounded-lg border border-border/50 p-3 text-xs">
          <p className="flex items-center gap-2 font-semibold"><Clock3 className="h-3 w-3 text-sky-400"/>{run.type} · {when(run.startedAt)}</p>
          <p className="mt-1 text-muted-foreground">Analisadas: {run.examined} · Mudanças: {run.changed} · Conclusão: {when(run.finishedAt)}</p>
          {run.errorCode&&<p className="mt-1 break-words text-amber-400">Aviso técnico: {run.errorCode}</p>}
        </div>)}
      </div>
    </details>
  </section>;
}
