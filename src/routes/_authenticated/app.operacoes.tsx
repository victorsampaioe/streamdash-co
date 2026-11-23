import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Activity, Globe2, ShieldCheck, FileText, RefreshCw, Copy, RadioTower,
  Clock3, Link2, AlertTriangle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  getOperationalIntelligence,getOfficialSupplierStatuses,inspectOwnDomain,auditOwnHelpLinks
} from "@/lib/operational-intelligence.functions";
import { draftCommunications, workflowStatus } from "@/lib/operational-intelligence-core";

export const Route=createFileRoute("/_authenticated/app/operacoes")({
  component:OperationalIntelligence,
  head:()=>({meta:[{title:"Inteligência Operacional | Stream Monitor"},
    {name:"robots",content:"noindex,nofollow"}]}),
});
function dateLabel(s:string|null|undefined) {
  if(!s)return "Não informado";
  const d=new Date(s);
  return Number.isFinite(d.getTime())?d.toLocaleString("pt-BR"):"Não informado";
}
function OperationalIntelligence(){
  const overviewFn=useServerFn(getOperationalIntelligence);
  const suppliersFn=useServerFn(getOfficialSupplierStatuses);
  const domainFn=useServerFn(inspectOwnDomain);
  const auditFn=useServerFn(auditOwnHelpLinks);
  const overview=useQuery({queryKey:["ops-intelligence-overview"],queryFn:()=>overviewFn(),staleTime:60_000});
  const [serverId,setServerId]=useState("");
  const [selectedIncident,setSelectedIncident]=useState("");
  const [channel,setChannel]=useState<"whatsapp"|"telegram"|"publicPage">("whatsapp");
  const [showSuppliers,setShowSuppliers]=useState(false);
  const suppliers=useQuery({queryKey:["ops-supplier-status"],queryFn:()=>suppliersFn(),
    enabled:showSuppliers,staleTime:5*60_000,refetchOnWindowFocus:false});
  const domain=useMutation({mutationFn:(id:string)=>domainFn({data:{serverId:id}})});
  const audit=useMutation({mutationFn:()=>auditFn()});
  const incident=overview.data?.incidents.find(x=>x.id===selectedIncident);
  const serverName=overview.data?.servers.find(x=>x.id===incident?.server_id)?.name || "servidor monitorado";
  const draft=incident?draftCommunications(incident,serverName):null;
  const workflow=incident?workflowStatus(incident):null;
  async function copyDraft(text:string){
    try {await navigator.clipboard.writeText(text);}catch{}
  }
  return <div className="space-y-6">
    <div className="rounded-3xl border border-blue-500/30 bg-gradient-to-br from-blue-500/15 via-slate-950 to-slate-900 p-6 sm:p-8">
      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-blue-300">
        <RadioTower size={16}/> Novo · Inteligência Operacional
      </p>
      <h1 className="mt-2 text-3xl font-black sm:text-4xl">Sua operação, com mais contexto.</h1>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-300">
        Radar de rede, domínios, comunicados, status oficial de fornecedores e verificação
        de links. Os resultados distinguem medição, indício e informação oficialmente declarada.
      </p>
    </div>

    {overview.isLoading&&<Card className="p-5">Consultando os dados da sua conta...</Card>}
    {overview.isError&&<Card className="p-5 text-red-400">
      Não foi possível carregar a central. Nenhuma operação foi executada.
      <Button variant="outline" className="ml-3" onClick={()=>overview.refetch()}>Tentar novamente</Button>
    </Card>}

    {overview.data&&<>
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="p-5">
          <p className="flex items-center gap-2 text-sm text-blue-300"><Globe2 size={17}/> Radar de Rede</p>
          <h2 className="mt-3 text-lg font-bold">{overview.data.network.label}</h2>
          <p className="mt-2 text-3xl font-black">{overview.data.network.affectedServers}
            <span className="ml-1 text-sm font-normal text-muted-foreground">/ {overview.data.network.measuredServers} com medições recentes</span>
          </p>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">{overview.data.network.explanation}</p>
          <p className="mt-2 text-xs text-amber-300">BGP/RIPEstat e IODA: aguardando avaliação de licença.</p>
        </Card>
        <Card className="p-5">
          <p className="flex items-center gap-2 text-sm text-blue-300"><ShieldCheck size={17}/> Certificados</p>
          <h2 className="mt-3 text-lg font-bold">Domínios com atenção</h2>
          <p className="mt-2 text-3xl font-black">
            {overview.data.servers.filter(s=>typeof s.ssl_days_remaining==="number"&&s.ssl_days_remaining<=30).length}
          </p>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            Com base na última contagem de dias para expiração do certificado já registrada pelo Stream Monitor.
          </p>
        </Card>
        <Card className="p-5">
          <p className="flex items-center gap-2 text-sm text-blue-300"><Activity size={17}/> Incidentes</p>
          <h2 className="mt-3 text-lg font-bold">Histórico da sua conta</h2>
          <p className="mt-2 text-3xl font-black">{overview.data.incidents.length}</p>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            {overview.data.incidents.filter(i=>!i.ended_at).length} em aberto entre os registros carregados.
          </p>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="space-y-4 p-5">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold"><Globe2 size={19}/> Radar de Domínios</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              DNS público, DNSSEC, registro RDAP e dias restantes do certificado registrado pelo sistema.
            </p>
          </div>
          <select className="h-11 w-full rounded-xl border bg-background px-3 text-sm"
            value={serverId} onChange={e=>setServerId(e.target.value)}>
            <option value="">Selecione seu servidor</option>
            {overview.data.servers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <Button disabled={!serverId||domain.isPending} onClick={()=>domain.mutate(serverId)}>
            {domain.isPending?"Consultando...":"Verificar domínio"}
          </Button>
          {domain.isError&&<p className="text-sm text-red-400">Consulta indisponível: {String(domain.error)}</p>}
          {domain.data&&<div className="space-y-2 rounded-xl border p-4 text-sm">
            <p className="font-semibold">{domain.data.host}</p>
            <p>Registro: {domain.data.registeredDomain}</p>
            <p>{domain.data.expirationText}</p>
            <p>Certificado TLS: {domain.data.sslDaysRemaining===null?"sem medida atual":
              domain.data.sslDaysRemaining+" dia(s) na última medição"}</p>
            <p>Respostas DNS A: {domain.data.dns.a.answers.length}</p>
            <p>Servidores NS: {domain.data.dns.ns.answers.length}</p>
            <p className="text-xs text-amber-300">{domain.data.dnssecNotice}</p>
            <p className="text-xs text-muted-foreground">{domain.data.sslSource}</p>
          </div>}
        </Card>

        <Card className="space-y-4 p-5">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold"><FileText size={19}/> Comunicados Inteligentes</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Rascunhos baseados em incidentes realmente registrados. Nada é enviado automaticamente.
            </p>
          </div>
          <select className="h-11 w-full rounded-xl border bg-background px-3 text-sm"
            value={selectedIncident} onChange={e=>setSelectedIncident(e.target.value)}>
            <option value="">Selecione um incidente registrado</option>
            {overview.data.incidents.map(i=><option key={i.id} value={i.id}>
              {(overview.data.servers.find(s=>s.id===i.server_id)?.name || "Servidor")} · {dateLabel(i.started_at)}
            </option>)}
          </select>
          {draft?<div className="space-y-3">
            <p className="text-xs text-muted-foreground">Fluxo: Detecção ✓ · Diagnóstico ✓ ·
              Comunicação aguardando aprovação · Recuperação {workflow?.recovered?"registrada":"não confirmada"}</p>
            <div className="flex flex-wrap gap-2">
              {(["whatsapp","telegram","publicPage"] as const).map(c=>
                <Button key={c} size="sm" variant={channel===c?"default":"outline"}
                  onClick={()=>setChannel(c)}>{c==="publicPage"?"Página pública":c==="whatsapp"?"WhatsApp":"Telegram"}</Button>
              )}
            </div>
            <textarea className="min-h-[195px] w-full rounded-xl border bg-background p-3 text-sm"
              readOnly value={draft[channel]} aria-label="Rascunho do comunicado"/>
            <Button onClick={()=>void copyDraft(draft[channel])} className="gap-2"><Copy size={16}/>Copiar rascunho</Button>
            <p className="text-xs text-amber-300">Apenas copiar: confira as informações antes de publicar.</p>
          </div>:<p className="text-sm text-muted-foreground">Escolha um incidente para criar um comunicado verificável.</p>}
        </Card>
      </div>
    </>}

    <div className="grid gap-5 lg:grid-cols-2">
      <Card className="space-y-4 p-5">
        <h2 className="flex items-center gap-2 text-lg font-bold"><RadioTower size={19}/> Status oficial dos fornecedores</h2>
        <p className="text-xs text-muted-foreground">
          Consulte as páginas oficiais de status. Um incidente global declarado não comprova que o seu servidor foi afetado.
        </p>
        <Button variant="outline" disabled={suppliers.isFetching}
          onClick={()=>{setShowSuppliers(true);if(showSuppliers)void suppliers.refetch();}}>
          <RefreshCw size={16} className="mr-2"/>{suppliers.isFetching?"Consultando...":"Consultar avisos oficiais"}
        </Button>
        {suppliers.data?.map(s=><div key={s.id} className="rounded-xl border p-3 text-sm">
          <div className="flex items-center justify-between gap-2">
            <strong>{s.name}</strong><span className={s.indicator==="none"?"text-emerald-400":"text-amber-400"}>{s.label}</span>
          </div>
          {s.incidents.map((inc,j)=><p key={j} className="mt-1 text-xs text-muted-foreground">
            {inc.title} · {inc.status}</p>)}
          <a href={s.pageUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-xs text-blue-400 underline">Página oficial</a>
        </div>)}
      </Card>

      <Card className="space-y-4 p-5">
        <h2 className="flex items-center gap-2 text-lg font-bold"><Link2 size={19}/> Auditoria da página de ajuda</h2>
        <p className="text-xs text-muted-foreground">
          Inspirada em monitores internacionais: revisa alguns links internos da sua página pública,
          sem varrer outros sites e sem acessar conteúdos protegidos.
        </p>
        <Button variant="outline" disabled={audit.isPending} onClick={()=>audit.mutate()}>
          {audit.isPending?"Testando links...":"Verificar meus links"}
        </Button>
        {audit.isError&&<p className="text-xs text-red-400">Não foi possível validar os links.</p>}
        {audit.data&&<div className="space-y-2 text-sm">
          <p className="text-muted-foreground">{audit.data.message}</p>
          {audit.data.results.map((it,j)=><div key={j} className="flex items-center justify-between gap-3 rounded-lg border p-2">
            <span className="truncate">{it.path}</span>
            <span className={it.status!==null&&it.status>=400?"text-amber-300":"text-blue-300"}>{it.classification}</span>
          </div>)}
        </div>}
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Clock3 size={14}/> Monitoramento de tarefas agendadas: integração privada em preparação.
        </p>
      </Card>
    </div>
    <p className="flex items-center gap-2 text-xs text-muted-foreground">
      <AlertTriangle size={14}/> RIPEstat e IODA não são fontes ativas nesta versão. Workers AI será habilitada após revisão de custo,
      segurança e aprovação; os comunicados atuais usam modelos verificáveis e continuam manuais.
    </p>
  </div>;
}
