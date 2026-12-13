import {useRef,useState} from "react";
import {Button} from "@/components/ui/button";
import {Card} from "@/components/ui/card";
import {Input} from "@/components/ui/input";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {Wallet,Plus,History,Copy,RefreshCw} from "lucide-react";
import {toast} from "sonner";

export type WalletTopup={id:string;amountCents:number;status:string;pix?:string|null;qrImage?:string|null;expiresAt?:string|null;createdAt:number};
export type WalletSummary={enabled:boolean;balanceCents:number;held:boolean;ledger:{kind:string;referenceId:string;deltaCents:number;createdAt:number}[];topups:WalletTopup[]};
export const walletMoney=(cents:number)=>(cents/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const statusLabel=(status:string)=>({creating:"Emissão em andamento",awaiting_payment:"Aguardando Pix",credited:"Saldo creditado",needs_review:"Em análise",reversed:"Estornado"} as Record<string,string>)[status]||"Em análise";
export function ActivationWallet({summary,canRecharge,open,onOpenChange,refresh,createTopup}:{summary:WalletSummary;canRecharge:boolean;open:boolean;onOpenChange:(v:boolean)=>void;refresh:()=>Promise<unknown>;createTopup:(amountCents:number,requestId:string)=>Promise<WalletTopup>}){
 const [amount,setAmount]=useState("50");
 const [topup,setTopup]=useState<WalletTopup|null>(null);
 const [busy,setBusy]=useState(false);
 const request=useRef<{amount:number;id:string}|null>(null);
 const inFlight=useRef(false);
 const cents=/^\d{1,4}(?:[.,]\d{1,2})?$/.test(amount.trim())?Math.round(Number(amount.replace(",","."))*100):0;
 const current=topup?(summary.topups.find(t=>t.id===topup.id)||topup):null;
 const currentPix=current?.status==="awaiting_payment"?current.pix:null;
 async function submit(){
  if(!summary.enabled||!canRecharge||summary.held||cents<200||cents>500000||inFlight.current)return;
  if(request.current&&request.current.amount!==cents){toast.error("Confira a recarga anterior antes de mudar o valor.");return}
  inFlight.current=true;setBusy(true);
  try{
   const r=request.current||{amount:cents,id:crypto.randomUUID()};
   request.current=r;
   const result=await createTopup(cents,r.id);setTopup(result);
   if(result.status==="awaiting_payment")toast.success("Pix gerado. O saldo será atualizado após confirmação.");
   void refresh();
  }catch(e){toast.error(e instanceof Error?e.message:"Confira o extrato antes de repetir a recarga.");void refresh()}
  finally{inFlight.current=false;setBusy(false)}
 }
 function reset(){setTopup(null);request.current=null;setAmount("50");}
 return <>
  <Card className="rounded-2xl border-cyan-400/30 bg-gradient-to-br from-cyan-500/10 to-blue-950/30 p-5">
   <div className="flex flex-wrap items-center justify-between gap-4">
    <div><p className="flex items-center gap-2 text-sm font-bold"><Wallet size={20} className="text-cyan-400"/> Minha carteira de ativações</p><p className="mt-2 text-3xl font-black tabular-nums">{walletMoney(summary.balanceCents)}</p><p className="mt-1 text-xs text-muted-foreground">Saldo exclusivo para licenças de aplicativos.</p></div>
    <Button disabled={!summary.enabled||!canRecharge||summary.held} onClick={()=>onOpenChange(true)} className="gap-2"><Plus size={16}/> Adicionar saldo</Button>
   </div>
   {summary.held&&<p className="mt-3 text-sm text-amber-400">Carteira em análise. Consulte o suporte.</p>}
   {!summary.enabled&&<p className="mt-3 text-xs text-muted-foreground">Novas recargas e débitos temporariamente indisponíveis.</p>}
   <details className="mt-4 border-t pt-3"><summary className="cursor-pointer text-sm font-semibold"><History className="mr-1 inline h-4 w-4"/> Extrato e recargas</summary>
    <div className="mt-3 space-y-2">{!summary.ledger.length&&<p className="text-xs text-muted-foreground">Nenhuma movimentação confirmada.</p>}
    {summary.ledger.map(r=><div key={r.kind+":"+r.referenceId} className="flex justify-between gap-2 rounded-lg border p-2 text-sm"><div><p>{({topup:"Recarga Pix",courtesy:"Crédito de cortesia",activation:"Ativação",reversal:"Estorno da recarga",activation_refund:"Reembolso da ativação"} as Record<string,string>)[r.kind]||"Movimentação"}</p><p className="text-xs text-muted-foreground">{new Date(r.createdAt).toLocaleString("pt-BR")}</p></div><strong className={r.deltaCents>0?"text-emerald-400":""}>{r.deltaCents>0?"+":""}{walletMoney(r.deltaCents)}</strong></div>)}</div>
    <div className="mt-3 space-y-2">{summary.topups.map(t=><div key={t.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2 text-sm"><div>{walletMoney(t.amountCents)}<p className="text-xs text-muted-foreground">{statusLabel(t.status)}</p></div>{t.status==="awaiting_payment"&&<Button size="sm" variant="outline" onClick={()=>{setTopup(t);onOpenChange(true)}}>Ver Pix</Button>}</div>)}</div>
   </details>
  </Card>
  <Dialog open={open} onOpenChange={v=>{if(!busy)onOpenChange(v)}}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"><DialogHeader><DialogTitle>Adicionar saldo via Pix</DialogTitle><DialogDescription>Pix pelo Mercado Pago. O dinheiro entra na carteira após a confirmação do recebimento.</DialogDescription></DialogHeader>
   {current?<div className="space-y-3"><p className="text-xl font-bold">{walletMoney(current.amountCents)}</p><p className="text-sm">{statusLabel(current.status)}</p>
   {currentPix&&<><Input readOnly value={currentPix} aria-label="Pix copia e cola"/>{topup?.qrImage&&<img className="mx-auto h-48 w-48 bg-white p-2" src={"data:image/png;base64,"+topup.qrImage} alt="QR Code Pix de recarga"/>}<Button onClick={()=>void navigator.clipboard.writeText(currentPix).then(()=>toast.success("Pix copiado")).catch(()=>toast.error("Copie o código manualmente."))} className="w-full gap-2"><Copy size={16}/> Copiar Pix</Button><p className="text-xs text-muted-foreground">Aguarde a atualização automática após pagar. Não pague duas vezes.</p></>}
   <Button variant="outline" onClick={()=>void refresh()} className="gap-2"><RefreshCw size={16}/> Consultar status</Button>
   {["credited","reversed"].includes(current.status)&&<Button variant="outline" onClick={reset}>Nova recarga</Button>}</div>:<div className="space-y-3"><div className="flex flex-wrap gap-2">{[20,50,100,200].map(v=><Button key={v} disabled={busy||!!request.current} variant={amount===String(v)?"default":"outline"} onClick={()=>setAmount(String(v))}>{walletMoney(v*100)}</Button>)}</div><label className="text-sm">Valor em reais<Input inputMode="decimal" disabled={busy||!!request.current} value={amount} onChange={e=>setAmount(e.target.value)} placeholder="50,00"/></label><Button className="w-full" disabled={busy||!canRecharge||!summary.enabled||summary.held||cents<200||cents>500000} onClick={()=>void submit()}>{busy?"Gerando Pix...":"Gerar Pix de recarga"}</Button></div>}
  </DialogContent></Dialog>
 </>;
}
