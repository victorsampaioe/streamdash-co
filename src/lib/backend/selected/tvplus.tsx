import {useQuery,useQueryClient} from "@tanstack/react-query";
import {useState,useRef} from "react";
import {QrCode,ShieldCheck,KeyRound,Copy,RefreshCw,AlertCircle,CheckCircle2,LockKeyhole} from "lucide-react";
import {supabase} from "@/integrations/supabase/client";
import {Button} from "@/components/ui/button";
import {Card} from "@/components/ui/card";


const API="https://pagamentos.streammonitor.site";
type Ready={ready:boolean;limit:number;remaining:number;priceCents:number|null;
  periodIndex:number|null;label:string;message:string};
type Order={orderId:string;status:string;amountCents:number;periodIndex:number;
  day:string;createdAt:number;paid:boolean;delivered:boolean;pix:string|null;
  qrImage:string|null;code:string|null;expiresAt:string|null};
type Previous={orderId:string;status:string;amountCents:number;periodIndex:number;createdAt:number};
async function request<T>(path:string,body?:unknown):Promise<T>{
  const {data:{session},error}=await supabase.auth.getSession();
  const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if(error||!session?.access_token||!key)throw Error("Entre na sua conta para continuar.");
  const r=await fetch(API+path,{
    method:body?"POST":"GET",
    headers:{Authorization:"Bearer "+session.access_token,
      "x-sm-public-key":key,Accept:"application/json",...(body?{"Content-Type":"application/json"}:{})},
    ...(body?{body:JSON.stringify(body)}:{}),
    cache:"no-store",signal:AbortSignal.timeout(18000)
  });
  const data=await r.json().catch(()=>null);
  if(!r.ok)throw Error(String(data?.error||"O pedido não pôde ser concluído. Consulte o histórico."));
  return data as T;
}
const money=(cents:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(cents/100);
const states:Record<string,string>={
  reserved:"Pedido reservado",creating_customer:"Preparando Pix",
  creating_payment:"Emitindo Pix",awaiting_payment:"Aguardando pagamento",
  paid:"Pix confirmado, preparando código",fulfilling:"Gerando seu código",
  delivered:"Código disponível",needs_review:"Pedido em conferência",
  cancelled:"Cancelado",refunded:"Pagamento devolvido"
};
export default function TVPlusExpressStore(){
  const cache=useQueryClient(),requestId=useRef<string|null>(null);
  const [ack,setAck]=useState(false);
  const [sending,setSending]=useState(false),[selected,setSelected]=useState<string>("");
  const [feedback,setFeedback]=useState("");
  const ready=useQuery({queryKey:["tvplus-ready"],queryFn:()=>request<Ready>("/v1/tvplus/ready"),
    staleTime:15_000,refetchInterval:30_000,refetchOnWindowFocus:true,retry:1});
  const giftPromo=useQuery({queryKey:["smartone-gift-promo"],queryFn:()=>request<{active:boolean;remaining:number;gift:{status:string;code:string|null}|null}>("/v1/tvplus/smartone-gift"),refetchInterval:15000,staleTime:5000,retry:false});
  const orders=useQuery({queryKey:["tvplus-orders"],queryFn:()=>request<{items:Previous[]}>("/v1/tvplus/orders"),
    staleTime:30_000,refetchInterval:45_000,refetchOnWindowFocus:false});
  const detail=useQuery({queryKey:["tvplus-status",selected],
    queryFn:()=>request<Order>("/v1/tvplus/status?orderId="+encodeURIComponent(selected)),
    enabled:!!selected,refetchInterval:q=>{
      const status=q.state.data?.status;
      return status&&["delivered","needs_review","refunded","cancelled"].includes(status)?false:12_000;
    },refetchOnWindowFocus:false,retry:1});
  const checkoutReady=ready.isSuccess && !ready.isError && ready.data?.ready === true;
  const openOrder=orders.data?.items.some(x=>
    ["reserved","creating_customer","creating_payment","awaiting_payment","paid","fulfilling","needs_review"].includes(x.status));
  async function buy(){
    if(!checkoutReady||sending||openOrder)return;
    if(!ack){setFeedback("Confirme as condições da compra.");return;}
    setSending(true);setFeedback("");
    requestId.current??=crypto.randomUUID();
    try{
      const order=await request<Order>("/v1/tvplus/create",{
        requestId:requestId.current,acknowledged:true
      });
      setSelected(order.orderId);
      setFeedback("Pix preparado. Confira os dados e efetue o pagamento pelo seu banco.");
      await cache.invalidateQueries({queryKey:["tvplus-orders"]});
      await cache.invalidateQueries({queryKey:["tvplus-ready"]});
    }catch(e){setFeedback(e instanceof Error?e.message:"Não foi possível iniciar a compra. Verifique seu histórico antes de tentar novamente.");}
    finally{setSending(false);void cache.invalidateQueries({queryKey:["tvplus-ready"]});}
  }
  async function copy(value:string){
    try{await navigator.clipboard.writeText(value);setFeedback("Copiado com sucesso.");}
    catch{setFeedback("Não foi possível copiar automaticamente. Selecione o texto.");}
  }
  const order=detail.data;
  return <div className="mx-auto max-w-5xl space-y-6">
    <header className="rounded-3xl border border-blue-500/25 bg-gradient-to-br from-[#08142c] via-[#112854] to-[#081328] p-6 text-white shadow-lg sm:p-9">
      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-blue-300">
        <KeyRound size={17}/> Stream Monitor · Códigos Digitais
      </p>
      <h1 className="mt-3 text-3xl font-black sm:text-4xl">TV+ Express</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300">
        1 código de 16 dígitos por compra. A liberação ocorre somente após a confirmação
        do Pix e a geração pelo fornecedor. A validade começa no resgate do código.
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        <span className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs">
          <QrCode size={15}/> Pagamento Pix
        </span>
        <span className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs">
          <KeyRound size={15}/> Código individual
        </span>
        <span className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs">
          <ShieldCheck size={15}/> Até 10 compras por dia
        </span>
      </div>
    </header>
    {giftPromo.data?.gift&&<Card className="space-y-3 border-emerald-400/40 bg-emerald-500/10 p-5"><p className="text-xs font-bold uppercase text-emerald-400">Brinde SmartOne IPTV · 30 dias · R$ 0,00</p><h2 className="font-bold text-xl">Seu código TV+ Express grátis</h2>{giftPromo.data.gift.status==="delivered"&&giftPromo.data.gift.code?<><p className="font-mono text-lg break-all select-all">{giftPromo.data.gift.code}</p><Button onClick={()=>void copy(giftPromo.data!.gift!.code!)}><Copy size={16}/> Copiar código</Button></>:<p className="text-sm text-muted-foreground">{giftPromo.data.gift.status==="needs_review"?"Brinde em conferência. Entre em contato com o suporte.":giftPromo.data.gift.status==="delivered"?"Não foi possível exibir seu código. Entre em contato com o suporte.":"Brinde garantido! Aguardando geração do código pelo fornecedor."}</p>}</Card>}
    <div className="grid gap-5 lg:grid-cols-[1fr_.85fr]">
      <Card className="space-y-4 p-5 sm:p-6">
        <h2 className="text-xl font-bold">Comprar código</h2>
        {ready.isLoading&&<p className="text-sm text-muted-foreground">Consultando disponibilidade...</p>}

        {ready.data?.priceCents!=null&&<div className="space-y-1 text-sm">
          <p className="text-xs font-semibold uppercase tracking-widest text-blue-400">Preço por código · 30 dias</p>
          <p className="text-2xl font-black">{money(ready.data.priceCents)}</p>
          {ready.data.ready&&<p className="text-muted-foreground">
            {ready.data.remaining} de {ready.data.limit} compras restantes hoje (Brasília)
          </p>}
        </div>}
        {!ready.isLoading&&!checkoutReady&&<div role="status" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
          <p className="flex items-center gap-2 font-semibold text-blue-300">
            <LockKeyhole size={18}/> Pagamentos em manutenção — voltamos já!
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            A emissão de novos Pix está temporariamente indisponível. As compras serão liberadas automaticamente quando o serviço normalizar. Consulte seus pedidos anteriores no histórico.
          </p>
        </div>}
        {checkoutReady&&ready.data&&<div className="space-y-3">
          <div className="rounded-xl border border-blue-500/25 bg-blue-500/5 p-3 text-sm">
            <p className="font-semibold">Compra vinculada à sua conta</p>
            <p className="mt-1 text-xs text-muted-foreground">Não é necessário informar nome, e-mail ou CPF. Gere o Pix e pague pelo seu banco.</p>
          </div>
          <label className="flex items-start gap-2 text-xs text-muted-foreground">
            <input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)} className="mt-1"/>
            Confirmo que escolhi o produto correto, compreendo que cada Pix corresponde
            a um único código, e que o tempo de entrega depende da confirmação do pagamento.
          </label>
          {openOrder&&<p role="status" className="text-xs text-amber-400">
            Você tem uma compra em andamento ou em análise. Consulte o histórico
            antes de emitir outra cobrança.
          </p>}
          <Button className="w-full" onClick={()=>void buy()}
            disabled={sending||openOrder||!ack||ready.data.remaining===0}>
            {sending?"Preparando Pix...":"Gerar Pix para 1 código"}
          </Button>
        </div>}
        {feedback&&<p role="status" className="rounded-xl border p-3 text-sm">{feedback}</p>}
      </Card>
      <Card className="space-y-4 p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-bold">Minha compra</h2>
          {selected&&<Button size="sm" variant="outline"
            onClick={()=>void detail.refetch()} disabled={detail.isFetching}>
            <RefreshCw size={15} className="mr-1.5"/>Atualizar
          </Button>}
        </div>
        {!selected&&<p className="text-sm text-muted-foreground">
          Selecione um pedido no histórico para acompanhar Pix, confirmação e entrega do código.
        </p>}
        {detail.isLoading&&<p>Verificando pedido...</p>}
        {detail.isError&&<p className="text-sm text-amber-400">
          Não foi possível conferir o pedido. Tente novamente.
        </p>}
        {order&&<div className="space-y-3">
          <p className="text-sm font-semibold">{states[order.status]||"Em processamento"}</p>
          <p className="text-sm">Valor: <strong>{money(order.amountCents)}</strong></p>
          {order.status==="awaiting_payment"&&<>
            {order.qrImage&&<img alt="QR Code Pix deste pedido" className="mx-auto h-48 w-48 rounded-xl bg-white p-2"
              src={"data:image/png;base64,"+order.qrImage}/>}
            {order.pix&&<div className="space-y-2">
              <textarea readOnly aria-label="Pix copia e cola" value={order.pix}
                className="h-24 w-full rounded-xl border bg-background p-3 text-xs"/>
              <Button onClick={()=>void copy(order.pix!)} variant="outline" className="w-full">
                <Copy size={16} className="mr-2"/>Copiar Pix
              </Button>
            </div>}
            <p className="text-xs text-muted-foreground">Não é necessário enviar comprovante.
              O sistema consulta a confirmação diretamente no Mercado Pago.</p>
          </>}
          {order.delivered&&order.code&&<div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4">
            <p className="flex items-center gap-2 text-sm font-bold text-emerald-400">
              <CheckCircle2 size={17}/> Código liberado
            </p>
            <p className="my-3 break-all text-center font-mono text-2xl font-black tracking-wider">{order.code}</p>
            <Button onClick={()=>void copy(order.code!)} className="w-full"><Copy size={16} className="mr-2"/>Copiar código</Button>
            <p className="mt-3 text-xs text-muted-foreground">Guarde o código em local seguro e resgate no aplicativo.</p>
          </div>}
          {order.status==="needs_review"&&<p className="flex items-start gap-2 text-sm text-amber-400">
            <AlertCircle size={16}/> Há uma conferência pendente. Não repita o Pix; entre em contato com o suporte.</p>}
        </div>}
      </Card>
    </div>
    <Card className="border border-blue-500/25 bg-blue-500/5 p-5 sm:p-6">
      <p className="text-xs font-bold uppercase tracking-widest text-blue-400">Próxima novidade</p>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold">UniTV — R$ 10,00</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Ativação de códigos em preparação. Avisaremos quando estiver disponível para compra.
          </p>
        </div>
        <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-xs font-semibold text-blue-400">
          Em breve
        </span>
      </div>
    </Card>
    <Card className="space-y-3 p-5 sm:p-6">
      <h2 className="text-lg font-bold">Meus pedidos</h2>
      {orders.isLoading&&<p className="text-sm text-muted-foreground">Carregando histórico...</p>}
      {orders.isError&&<p className="text-sm text-amber-400">Histórico temporariamente indisponível.</p>}
      {!orders.data?.items?.length&&!orders.isLoading&&<p className="text-sm text-muted-foreground">Nenhum pedido ainda.</p>}
      {orders.data?.items.map(item=><button key={item.orderId} type="button"
        onClick={()=>setSelected(item.orderId)}
        className={"flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border p-3 text-left hover:bg-blue-500/10 "+
          (selected===item.orderId?"border-blue-500/50":"border-border")}>
        <span><span className="block text-sm font-semibold">{states[item.status]||"Em análise"}</span>
          <span className="text-xs text-muted-foreground">{new Date(item.createdAt).toLocaleString("pt-BR")}</span></span>
        <span className="text-sm font-bold">{money(item.amountCents)}</span>
      </button>)}
    </Card>
    <p className="text-xs text-muted-foreground">
      O Stream Monitor comercializa apenas códigos cuja revenda esteja autorizada pelo fornecedor.
      Conteúdos e direitos de transmissão dependem do licenciamento do serviço.
    </p>
  </div>;
}
