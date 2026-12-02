import {createFileRoute,useRouteContext} from "@tanstack/react-router";
import {useQuery,useMutation,useQueryClient} from "@tanstack/react-query";
import {useState} from "react";
import {Gift,CalendarDays,ShieldCheck,Plus,Clock,Ticket} from "lucide-react";
import {Card} from "@/components/ui/card";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Textarea} from "@/components/ui/textarea";
import {getRaffleAdminAccess,listRaffleDrafts,createRaffleDraft,listOpenRaffles,confirmRafflePresence} from "@/lib/sorteios.functions";
import {toast} from "sonner";

export const Route=createFileRoute("/_authenticated/app/sorteios")({ssr:false,component:RafflesPage,head:()=>({meta:[{title:"Sorteios | Stream Monitor"},{name:"robots",content:"noindex,nofollow"}]})});
const initial={title:"",prize:"",description:"",opensAt:"",closesAt:"",drawAt:"",regulation:""};
const iso=(v:string)=>new Date(v+"-03:00").toISOString();
const format=(v:string)=>new Date(v).toLocaleString("pt-BR",{timeZone:"America/Fortaleza",dateStyle:"short",timeStyle:"short"});

function RafflesPage(){
 const {user}=useRouteContext({from:"/_authenticated"});
 const [form,setForm]=useState(initial);
 const [editing,setEditing]=useState(false);
 const client=useQueryClient();
 const [accepted,setAccepted]=useState<Record<string,boolean>>({});
 const campaigns=useQuery({queryKey:["raffle-open",user.id],queryFn:()=>listOpenRaffles(),retry:false,refetchOnWindowFocus:true,refetchInterval:30000});
 const confirm=useMutation({mutationFn:(id:string)=>confirmRafflePresence({data:{id,acceptRules:true}}),onSuccess:()=>{void client.invalidateQueries({queryKey:["raffle-open",user.id]});toast.success("Presença confirmada!")},onError:e=>toast.error(e instanceof Error?e.message:"Não foi possível confirmar.")});
 const access=useQuery({queryKey:["raffle-admin-access",user.id],queryFn:()=>getRaffleAdminAccess(),retry:false,staleTime:0});
 const drafts=useQuery({queryKey:["raffle-drafts",user.id],queryFn:()=>listRaffleDrafts(),enabled:access.data?.admin===true,retry:false,staleTime:0});
 const create=useMutation({mutationFn:()=>createRaffleDraft({data:{...form,opensAt:iso(form.opensAt),closesAt:iso(form.closesAt),drawAt:iso(form.drawAt)}}),onSuccess:()=>{setForm(initial);setEditing(false);client.invalidateQueries({queryKey:["raffle-drafts",user.id]});toast.success("Rascunho salvo. Nenhuma participação foi aberta.")},onError:(error)=>toast.error(error instanceof Error?error.message:"Não foi possível salvar.")});
 return <div className="space-y-6">
  <Card className="relative overflow-hidden border-primary/30 bg-gradient-to-br from-card via-card to-primary/10 p-6 sm:p-8">
   <div className="flex items-center gap-4"><div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary"><Gift size={34}/></div><div><h1 className="text-2xl sm:text-3xl font-bold">Sorteios</h1><p className="text-muted-foreground">Stream Monitor</p></div></div>
   <p className="mt-4 text-sm text-muted-foreground">Participação sem cobrança adicional para assinantes ativos e revendedores com créditos disponíveis.</p>
   {campaigns.isPending&&<p className="mt-4 text-sm">Consultando sorteios...</p>}
   {campaigns.isError&&<p className="mt-4 text-sm text-destructive">Não foi possível consultar os sorteios. <button className="underline" onClick={()=>campaigns.refetch()}>Tentar novamente</button></p>}
   {campaigns.isSuccess&&campaigns.data.campaigns.length===0&&<div className="mt-6 rounded-xl border border-border bg-background/45 p-5 text-center"><Clock className="mx-auto mb-3 text-muted-foreground"/><h2 className="text-lg font-semibold">Nenhum sorteio aberto</h2><p className="mt-2 text-sm text-muted-foreground">As próximas campanhas autorizadas aparecerão aqui.</p></div>}
   {campaigns.data?.campaigns.map(d=><div key={d.id} className="mt-4 space-y-3 rounded-xl border bg-background/60 p-5">
    <h2 className="text-xl font-bold">{d.title}</h2><p className="text-lg font-semibold text-primary">{d.prize}</p><p className="whitespace-pre-wrap text-sm">{d.description}</p>
    <p className="text-sm text-muted-foreground">Inscrições até {format(d.closes_at)} · Apuração: {format(d.draw_at)}</p>
    <p className="text-sm">{d.confirmed_count} participantes confirmados</p><p className="text-xs text-muted-foreground">Certificado de autorização: {d.certificate}</p>
    <details className="rounded-lg border p-3"><summary className="cursor-pointer font-semibold">Regulamento aprovado</summary><p className="mt-2 whitespace-pre-wrap text-sm">{d.regulation}</p></details>
    {d.confirmed===1?<p className="font-semibold text-green-400">✓ Presença confirmada</p>:<>
     <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={!!accepted[d.id]} onChange={e=>setAccepted(v=>({...v,[d.id]:e.target.checked}))}/>Li e aceito o regulamento.</label>
     <Button disabled={!campaigns.data?.eligible||!accepted[d.id]||confirm.isPending} onClick={()=>confirm.mutate(d.id)}><Ticket className="mr-2 h-4 w-4"/>Confirmar presença</Button>
     {!campaigns.data?.eligible&&<p className="text-xs text-muted-foreground">Somente assinantes e revendedores ativos podem participar.</p>}
    </>}
   </div>)}
   <p className="mt-4 text-xs text-muted-foreground flex gap-2 items-center"><ShieldCheck size={18}/>Uma participação por conta em cada sorteio. Nenhum pagamento adicional.</p>
  </Card>
  {access.isError&&<p className="text-sm text-muted-foreground">Não foi possível verificar as permissões. <button className="underline" onClick={()=>access.refetch()}>Tentar novamente</button></p>}
  {access.data?.admin===true&&<Card className="space-y-5 p-5 sm:p-6">
   <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-bold">Admin · Gestão de sorteios</h2><p className="text-sm text-muted-foreground">Preparação de campanhas, sem publicação ou apuração real.</p></div><Button onClick={()=>setEditing(v=>!v)}><Plus size={18} className="mr-2"/>{editing?"Fechar":"Novo rascunho"}</Button></div>
   <div className="rounded-lg border border-amber-500/30 p-3 text-sm text-amber-300">Antes de abrir inscrições, confirme a autorização da SPA, o prêmio permitido e o regulamento. O resultado deverá seguir o método aprovado.</div>
   {editing&&<form className="space-y-3" onSubmit={e=>{e.preventDefault();create.mutate()}}>
    <label className="block text-sm">Título<Input required minLength={3} maxLength={120} value={form.title} onChange={e=>setForm({...form,title:e.target.value})} placeholder="Nome da campanha"/></label>
    <label className="block text-sm">Prêmio proposto<Input required minLength={3} maxLength={200} value={form.prize} onChange={e=>setForm({...form,prize:e.target.value})} placeholder="Ativação anual de aplicativo (a confirmar)"/></label>
    <label className="block text-sm">Descrição<Textarea maxLength={2000} value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label>
    <div className="grid gap-3 sm:grid-cols-3">{([{key:"opensAt",label:"Início"},{key:"closesAt",label:"Fim das inscrições"},{key:"drawAt",label:"Apuração"}] as const).map(x=><label key={x.key} className="block text-sm">{x.label}<Input required type="datetime-local" value={form[x.key]} onChange={e=>setForm({...form,[x.key]:e.target.value})}/></label>)}</div>
    <p className="text-xs text-muted-foreground">Datas propostas no horário de Brasília/Fortaleza (UTC-3).</p>
    <label className="block text-sm">Regulamento preliminar<Textarea rows={5} maxLength={10000} value={form.regulation} onChange={e=>setForm({...form,regulation:e.target.value})}/></label>
    <Button type="submit" disabled={create.isPending}>{create.isPending?"Salvando...":"Salvar rascunho"}</Button>
   </form>}
   {drafts.isPending&&<p className="text-sm text-muted-foreground">Carregando rascunhos...</p>}
   {drafts.isError&&<p className="text-sm text-destructive">Não foi possível consultar os rascunhos. <button className="underline" onClick={()=>drafts.refetch()}>Tentar novamente</button></p>}
   {drafts.data?.length===0&&<p className="text-sm text-muted-foreground">Nenhum rascunho cadastrado.</p>}
   {drafts.data?.map(d=><div key={d.id} className="rounded-xl border p-4 space-y-2"><span className="text-xs font-semibold uppercase tracking-wide text-amber-400">Rascunho · não publicado</span><h3 className="font-semibold">{d.title}</h3><p>{d.prize}</p><p className="text-xs text-muted-foreground flex gap-2"><CalendarDays size={16}/>Apuração proposta: {format(d.draw_at)}</p><p className="text-xs text-muted-foreground">Participações reais: 0 · Notificações desativadas</p></div>)}
  </Card>}
 </div>
}
