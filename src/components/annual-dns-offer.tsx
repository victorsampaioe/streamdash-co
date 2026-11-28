import {useRef,useState} from "react";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {supabase} from "@/integrations/supabase/client";
import {Card} from "@/components/ui/card";
import {Button} from "@/components/ui/button";
import {STREAM_MONITOR_SUPPORT_TELEGRAM} from "@/components/subscription/new-user-telegram-support";
const BASE="https://pagamentos.streammonitor.site";
const APPS=[["BIGPLAY","bigplay"],["FOX PLAYER","fox-player"],["PLAYSIM PRO","playsim-pro"],["FUSION PRO PLAYER","fusion-pro-player"],["MAX PRO","max-pro"],["MAISTV","maistv"],["LUMA PLAY","luma-play"],["MUV PLAYER","muv-player"],["BOX PLAYER PRO","box-player-pro"],["REDCINE","redcine"],["FUN PLAY PRO","fun-play-pro"],["FOCO XPLAY PRO","foco-xplay-pro"],["ASSIST PRO","assist-pro"],["IBO SMARTERS PLAYER","ibo-smarters-player"]] as const;
// Existing exact-name catalog assets. Fall back to a readable label if unavailable.
const LOGOS:Record<string,string>={"BIGPLAY":"https://eelbsrenwvjazertgdok.supabase.co/storage/v1/object/public/ativeapp/app-detailsa5df8119-538f-404c-a9e3-02974aa904ae_app_1795609344588.jpg","FOX PLAYER":"https://eelbsrenwvjazertgdok.supabase.co/storage/v1/object/public/ativeapp/app-details29e47072-3b00-4afb-826e-256eefcf1a0f_app_1795211718594.jpg","PLAYSIM PRO":"https://eelbsrenwvjazertgdok.supabase.co/storage/v1/object/public/ativeapp/app-detailsfeaf4a39-2398-4fb8-a23b-257ac6f60180_app_1795609118060.jpg","FUSION PRO PLAYER":"https://eelbsrenwvjazertgdok.supabase.co/storage/v1/object/public/ativeapp/app-details9d778b61-e693-4541-b0ac-8bc6841b1c2a_app_1795619792537.jpg","MAX PRO":"https://eelbsrenwvjazertgdok.supabase.co/storage/v1/object/public/ativeapp/app-details4a066778-d849-4151-a398-93acb7fdeb9d_app_1792699535663.jpg","MAISTV":"https://eelbsrenwvjazertgdok.supabase.co/storage/v1/object/public/ativeapp/app-details11d28ce2-7cf2-445a-89d1-ef1a22ec018b_app_1795471001687.jpg","LUMA PLAY":"https://eelbsrenwvjazertgdok.supabase.co/storage/v1/object/public/ativeapp/app-details213346df-043e-4040-b1e8-747f5ccf8ffd_app_1794665158448.jpg","MUV PLAYER":"https://eelbsrenwvjazertgdok.supabase.co/storage/v1/object/public/ativeapp/app-detailsfb898b5c-43b6-4a06-bbf7-f4782542f40e_app_1794756843924.jpg","BOX PLAYER PRO":"https://eelbsrenwvjazertgdok.supabase.co/storage/v1/object/public/ativeapp/app-details8e17ef92-aff0-42be-b584-1e0f32a1bc0d_app_1794856931946.jpg","REDCINE":"https://eelbsrenwvjazertgdok.supabase.co/storage/v1/object/public/ativeapp/app-detailse73a50fb-817c-4fc3-a31c-09c7ddf4f0fe_app_1795010978454.jpg","FUN PLAY PRO":"https://eelbsrenwvjazertgdok.supabase.co/storage/v1/object/public/ativeapp/app-detailsbcfb2f84-9d6f-4f2e-b078-f8c4b5ff0415_app_1795011476513.jpg","FOCO XPLAY PRO":"https://eelbsrenwvjazertgdok.supabase.co/storage/v1/object/public/ativeapp/app-detailsfbac6e46-0566-47e6-9c40-15f1e6899822_app_1795011548906.jpg","ASSIST PRO":"https://eelbsrenwvjazertgdok.supabase.co/storage/v1/object/public/ativeapp/app-detailsee2813ca-0604-4022-b990-c828d12def07_app_1794852597910.jpg","IBO SMARTERS PLAYER":"https://eelbsrenwvjazertgdok.supabase.co/storage/v1/object/public/ativeapp/app-detailse2db1ae8-85f6-42a4-a4a9-b909dcbc400d_app_1790726906846.jpg"};
function AnnualAppTile({name}:{name:string}){
 const [missing,setMissing]=useState(false);
 return <div className="flex min-w-0 flex-col items-center gap-2 rounded-xl border border-white/10 bg-black/25 p-3 text-center">
  {!missing&&<img src={LOGOS[name]} alt={name} className="aspect-[4/3] w-full rounded-lg object-contain" loading="lazy" onError={()=>setMissing(true)}/>}
  <p className="flex min-h-10 items-center justify-center text-xs font-bold text-white">{name}</p>
 </div>;
}
type Order={orderId:string;amountCents:number;monthlyPerActiveCents:number;status:string;createdAt:number;paidAt:number|null;pix?:string|null;qrImage?:string|null;expiresAt?:string|null};
type Ready={ready:boolean;entitled:boolean;amountCents:number;monthlyPerActiveCents:number};
async function api<T>(path:string,body?:unknown):Promise<T>{
 const {data:{session}}=await supabase.auth.getSession();const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
 if(!session?.access_token||!key)throw Error("Entre na sua conta.");
 const res=await fetch(BASE+"/v1/annual/"+path,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+session.access_token,"x-sm-public-key":key,...(body?{"content-type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:"no-store",signal:AbortSignal.timeout(25000)});
 const data=await res.json().catch(()=>null);if(!res.ok)throw Error(data?.error||"Não foi possível consultar a compra.");return data;
}
const labels:Record<string,string>={creating:"Preparando pedido",awaiting_payment:"Aguardando pagamento",paid:"Pago · solicitar DNS ao suporte",needs_review:"Em conferência",cancelled:"Cancelado",refunded:"Estornado"};
export function AnnualDnsOffer(){
 const cache=useQueryClient();const requestId=useRef<string|null>(null);
 const [ack,setAck]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[selected,setSelected]=useState("");
 const ready=useQuery({queryKey:["annual-dns-ready"],queryFn:()=>api<Ready>("ready"),retry:false,staleTime:15000});
 const history=useQuery({queryKey:["annual-dns-orders"],queryFn:()=>api<{items:Order[]}>("orders"),retry:false,enabled:ready.isSuccess});
 const detail=useQuery({queryKey:["annual-dns-status",selected],queryFn:()=>api<Order>("status?orderId="+encodeURIComponent(selected)),enabled:!!selected,refetchInterval:q=>q.state.data?.status==="awaiting_payment"?15000:false,retry:1});
 const open=history.data?.items.find(o=>["creating","awaiting_payment","needs_review"].includes(o.status));
 const order=detail.data;
 async function buy(){
  if(!ready.data?.ready||!ack||busy||open||!history.isSuccess)return;
  setBusy(true);setMessage("");requestId.current??=crypto.randomUUID();
  try{const o=await api<Order>("create",{requestId:requestId.current,acknowledged:true});setSelected(o.orderId);requestId.current=null;setAck(false);}
  catch(e){setMessage(e instanceof Error?e.message:"Confira seus pedidos antes de tentar novamente.");}
  finally{setBusy(false);await cache.invalidateQueries({queryKey:["annual-dns-orders"]});}
 }
 return <Card className="space-y-5 overflow-hidden border-cyan-400/30 bg-gradient-to-br from-slate-950 via-blue-950/50 to-slate-950 p-5 text-white sm:p-7">
  <div><p className="text-xs font-bold uppercase tracking-widest text-cyan-300">Novidade · exclusivo para assinantes ativos</p><h2 className="mt-2 text-2xl font-black">Ativação anual de aplicativos</h2><p className="mt-2 text-sm text-blue-100/80">14 reprodutores de mídia, uma DNS e o mesmo código de ativação.</p></div>
  <div className="grid gap-3 sm:grid-cols-2"><div className="rounded-xl border border-cyan-400/30 bg-cyan-500/10 p-4"><p className="text-xs text-cyan-200">Licença anual por DNS</p><p className="text-3xl font-black">R$ 150,00</p><p className="text-xs">Pagamento via Pix Asaas</p></div><div className="rounded-xl border border-violet-400/30 bg-violet-500/10 p-4"><p className="text-xs text-violet-200">Por cliente ativo, por mês</p><p className="text-3xl font-black">R$ 2,00</p><p className="text-xs">Custo mensal adicional; não incluído no Pix anual.</p></div></div>
  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{APPS.map(([name,slug])=><AnnualAppTile key={slug} name={name}/>)}</div>
  <div className="rounded-xl border border-blue-400/20 p-4 text-sm">Após confirmar o pagamento, fale com o suporte oficial pelo Telegram para solicitar sua DNS e receber as instruções de utilização. Não há entrega automática da DNS nesta compra.</div>
  {ready.data?.ready?<div className="space-y-3"><label className="flex items-start gap-3 text-sm"><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)} className="mt-1"/><span>Confirmo o pagamento de R$ 150,00 por uma DNS por ano e estou ciente da cobrança adicional de R$ 2,00 mensais por cliente ativo.</span></label><Button className="w-full" disabled={!ack||busy||!!open||!history.isSuccess} onClick={()=>void buy()}>{busy?"Gerando Pix…":"Comprar licença anual · R$ 150,00"}</Button>{open&&<Button className="w-full" variant="outline" onClick={()=>setSelected(open.orderId)}>Acompanhar pedido em andamento</Button>}</div>:<p className="text-sm text-amber-200">{ready.data?.entitled===false?"Disponível somente para assinantes ativos.":"Compras em preparação."}</p>}
  {message&&<p role="alert" className="text-sm text-amber-200">{message}</p>}
  {order&&<div className="space-y-3 rounded-xl border border-white/20 p-4"><p className="font-bold">{labels[order.status]||order.status}</p><p className="break-all text-xs">Pedido: {order.orderId}</p>
   {order.status==="awaiting_payment"&&<>{order.qrImage&&<img alt="QR Code Pix da licença anual" src={"data:image/png;base64,"+order.qrImage} className="mx-auto h-48 w-48 bg-white p-2"/>}{order.pix&&<><textarea readOnly value={order.pix} className="w-full rounded bg-black/25 p-2 text-xs"/><Button className="w-full" onClick={()=>void navigator.clipboard.writeText(order.pix!).then(()=>setMessage("Pix copiado.")).catch(()=>setMessage("Copie o código manualmente."))}>Copiar Pix</Button></>}<p className="text-xs">A confirmação é consultada automaticamente. Não gere outro pagamento para este pedido.</p></>}
   {order.status==="paid"&&<><p className="text-emerald-300 font-bold">Pagamento confirmado!</p><p className="text-sm">Entre no suporte oficial e informe o número deste pedido para receber as instruções de como solicitar a DNS.</p><a className="block rounded-lg bg-blue-600 p-3 text-center text-sm font-bold" href={STREAM_MONITOR_SUPPORT_TELEGRAM} target="_blank" rel="noopener noreferrer">Solicitar DNS pelo Telegram</a></>}
   {order.status==="needs_review"&&<p className="text-amber-200 text-sm">Pedido em conferência. Não pague novamente. Entre em contato com o suporte.</p>}
   <Button variant="outline" disabled={detail.isFetching} onClick={()=>{void detail.refetch();void history.refetch();}}>Atualizar status</Button>
  </div>}
  {!!history.data?.items.length&&<div className="space-y-2"><p className="text-sm font-bold">Meus pedidos anuais</p>{history.data.items.map(o=><button type="button" key={o.orderId} onClick={()=>setSelected(o.orderId)} className="flex w-full items-center justify-between gap-2 rounded-lg border border-white/10 p-3 text-left text-xs"><span>{new Date(o.createdAt).toLocaleDateString("pt-BR")} · {labels[o.status]||o.status}</span><span>Ver pedido</span></button>)}</div>}
 </Card>;
}
