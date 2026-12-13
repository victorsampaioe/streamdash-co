import {useRef,useState} from "react";
import {supabase} from "@/integrations/supabase/client";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle,DialogTrigger} from "@/components/ui/dialog";
import {toast} from "sonner";
import {Gift} from "lucide-react";

const brl=(c:number)=>(c/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export function WalletCourtesyDialog({ownerId,email}:{ownerId:string;email:string}){
 const [open,setOpen]=useState(false),[amount,setAmount]=useState("15,00"),[reason,setReason]=useState(""),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[result,setResult]=useState<number|null>(null),[attempted,setAttempted]=useState(false);
 const request=useRef<string|null>(null),inFlight=useRef(false);
 const cents=/^\d{1,3}(?:[.,]\d{1,2})?$/.test(amount.trim())?Math.round(Number(amount.replace(",","."))*100):0;
 async function grant(){
  if(inFlight.current||!confirmed||cents<1||cents>50000||!reason.trim()||result!==null)return;
  inFlight.current=true;setBusy(true);
  try{
   const {data:{session}}=await supabase.auth.getSession();if(!session?.access_token)throw Error("Entre na sua conta novamente.");
   const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;if(!key)throw Error("Sessão indisponível.");
   request.current??=crypto.randomUUID();setAttempted(true);
   const response=await fetch("https://pagamentos.streammonitor.site/v1/wallet/admin/courtesy",{method:"POST",headers:{authorization:"Bearer "+session.access_token,"x-sm-public-key":key,"content-type":"application/json"},body:JSON.stringify({ownerId,email,amountCents:cents,reason:reason.trim(),confirmed:true,requestId:request.current}),signal:AbortSignal.timeout(30000)});
   const data=await response.json().catch(()=>null);
   if(!response.ok||data?.ok!==true||data.requestId!==request.current||data.amountCents!==cents||!Number.isSafeInteger(data.balanceCents))throw Error(data?.error||"Resultado não confirmado. Confira antes de repetir.");
   setResult(data.balanceCents);toast.success("Cortesia de "+brl(cents)+" adicionada.");
  }catch(e){toast.error(e instanceof Error?e.message:"Não foi possível confirmar o crédito.");}
  finally{inFlight.current=false;setBusy(false);}
 }
 function reset(){request.current=null;setAttempted(false);setConfirmed(false);setAmount("15,00");setReason("");setResult(null);}
 return <Dialog open={open} onOpenChange={v=>{if(!busy){if(v&&result!==null)reset();setOpen(v);}}}><DialogTrigger asChild><Button size="sm" variant="outline" disabled={!email} className="gap-1"><Gift size={14}/> Cortesia</Button></DialogTrigger><DialogContent><DialogHeader><DialogTitle>Adicionar saldo de cortesia</DialogTitle><DialogDescription>Carteira de ativações · {email}. Não gera Pix nem conta como receita.</DialogDescription></DialogHeader>
 {result!==null?<div className="space-y-3"><p className="font-semibold text-emerald-500">Crédito confirmado: {brl(cents)}</p><p>Saldo atualizado: {brl(result)}</p><Button onClick={()=>setOpen(false)} className="w-full">Concluir</Button></div>:<div className="space-y-3"><label className="block text-sm">Valor (R$)<Input value={amount} onChange={e=>{setAmount(e.target.value);setConfirmed(false);}} disabled={attempted||busy} inputMode="decimal" maxLength={7}/></label><label className="block text-sm">Motivo da cortesia<Input value={reason} onChange={e=>{setReason(e.target.value);setConfirmed(false);}} disabled={attempted||busy} maxLength={250} placeholder="Ex.: Presente ao cliente"/></label><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} disabled={busy||attempted} onChange={e=>setConfirmed(e.target.checked)}/>Confirmo o crédito de {brl(cents)} para {email}.</label>{attempted&&<p className="text-xs text-amber-500">Se a resposta falhar, repita somente esta mesma solicitação. Confira o extrato antes de criar outra.</p>}<Button disabled={busy||!confirmed||!reason.trim()||cents<1||cents>50000} onClick={()=>void grant()} className="w-full">{busy?"Registrando…":attempted?"Consultar / repetir mesma solicitação":"Confirmar cortesia"}</Button></div>}
 </DialogContent></Dialog>;
}
