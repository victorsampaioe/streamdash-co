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
  dohChecks?:Array<{
    serverId:string;host:string;checkedAt:string;verdict:string;
    providers:Array<{source:string;rcode:number|null;answers:number;latencyMs:number;error:string|null}>;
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
type RadarSource=RadarAdminDiagnostics["sources"][number];
const reasonByRights:Record<string,{title:string;note:string}> = {
  public_resolver_doh_user_initiated_no_bulk:{
    title:"Integração sob demanda",
    note:"Consultas de DNS over HTTPS a resolvedores públicos, acionadas somente pelo proprietário de um domínio. Sem chave ou consultas em massa; não confirmam bloqueios em operadoras brasileiras."
  },
  first_party_operational_data_no_cloudflare_radar_dataset:{
    title:"Sonda interna ativa",
    note:"Verificações DNS feitas pelos próprios Workers do Stream Monitor. Não utiliza dados da API Cloudflare Radar nem comprova bloqueio externo."
  },
  public_documents_no_dns_block_feed_verified:{
    title:"Integração pendente",
    note:"Existem comunicados e dados públicos, mas nenhuma consulta automatizada de bloqueios DNS foi validada para esta fonte."
  },
  commercial_permission_required_cc_by_nc_sa:{
    title:"Autorização comercial pendente",
    note:"Os dados públicos possuem licença não comercial. É necessário obter permissão antes de utilizá-los em um SaaS pago."
  },
  commercial_terms_conflict_needs_confirmation:{
    title:"Esclarecimento dos termos pendente",
    note:"Há informações divergentes sobre uso comercial. Não ativar automaticamente sem confirmação por escrito e sem revisar limites de consultas."
  },
  commercial_permission_required_ripe:{
    title:"Autorização comercial pendente",
    note:"Os termos do serviço exigem permissão prévia para uso comercial de seus dados."
  },
  public_documents_attribution_feed_not_configured:{
    title:"Consulta documental pendente",
    note:"Os dados públicos exigem crédito à origem. Ainda falta implementar uma consulta confiável de documentos pertinentes a cada DNS."
  },
  research_api_credential_and_licence_required:{
    title:"Credenciais e autorização pendentes",
    note:"A consulta programática depende de condições próprias de acesso e credenciais concedidas pela fonte."
  },
  no_verified_supported_dns_block_feed:{
    title:"Integração não verificada",
    note:"Não foi confirmada uma API pública adequada para consultar bloqueios por domínio. Não há uma fonte de dados ativa."
  },
  data_access_and_commercial_terms_pending:{
    title:"Revisão de acesso pendente",
    note:"Precisamos confirmar acesso ao conjunto de dados, direitos de utilização comercial e formato de consulta."
  }
};
function sourceState(src:RadarSource) {
  const externalDoh=src.feedFormat==="public_dns_over_https_on_demand";
  if(externalDoh){
    const hasRun=!!src.lastFetchedAt&&Number.isFinite(Date.parse(src.lastFetchedAt));
    return hasRun
      ? {label:"Disponível · consulta confirmada",reason:"Resolutor público respondeu a uma consulta acionada por um usuário autorizado. O resultado serve apenas para comparar DNS; não confirma restrição de acesso.",healthy:true}
      : {label:"Configurado · sem consulta confirmada",reason:"A integração está preparada. Aguardando primeira consulta real, autorizada pelo dono do servidor.",healthy:false};
  }
  const internal=src.feedFormat==="internal_cloudflare_worker_dns_samples";
  const age=src.lastFetchedAt?Date.now()-Date.parse(src.lastFetchedAt):Number.POSITIVE_INFINITY;
  const fresh=Number.isFinite(age)&&age>=-60000&&age<=20*60000;
  if(src.approved&&src.enabled) {
    if(internal&&!fresh)return {label:"Ativa · aguardando nova coleta",reason:"A fonte está configurada, mas ainda não há uma medição recente validada. Não significa DNS online.",healthy:false};
    return {label:internal?"Ativa · sonda própria":"Aprovada e ativa",reason:reasonByRights[src.usageRights||""]?.note||"Fonte configurada e habilitada.",healthy:true};
  }
  const info=reasonByRights[src.usageRights||""];
  if(src.id==="restricted-intel-primary")return {
    label:"Acesso restrito",
    reason:"Fonte privada sem autorização de consulta. Não será ativada automaticamente.",
    healthy:false
  };
  return {label:info?.title||"Não configurada",reason:info?.note||"A fonte foi apenas cadastrada. A integração e os direitos de uso precisam ser verificados.",healthy:false};
}

/** Never import this admin-only component into the reseller route/bundle. */
export function RadarSourceDiagnostics({data}:{data:RadarAdminDiagnostics|undefined}){
  if(!data)return <section className="rounded-2xl border border-amber-500/20 bg-card/80 p-5">
    <h2 className="font-bold">Fontes e diagnósticos internos</h2>
    <p className="mt-2 text-sm text-muted-foreground">A API administrativa ainda não disponibilizou o relatório completo de fontes. Os dados técnicos permanecem protegidos no banco.</p>
  </section>;
  const enabled=data.sources.filter(x=>sourceState(x).healthy).length;
  const held=data.deliveryQueue.find(x=>x.status==="held")?.count??0;
  return <section className="space-y-4" aria-label="Inteligência DNS — Fontes e Diagnósticos">
    <header className="rounded-2xl border border-sky-500/25 bg-gradient-to-r from-[#10274b] to-card p-5">
      <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-sky-300"><LockKeyhole className="h-4 w-4"/>Somente administradores autorizados</span>
      <h2 className="mt-3 text-xl font-extrabold sm:text-2xl">Inteligência DNS — Fontes e Diagnósticos</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Rastreamento interno de proveniência, consultas, evidências e execução. Essas informações não devem ser repassadas aos revendedores.</p>
    </header>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div className="rounded-xl border border-border/60 bg-card p-4"><p className="text-xs text-muted-foreground">Fontes cadastradas</p><p className="mt-2 text-2xl font-bold tabular-nums">{data.sources.length}</p></div>
      <div className="rounded-xl border border-border/60 bg-card p-4"><p className="text-xs text-muted-foreground">Com coleta válida</p><p className="mt-2 text-2xl font-bold tabular-nums">{enabled}</p></div>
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
        {data.sources.map(src=>{
          const state=sourceState(src);
          return <article key={src.id} className="rounded-xl border border-border/55 bg-background/40 p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong className="break-words">{src.label||src.id}</strong>
              <span className={`rounded-full border px-2 py-1 text-xs ${state.healthy?"border-emerald-500/30 text-emerald-300":"border-amber-500/30 text-amber-300"}`}>{state.label}</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{state.reason}</p>
            <p className="mt-2 text-xs text-muted-foreground">
              Última coleta: {when(src.lastFetchedAt)}
              {src.id!=="candidate-cloudflare"&&<> · ID: {src.id}</>}
            </p>
            <details className="mt-2 text-xs text-muted-foreground">
              <summary className="cursor-pointer font-semibold text-sky-300">Detalhes técnicos e origem</summary>
              <p className="mt-2 break-words">ID: {src.id} · Formato: {src.feedFormat||"Não informado"}</p>
              <p className="mt-1 break-words">Direitos: {src.usageRights||"Pendente de revisão"}</p>
              <div className="mt-2 flex flex-wrap gap-4">
                {safeLink(src.homepage)&&<a href={safeLink(src.homepage)!} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sky-300">Documentação <ExternalLink className="h-3 w-3"/></a>}
                {safeLink(src.feedUrl)&&<a href={safeLink(src.feedUrl)!} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sky-300">Endpoint documentado <ExternalLink className="h-3 w-3"/></a>}
              </div>
            </details>
          </article>;
        })}
      </div>
    </details>
    <details className="rounded-2xl border border-border/60 bg-card/75 p-4 sm:p-5">
      <summary className="cursor-pointer font-bold"><Activity className="mr-2 inline h-4 w-4 text-sky-400"/>Comparações DNS complementares ({data.dohChecks?.length||0})</summary>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">Auditoria privada das consultas DNS iniciadas pelos proprietários. A comparação não confirma bloqueios oficiais ou regionais.</p>
      <div className="mt-3 max-h-96 space-y-2 overflow-auto">
        {(!data.dohChecks||data.dohChecks.length===0)&&<p className="text-sm text-muted-foreground">Nenhuma comparação manual foi realizada ainda.</p>}
        {data.dohChecks?.map((c,i)=><div key={c.serverId+":"+i} className="rounded-lg border border-border/50 p-3 text-xs">
          <p className="font-semibold break-all">{c.host} · {c.verdict}</p>
          <p className="mt-1 text-muted-foreground">{when(c.checkedAt)}</p>
          <div className="mt-2 flex flex-col gap-1 text-muted-foreground">
            {c.providers.map((p,j)=><p key={p.source+":"+j}>Fonte: {p.source} · DNS: {p.rcode??"sem resposta"} · Endereços A: {p.answers} · {p.latencyMs} ms {p.error?"· Erro: "+p.error:""}</p>)}
          </div>
        </div>)}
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
