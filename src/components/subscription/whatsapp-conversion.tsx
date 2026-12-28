import {useState} from "react";
import {useQuery,useMutation,useQueryClient} from "@tanstack/react-query";
import {MessageCircle,CheckCircle2} from "lucide-react";
import {Link} from "@tanstack/react-router";
import {vitrineSession} from "@/lib/backend/selected/vitrine-session";
import {Button} from "@/components/ui/button";
import {Card} from "@/components/ui/card";
import {Input} from "@/components/ui/input";
const API="https://streammonitor-whatsapp.victorsampaio133.workers.dev";
async function call<T>(path:string,body?:unknown):Promise<T>{
 const session=await vitrineSession();
 const res=await fetch(API+path,{method:body===undefined?"GET":"POST",headers:{...session.headers,"content-type":"application/json"},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
 const data=await res.json().catch(()=>null);
 if(!res.ok)throw new Error(data?.error||"WhatsApp indisponível. Tente novamente.");
 return data as T;
}
type State={verified:boolean;pending:boolean;reminders:boolean;paid:boolean};
export function WhatsAppConversion({onSkip,embedded=false}:{onSkip?:()=>void;embedded?:boolean}){
 const qc=useQueryClient();
 const q=useQuery({queryKey:["wa-conversion"],queryFn:()=>call<State>("/v1/conversion"),retry:false,refetchOnWindowFocus:true,refetchInterval:15000});
 const [phone,setPhone]=useState(""),[consent,setConsent]=useState(false),[reminders,setReminders]=useState(false);
 const m=useMutation({mutationFn:(body:unknown)=>call("/v1/conversion",body),onSuccess:()=>qc.invalidateQueries({queryKey:["wa-conversion"]})});
 return <Card className={embedded?"mx-auto mt-4 max-w-xl space-y-4 border-emerald-500/30 p-4 sm:p-5":"mx-auto my-6 max-w-xl space-y-5 border-emerald-500/30 p-5 sm:p-8"}>
 <div className="flex items-center gap-3"><MessageCircle className="h-9 w-9 text-emerald-400"/><div><h1 className="text-xl font-black">Adicionar WhatsApp (opcional)</h1><p className="text-muted-foreground">Se quiser ativar aplicativos pelo WhatsApp, conecte seu número. Você pode continuar usando o painel sem cadastrar.</p></div></div>
 {q.isPending?<p>Carregando...</p>:q.isError?<p role="alert">Não foi possível consultar o WhatsApp. <button className="underline" onClick={()=>q.refetch()}>Tentar novamente</button>.</p>:q.data?.verified?<div className="space-y-3"><p className="flex gap-2 text-emerald-400"><CheckCircle2/> WhatsApp confirmado!</p><p>Confira a mensagem do Stream Monitor. Você pode assinar e gerar o Pix na conversa.</p>{q.data.reminders&&<Button variant="outline" onClick={()=>m.mutate({action:"stop"})} disabled={m.isPending}>Parar lembretes e novidades</Button>}<Link to="/app/subscription" className="block text-sm underline">Consultar os planos pelo site</Link></div>:<>
 <ul className="space-y-2 text-sm">{["Consultar preços e solicitar ativações","Acompanhar pedidos","Atendimento inteligente","Assinatura e Pix na conversa"].map(x=><li key={x} className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-500"/>{x}</li>)}</ul>
 <p className="text-xs text-muted-foreground">A ativação pelo WhatsApp segue as regras de acesso da sua assinatura. As licenças são pagas à parte.</p>
 {q.data?.pending?<div className="space-y-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4"><p className="font-bold text-emerald-400">Pronto! Confira seu WhatsApp.</p><p className="text-sm">Solicitamos o envio das boas-vindas diretamente para o número informado. Responda ASSINAR na conversa para escolher seu plano e gerar o Pix. Não é necessário digitar código no site.</p><p className="text-xs text-muted-foreground">Se o envio estiver temporariamente indisponível, a mensagem pode demorar. Você também pode consultar os planos pelo site.</p><Link to="/app/subscription" className="text-sm underline">Consultar planos</Link></div>:<><label htmlFor="wa-new-phone">Seu WhatsApp com DDD</label><Input id="wa-new-phone" type="tel" autoComplete="tel" placeholder="(85) 99999-9999" value={phone} onChange={e=>setPhone(e.target.value)}/><label className="flex gap-2 text-sm"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>Autorizo receber uma mensagem de boas-vindas e informações de acesso no número informado.</label><label className="flex gap-2 text-sm"><input type="checkbox" checked={reminders} onChange={e=>setReminders(e.target.checked)}/>Quero receber lembretes e novidades. Posso cancelar a qualquer momento.</label><Button type="button" className="w-full bg-emerald-600 text-white" disabled={m.isPending||!consent||phone.replace(/\D/g,"").length<10} onClick={()=>m.mutate({action:"request",phone,consent,reminders})}>Cadastrar meu WhatsApp</Button></>}
 </>}{m.isError&&<p role="alert" className="text-sm text-destructive">{m.error.message}</p>}
 {onSkip&&<button type="button" className="w-full text-sm text-muted-foreground underline" onClick={onSkip}>{embedded?"Agora não · continuar na demonstração":"Agora não · voltar ao painel"}</button>}
 </Card>;
}
export function ConversionAdmin(){
 const q=useQuery({queryKey:["wa-conversion-admin"],queryFn:()=>call<{counts:Record<string,number>;delivery:{status:string;n:number}[];recent:{account:string;verified_ms:number|null;reminders:number;pix_ms:number|null;paid_ms:number|null}[]}>("/v1/admin/conversion"),retry:false,refetchInterval:30000});
 const labels=[["registered","Solicitações"],["verified","WhatsApps confirmados"],["optedIn","Autorizaram lembretes"],["pix","Solicitaram Pix"],["paid","Assinaturas confirmadas"]];
 return <Card className="space-y-5 p-5"><h2 className="text-xl font-bold">Conversão de cadastros</h2><p className="text-sm text-muted-foreground">Boas-vindas imediatas; disparos automáticos com intervalo de cinco minutos. Lembretes interrompidos após pagamento.</p>{q.isPending?<p>Carregando...</p>:q.isError?<p role="alert">Não foi possível consultar o funil. <button className="underline" onClick={()=>q.refetch()}>Tentar novamente</button></p>:q.data&&<><div className="grid grid-cols-2 gap-3 lg:grid-cols-5">{labels.map(([key,label])=><div key={key} className="rounded-xl border p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="text-2xl font-bold">{q.data.counts[key]??0}</p></div>)}</div><h3 className="font-bold">Fila de mensagens</h3><div className="flex flex-wrap gap-3">{q.data.delivery.map(x=><span key={x.status} className="rounded border px-3 py-2">{({queued:"Na fila",sent:"Enviadas",merged:"Agrupadas",skipped:"Canceladas",dead:"Falhas"} as Record<string,string>)[x.status]||x.status}: {x.n}</span>)}</div><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th>Conta</th><th>WhatsApp</th><th>Lembretes</th><th>Pix</th><th>Pagamento</th></tr></thead><tbody>{q.data.recent.map(x=><tr key={x.account} className="border-t"><td className="py-2">{x.account}</td><td>{x.verified_ms?"Confirmado":"Pendente"}</td><td>{x.reminders?"Sim":"Não"}</td><td>{x.pix_ms?"Gerado":"—"}</td><td>{x.paid_ms?"Confirmado":"—"}</td></tr>)}</tbody></table></div></>}</Card>;
}
