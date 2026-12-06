import {createFileRoute,useRouteContext} from "@tanstack/react-router";
import {useQuery,useMutation,useQueryClient} from "@tanstack/react-query";
import {useState} from "react";
import {Gift,CalendarDays,ShieldCheck,Plus,Clock,Ticket,Trophy,History} from "lucide-react";
import {Card} from "@/components/ui/card";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Textarea} from "@/components/ui/textarea";
import {rafflesReadOnly,getRaffleAdminAccess,listRaffleDrafts,createRaffleDraft,listOpenRaffles,confirmRafflePresence,publishRaffle,cancelRaffle,listRaffleHistory,drawRaffle} from "@/lib/sorteios.functions";
import {toast} from "sonner";

export const Route=createFileRoute("/_authenticated/app/sorteios")({ssr:false,component:RafflesPage,head:()=>({meta:[{title:"Sorteios | Stream Monitor"},{name:"robots",content:"noindex,nofollow"}]})});
const initial={title:"",prize:"",description:"",opensAt:"",closesAt:"",drawAt:"",regulation:"Somente assinantes ativos ou revendedores com créditos disponíveis. Uma participação por conta, sem cobrança adicional.",coverImage:""};
const iso=(v:string)=>new Date(v+"-03:00").toISOString();
const format=(v:string)=>new Date(v).toLocaleString("pt-BR",{timeZone:"America/Fortaleza",dateStyle:"short",timeStyle:"short"});

async function prepareCover(file:File):Promise<string>{
 if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>10*1024*1024)throw Error("Selecione JPG, PNG ou WebP de até 10 MB.");
 const url=URL.createObjectURL(file);
 try{
  const img=await new Promise<HTMLImageElement>((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error("Não foi possível abrir a foto."));im.src=url;});
  if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>50000000)throw Error("Imagem muito grande.");
  const canvas=document.createElement("canvas");const scale=Math.min(1,960/img.naturalWidth,960/img.naturalHeight);
  canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
  const ctx=canvas.getContext("2d");if(!ctx)throw Error("Imagem indisponível.");
  ctx.fillStyle="#0b1729";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
  for(const quality of [.85,.7,.55,.4,.25,.15]){const data=canvas.toDataURL("image/jpeg",quality);if(data.length<=90000&&data.startsWith("data:image/jpeg;base64,"))return data;}
  throw Error("Não foi possível reduzir a foto. Escolha outra.");
 }finally{URL.revokeObjectURL(url)}
}
function RafflesPage(){
 const {user}=useRouteContext({from:"/_authenticated"});
 const [form,setForm]=useState(initial);
 const [editing,setEditing]=useState(false);
 const [historyPage,setHistoryPage]=useState(0);
 const [coverBusy,setCoverBusy]=useState(false);
 const client=useQueryClient();
 const [accepted,setAccepted]=useState<Record<string,boolean>>({});
 const campaigns=useQuery({queryKey:["raffle-open",user.id],queryFn:()=>listOpenRaffles(),retry:false,refetchOnWindowFocus:true,refetchInterval:30000});
 const history=useQuery({queryKey:["raffle-history",user.id,historyPage],queryFn:()=>listRaffleHistory({data:{page:historyPage}}),retry:false,refetchOnWindowFocus:true,refetchInterval:30000});
 const confirm=useMutation({mutationFn:(id:string)=>confirmRafflePresence({data:{id,acceptRules:true}}),onSuccess:()=>{void client.invalidateQueries({queryKey:["raffle-open",user.id]});toast.success("Presença confirmada!")},onError:e=>toast.error(e instanceof Error?e.message:"Não foi possível confirmar.")});
 const access=useQuery({queryKey:["raffle-admin-access",user.id],queryFn:()=>getRaffleAdminAccess(),retry:false,staleTime:0});
 const drafts=useQuery({queryKey:["raffle-drafts",user.id],queryFn:()=>listRaffleDrafts(),enabled:access.data?.admin===true,retry:false,staleTime:0,refetchInterval:15000});
 const refresh=()=>{void client.invalidateQueries({queryKey:["raffle-drafts",user.id]});void client.invalidateQueries({queryKey:["raffle-open",user.id]});void client.invalidateQueries({queryKey:["raffle-history",user.id]});};
 const publish=useMutation({mutationFn:(id:string)=>publishRaffle({data:{id}}),onSuccess:()=>{refresh();toast.success("Sorteio publicado no painel.")},onError:e=>toast.error(e instanceof Error?e.message:"Não foi possível publicar.")});
 const cancel=useMutation({mutationFn:(id:string)=>cancelRaffle({data:{id}}),onSuccess:()=>{refresh();toast.success("Sorteio cancelado.")},onError:e=>toast.error(e instanceof Error?e.message:"Não foi possível cancelar.")});
 const draw=useMutation({mutationFn:(id:string)=>drawRaffle({data:{id}}),onSuccess:r=>{refresh();toast.success("Ganhador: "+r.winner)},onError:e=>toast.error(e instanceof Error?e.message:"Não foi possível apurar.")});
 const create=useMutation({mutationFn:()=>createRaffleDraft({data:{...form,opensAt:iso(form.opensAt),closesAt:iso(form.closesAt),drawAt:iso(form.drawAt)}}),onSuccess:()=>{setForm(initial);setEditing(false);client.invalidateQueries({queryKey:["raffle-drafts",user.id]});toast.success("Rascunho salvo. Nenhuma participação foi aberta.")},onError:(error)=>toast.error(error instanceof Error?error.message:"Não foi possível salvar.")});
 return <div className="space-y-6">
  {rafflesReadOnly&&<Card role="status" className="border-amber-500/30 p-4 text-sm text-amber-300">Ambiente de migração: consulta de sorteios e histórico. Inscrições e alterações administrativas continuam no sistema principal até a validação da autorização nativa.</Card>}
  <Card className="relative overflow-hidden border-primary/30 bg-gradient-to-br from-card via-card to-primary/10 p-6 sm:p-8">
   <div className="flex items-center gap-4"><div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary"><Gift size={34}/></div><div><h1 className="text-2xl sm:text-3xl font-bold">Sorteios</h1><p className="text-muted-foreground">Stream Monitor</p></div></div>
   <p className="mt-4 text-sm text-muted-foreground">Participação sem cobrança adicional para assinantes ativos e revendedores com créditos disponíveis.</p>
   {campaigns.isPending&&<p className="mt-4 text-sm">Consultando sorteios...</p>}
   {campaigns.isError&&<p className="mt-4 text-sm text-destructive">{campaigns.error instanceof Error?campaigns.error.message:"Não foi possível consultar os sorteios."} <button className="underline" onClick={()=>campaigns.refetch()}>Tentar novamente</button></p>}
   {campaigns.isSuccess&&campaigns.data.campaigns.length===0&&<div className="mt-6 rounded-xl border border-border bg-background/45 p-5 text-center"><Clock className="mx-auto mb-3 text-muted-foreground"/><h2 className="text-lg font-semibold">Nenhum sorteio aberto</h2><p className="mt-2 text-sm text-muted-foreground">Os próximos sorteios aparecerão aqui.</p></div>}
   {campaigns.data?.campaigns.map(d=><div key={d.id} className="mt-4 space-y-3 rounded-xl border bg-background/60 p-5">
    {d.cover_image&&<img src={d.cover_image} alt={"Capa: "+d.title} className="w-full max-h-[420px] rounded-xl object-contain bg-black/20"/>}
    <h2 className="text-xl font-bold">{d.title}</h2><p className="text-lg font-semibold text-primary">{d.prize}</p><p className="whitespace-pre-wrap text-sm">{d.description}</p>
    <p className="text-sm text-muted-foreground">Inscrições até {format(d.closes_at)} · Apuração: {format(d.draw_at)}</p>
    <p className="text-sm">{d.confirmed_count} participantes confirmados</p>
    <details className="rounded-lg border p-3"><summary className="cursor-pointer font-semibold">Regulamento</summary><p className="mt-2 whitespace-pre-wrap text-sm">{d.regulation}</p></details>
    {d.confirmed===1?<p className="font-semibold text-green-400">✓ Presença confirmada</p>:<>
     <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={!!accepted[d.id]} onChange={e=>setAccepted(v=>({...v,[d.id]:e.target.checked}))}/>Li e aceito o regulamento.</label>
     <Button disabled={rafflesReadOnly||!campaigns.data?.eligible||!accepted[d.id]||confirm.isPending} onClick={()=>confirm.mutate(d.id)}><Ticket className="mr-2 h-4 w-4"/>Confirmar presença</Button>
     {!rafflesReadOnly&&!campaigns.data?.eligible&&<p className="text-xs text-muted-foreground">Somente assinantes e revendedores ativos podem participar.</p>}
    </>}
   </div>)}
   <p className="mt-4 text-xs text-muted-foreground flex gap-2 items-center"><ShieldCheck size={18}/>Uma participação por conta em cada sorteio. Nenhum pagamento adicional.</p>
  </Card>
  <Card className="space-y-4 p-5 sm:p-6">
   <div className="flex items-center gap-3"><History className="h-6 w-6 text-primary"/><div><h2 className="text-xl font-bold">Histórico de sorteios</h2><p className="text-sm text-muted-foreground">Confira os sorteios anteriores e seus ganhadores.</p></div></div>
   {history.isPending&&<p className="text-sm text-muted-foreground">Carregando histórico...</p>}
   {history.isError&&<p className="text-sm text-destructive">{history.error instanceof Error?history.error.message:"Não foi possível consultar o histórico."} <button className="underline" onClick={()=>history.refetch()}>Tentar novamente</button></p>}
   {history.isSuccess&&!history.data.length&&<p className="text-sm text-muted-foreground">Nenhum sorteio encerrado nesta página.</p>}
   <div className="grid gap-4 sm:grid-cols-2">{history.data?.map(d=><div key={d.id} className="rounded-xl border bg-background/50 overflow-hidden">
    {d.cover_image&&<img src={d.cover_image} alt={"Capa: "+d.title} className="w-full max-h-56 object-contain bg-black/20" loading="lazy"/>}
    <div className="p-4 space-y-2"><span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{d.status==="drawn"?"Encerrado":d.status==="cancelled"?"Cancelado":d.status==="empty"?"Sem participantes":"Aguardando apuração"}</span>
     <h3 className="font-bold">{d.title}</h3><p className="text-primary font-semibold">{d.prize}</p>
     <p className="text-xs text-muted-foreground">{d.confirmed_count} participantes · Apuração: {format(d.draw_at)}</p>
     {d.status==="drawn"&&<div className="rounded-lg border border-amber-400/30 bg-amber-400/10 p-3 flex items-center gap-3"><Trophy className="h-6 w-6 shrink-0 text-amber-400"/><div><p className="text-xs font-bold text-amber-400">GANHADOR</p><p className="font-semibold">{d.winner_display_name}</p>{d.recorded_at&&<p className="text-xs text-muted-foreground">Resultado: {format(d.recorded_at)}</p>}</div></div>}
    </div>
   </div>)}</div>
   {(historyPage>0||history.data?.length===8)&&<div className="flex items-center justify-between gap-2"><Button variant="outline" disabled={historyPage===0||history.isFetching} onClick={()=>setHistoryPage(p=>Math.max(0,p-1))}>Anterior</Button><span className="text-xs text-muted-foreground">Página {historyPage+1}</span><Button variant="outline" disabled={history.data?.length!==8||history.isFetching} onClick={()=>setHistoryPage(p=>p+1)}>Próxima</Button></div>}
  </Card>
  {access.isError&&<p className="text-sm text-muted-foreground">{access.error instanceof Error?access.error.message:"Não foi possível verificar as permissões."} <button className="underline" onClick={()=>access.refetch()}>Tentar novamente</button></p>}
  {access.data?.admin===true&&<Card className="space-y-5 p-5 sm:p-6">
   <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-bold">Admin · Gestão de sorteios</h2><p className="text-sm text-muted-foreground">Crie, publique e gerencie seus sorteios.</p></div><Button disabled={rafflesReadOnly} onClick={()=>setEditing(v=>!v)}><Plus size={18} className="mr-2"/>{editing?"Fechar":"Novo rascunho"}</Button></div>
   <div className="rounded-lg border border-amber-500/30 p-3 text-sm text-amber-300">A publicação é controlada pelo Admin. Observe as regras legais aplicáveis à promoção antes de abrir inscrições.</div>
   {editing&&<form className="space-y-3" onSubmit={e=>{e.preventDefault();create.mutate()}}>
    <label className="block text-sm">Título<Input required minLength={3} maxLength={120} value={form.title} onChange={e=>setForm({...form,title:e.target.value})} placeholder="Nome da campanha"/></label>
    <label className="block text-sm">Prêmio<Input required minLength={3} maxLength={200} value={form.prize} onChange={e=>setForm({...form,prize:e.target.value})} placeholder="Ativação anual de aplicativo"/></label>
    <label className="block text-sm">Foto de capa (opcional)<Input type="file" accept="image/jpeg,image/png,image/webp" disabled={coverBusy} onChange={async e=>{const file=e.target.files?.[0];if(!file)return;setCoverBusy(true);try{const coverImage=await prepareCover(file);setForm(v=>({...v,coverImage}));}catch(err){toast.error(err instanceof Error?err.message:"Falha na imagem.");}finally{setCoverBusy(false);}}}/></label>
    {coverBusy&&<p className="text-xs text-muted-foreground">Preparando imagem...</p>}
    {form.coverImage&&<div className="space-y-2"><img src={form.coverImage} alt="Prévia da capa" className="max-h-64 w-full rounded-lg object-contain bg-black/20"/><Button type="button" variant="outline" size="sm" onClick={()=>setForm(v=>({...v,coverImage:""}))}>Remover foto</Button></div>}
    <label className="block text-sm">Descrição<Textarea maxLength={2000} value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label>
    <div className="grid gap-3 sm:grid-cols-3">{([{key:"opensAt",label:"Início"},{key:"closesAt",label:"Fim das inscrições"},{key:"drawAt",label:"Apuração"}] as const).map(x=><label key={x.key} className="block text-sm">{x.label}<Input required type="datetime-local" value={form[x.key]} onChange={e=>setForm({...form,[x.key]:e.target.value})}/></label>)}</div>
    <p className="text-xs text-muted-foreground">Datas propostas no horário de Brasília/Fortaleza (UTC-3).</p>
    <label className="block text-sm">Regulamento<Textarea rows={5} maxLength={10000} value={form.regulation} onChange={e=>setForm({...form,regulation:e.target.value})}/></label>
    <Button type="submit" disabled={rafflesReadOnly||create.isPending||coverBusy}>{create.isPending?"Salvando...":"Salvar rascunho"}</Button>
   </form>}
   {drafts.isPending&&<p className="text-sm text-muted-foreground">Carregando rascunhos...</p>}
   {drafts.isError&&<p className="text-sm text-destructive">{drafts.error instanceof Error?drafts.error.message:"Não foi possível consultar os rascunhos."} <button className="underline" onClick={()=>drafts.refetch()}>Tentar novamente</button></p>}
   {drafts.data?.length===0&&<p className="text-sm text-muted-foreground">Nenhum rascunho cadastrado.</p>}
   {drafts.data?.map(d=><div key={d.id} className="rounded-xl border p-4 space-y-3">
    {d.cover_image&&<img src={d.cover_image} alt={"Capa: "+d.title} className="max-h-56 w-full rounded-lg object-contain bg-black/20"/>}
    <span className="text-xs font-semibold uppercase tracking-wide text-primary">{d.status==="draft"?"Rascunho":d.status==="cancelled"?"Cancelado":d.status==="drawn"?"Encerrado":"Publicado"}</span>
    <h3 className="font-semibold">{d.title}</h3><p>{d.prize}</p>
    <p className="text-xs text-muted-foreground flex gap-2"><CalendarDays size={16}/>Apuração: {format(d.draw_at)}</p>
    <p className="text-sm">{d.confirmed_count} participantes confirmados</p>
    {d.status==="draft"&&<Button disabled={rafflesReadOnly||publish.isPending} onClick={()=>{if(window.confirm("Publicar este sorteio para clientes elegíveis nas datas informadas?"))publish.mutate(d.id)}}>Publicar sorteio</Button>}
    {d.status==="drawn"&&<p className="font-semibold text-amber-400">🏆 Ganhador: {d.winner_display_name}</p>}
    {d.status==="published"&&<div className="space-y-2"><Button className="w-full sm:w-auto bg-amber-400 text-slate-950 hover:bg-amber-300" disabled={rafflesReadOnly||draw.isPending||cancel.isPending||Date.parse(d.draw_at)>Date.now()||d.confirmed_count<1} onClick={()=>{if(window.confirm("Realizar a apuração entre os participantes confirmados? O resultado será definitivo."))draw.mutate(d.id)}}><Trophy className="mr-2 h-4 w-4"/>{draw.isPending?"Apurando...":"Realizar sorteio"}</Button>
    {Date.parse(d.draw_at)>Date.now()&&<p className="text-xs text-muted-foreground">Disponível a partir de {format(d.draw_at)}.</p>}{d.confirmed_count===0&&<p className="text-xs text-muted-foreground">Nenhum participante confirmado.</p>}</div>}
    {d.status==="published"&&<Button variant="outline" disabled={rafflesReadOnly||cancel.isPending||draw.isPending} onClick={()=>{if(window.confirm("Cancelar este sorteio e encerrar as inscrições?"))cancel.mutate(d.id)}}>Cancelar sorteio</Button>}
   </div>)}
  </Card>}
 </div>
}
