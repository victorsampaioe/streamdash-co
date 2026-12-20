import {ActivationQuickChat,MacPhotoButton} from "@/components/activation-quick-chat";
import { Link,useNavigate,useSearch,useRouteContext } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {activationReceiptText,activationRequestedLabel,activationExpiryLabel} from "@/lib/activation-receipt";
import {
  Smartphone, Search, ShieldCheck, Clock3, ArrowRight, AlertTriangle,
  CheckCircle2, RefreshCw, History, CreditCard, Tv2, LockKeyhole, Zap, TrendingUp, Sparkles, Layers3, X, Copy
} from "lucide-react";
import { toast } from "sonner";
import {ActivationWallet,walletMoney,type WalletSummary,type WalletTopup} from "@/components/activation-wallet";
import { NewUserTelegramSupport } from "@/components/subscription/new-user-telegram-support";
type ActivationAccess = {allowed:boolean;kind:"paid"|"trial"|"trial_limit"|"inactive"|"email_unconfirmed"|"verification_required";expiresAt:string|null;serverTime:string;trialLimit?:number;trialUsed?:number;trialRemaining?:number};
import { activationIdentifierKind, isNormalizedActivationIdentifier, IBO_PLAYER_APP_ID, normalizeActivationIdentifier, normalizeIboMac } from "@/lib/activation-identifier";
import { activationAppPasswordSchema, validActivationAccountFields } from "@/lib/activation-account-fields";


const API = "https://streammonitor-app-activations.victorsampaio133.workers.dev";
const PAYMENTS_API = "https://pagamentos.streammonitor.site";
type CatalogApp = { id: string; name: string; module: string | null; logoUrl: string | null; priceCents: number | null; activationCount?: number };
type Catalog = { items: CatalogApp[]; configured: boolean; live: boolean; canary?: boolean; supplierUnavailable?: boolean };
type Item = { id: string; appName: string; mac: string; status: string; createdAt: number; providerId: string | null; expiresAt: string | null };
type PixOrder = {orderId:string;appId:string;mac:string;amountCents:number;status:string;supplierState?:string;paymentMethod?:"pix"|"wallet";cancelPending?:boolean;pix?:string|null;qrImage?:string|null;expiresAt?:string|null};
const money = (cents: number | null) => cents != null && cents > 0
  ? (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
  : "Preço em configuração";
const macFormat = (value: string, appId?:string) => {
  if(appId===IBO_PLAYER_APP_ID){const raw=value.replace(/[^A-Za-z0-9]/g,"").slice(0,12);return normalizeIboMac(raw)??(raw.match(/.{1,2}/g)||[]).join(":");}
  const hex = value.toUpperCase().replace(/[^0-9A-F]/g, "").slice(0, 12);
  return (hex.match(/.{1,2}/g) || []).join(":");
};
const idLabel = (value: string) => value.includes("@") ? "Gmail" : "MAC";
class ActivationRequestError extends Error { constructor(message:string,public conflictOrderId?:string){super(message);} }
async function edge<T>(path: string, init?: RequestInit, base = API): Promise<T> {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error || !session?.access_token) throw new Error("Entre na sua conta para continuar.");
  const publicKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!publicKey) throw new Error("Sessão do site indisponível.");
  const response = await fetch(base + path, {
    ...init,
    headers: {
      "Authorization": "Bearer " + session.access_token,
      "x-sm-public-key": publicKey,
      ...(init?.body ? { "content-type": "application/json" } : {}),
    },
    cache: "no-store",
  });
  const json = await response.json().catch(() => null);
  if (!response.ok) throw new ActivationRequestError(json?.error || "Não foi possível acessar as ativações.",typeof json?.conflictOrderId==="string"?json.conflictOrderId:undefined);
  return json as T;
}
function statusLabel(status: string) {
  return ({
    awaiting_payment: "Aguardando pagamento", paid_pending_activation: "Pagamento confirmado",
    submitting: "Em processamento", submitted: "Aguardando ativação",
    activated: "Ativado", incorrect: "Dados incorretos",
    failed: "Falha", needs_review: "Em análise", refunded: "Estornado",
    cancelled: "Cancelado",
  } as Record<string, string>)[status] || "Em análise";
}
function PixLiveProgress({order, refreshing, hasError}: {
  order: PixOrder; refreshing: boolean; hasError: boolean;
}) {
  if(order.status==="refunded"&&order.paymentMethod==="wallet")return <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-4 text-sm"><p className="font-bold text-emerald-400">Saldo devolvido à carteira</p><p className="mt-1">O fornecedor confirmou dados incorretos. {money(order.amountCents)} retornaram ao seu saldo uma única vez. Confira os dados e faça uma nova ativação.</p></div>;
  const review = ["needs_review", "incorrect", "failed"].includes(order.status);
  const finished = ["activated", "refunded", "cancelled"].includes(order.status);
  const activated = order.status === "activated";
  const supplierAccepted = activated || order.status === "submitted";
  const paid = supplierAccepted || order.status === "paid_pending_activation";
  const phase = activated ? 3 : supplierAccepted ? 2 : paid ? 1 : 0;
  const steps = [
    { title: order.paymentMethod==="wallet"?"Pagamento com saldo":"Pix gerado", detail: "Pedido registrado com segurança" },
    { title: paid ? "Pagamento confirmado" : "Aguardando pagamento", detail: order.paymentMethod==="wallet"?"Débito confirmado no extrato da carteira":paid ? "O Mercado Pago confirmou o pagamento" : "Confirmação automática do Mercado Pago" },
    { title: supplierAccepted ? "Solicitação enviada" : "Aguardando envio para ativação", detail: supplierAccepted ? "Fornecedor recebeu seu pedido" : "Enviado somente após confirmar o pagamento" },
    { title: activated ? "Aplicativo ativado!" : "Aguardando ativação", detail: activated ? "Licença confirmada pelo fornecedor" : "Consultando o resultado da licença" },
  ];
  return <div className="rounded-2xl border border-blue-400/20 bg-slate-950/30 p-4">
    <div className="flex items-center justify-between gap-3">
      <p className="text-sm font-extrabold">Acompanhamento automático</p>
      {activated ? <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-500"><CheckCircle2 size={15}/> Ativado</span>
      : finished ? <span className="text-xs font-semibold text-amber-500">{statusLabel(order.status)}</span>
      : <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-blue-400">
          <span className="h-2 w-2 rounded-full bg-blue-400 motion-safe:animate-pulse"/>
          {refreshing ? "Conferindo..." : "Atualização automática"}
        </span>}
    </div>
    {review ? <div role="status" className="mt-3 rounded-lg border border-amber-400/30 bg-amber-400/10 p-3 text-xs text-amber-500">
      <span className="font-bold">Pedido em análise.</span> O resultado precisa de conferência. Não gere outro Pix nem solicite outra ativação para o mesmo MAC.
    </div> : null}
    <div className="mt-4 space-y-3" aria-label="Etapas da ativação">
      {steps.map((step, index) => {
        const done = !review && (index === 0 || index <= phase);
        const active = !review && !finished && index === phase + 1;
        return <div key={index} className="flex items-start gap-3">
          <div className={"flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors " +
            (done ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-500"
              : active ? "border-blue-400/40 bg-blue-400/15 text-blue-400"
              : "border-border/70 bg-muted/30 text-muted-foreground")}>
            {done ? <CheckCircle2 size={17}/> : active
              ? <RefreshCw size={16} className="motion-safe:animate-spin"/>
              : <Clock3 size={16}/>}
          </div>
          <div className="min-w-0 pt-0.5">
            <p className={"text-xs font-bold " + (done ? "text-emerald-500" : active ? "text-foreground" : "text-muted-foreground")}>{step.title}</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{step.detail}</p>
          </div>
        </div>;
      })}
    </div>
    {activated && <div role="status" className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm font-bold text-emerald-500">
      <CheckCircle2 size={17} className="mr-1.5 inline"/> Sua licença foi confirmada como ativada.
    </div>}
    {hasError && !activated && <p role="status" className="mt-3 text-xs text-amber-500">
      A consulta automática falhou agora. O pedido continua salvo e a próxima consulta tentará novamente.
    </p>}
    <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
      A tela consulta o pedido automaticamente enquanto estiver aberta. Você não precisa atualizar a página, pagar de novo ou reenviar o MAC.
    </p>
  </div>;
}
export default function AppActivationPage() {
  const cache = useQueryClient();
  const {user}=useRouteContext({from:"/_authenticated"});
  const walletQuery=useQuery({queryKey:["activation-wallet",user.id],queryFn:()=>edge<WalletSummary>("/v1/wallet/summary",undefined,PAYMENTS_API),staleTime:0,refetchInterval:15000,retry:false});
  const wallet=walletQuery.data;
  const [walletOpen,setWalletOpen]=useState(false);
  const checkoutInFlight=useRef(false);
  const paymentAttempt=useRef<"wallet"|"pix"|null>(null);
  const entitlement = useQuery({
    queryKey:["activation-tool-access"],
    queryFn:()=>edge<ActivationAccess>("/v1/pix/access",undefined,PAYMENTS_API),
    staleTime:15_000,
    refetchInterval:30_000,
    refetchOnWindowFocus:true,
    retry:1,
  });
  const [clock,setClock]=useState(Date.now());
  useEffect(()=>{const timer=setInterval(()=>setClock(Date.now()),1000);return ()=>clearInterval(timer);},[]);
  const access=entitlement.data;
  const offset=access?.serverTime?Date.parse(access.serverTime)-entitlement.dataUpdatedAt:0;
  const remaining=access?.kind==="trial"&&access.expiresAt?Math.max(0,Date.parse(access.expiresAt)-(clock+offset)):0;
  const trialActive=access?.kind==="trial"&&access.allowed&&remaining>0&&(access.trialRemaining??0)>0;
  const canActivate=access?.allowed===true&&(access.kind==="paid"||trialActive);
  const countdown=[Math.floor(remaining/3600000),Math.floor(remaining/60000)%60,Math.floor(remaining/1000)%60].map(v=>String(v).padStart(2,"0")).join(":");
  const [tab, setTab] = useState<"catalogo" | "historico">("catalogo");
  const [receipt,setReceipt]=useState<Item|null>(null);
  const receiptRef=useRef<HTMLTextAreaElement|null>(null);
  const receiptText=receipt?activationReceiptText(receipt):null;
  async function copyReceipt(){
    if(!receiptText)return;
    try{await navigator.clipboard.writeText(receiptText);toast.success("Texto copiado com sucesso!");}
    catch{receiptRef.current?.focus();receiptRef.current?.select();toast.info("Selecione e copie o texto para enviar ao cliente.");}
  }
  const navigate=useNavigate();
  const selectedApp=useSearch({from:"/_authenticated/app/ativacao-aplicativos"}).app;
  const [search, setSearch] = useState(selectedApp??"");
  const [selected, setSelected] = useState<CatalogApp | null>(null);
  const [mac, setMac] = useState("");
  // CLOUDDY needs its app account password, kept only in this form's transient state.
  const [appPassword, setAppPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [ack, setAck] = useState(false);
  const [sending, setSending] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const activationIdentifierRef = useRef<HTMLInputElement>(null);
  const activationPasswordRef = useRef<HTMLInputElement>(null);
  const reviewFooterRef = useRef<HTMLDivElement>(null);
  const [purchaseId,setPurchaseId]=useState("");
  const [pixOrder,setPixOrder]=useState<PixOrder|null>(null);
  const [cancelMessage,setCancelMessage]=useState("");
  const lastNotifiedStatus = useRef("");
  const orderId = pixOrder?.orderId ?? "";
  useEffect(() => {
    setAppPassword("");
    setShowPassword(false);
    setReviewError("");
  }, [selected?.id, orderId]);
  useEffect(() => {
    if (reviewing && !pixOrder) reviewFooterRef.current?.scrollIntoView({block:"end", behavior:"smooth"});
  }, [reviewing, orderId]);
  function closeActivation() {
    setAppPassword("");setShowPassword(false);setSelected(null);setReviewing(false);setReviewError("");setAck(false);
  }
  const {data: livePixStatus, isFetching: checkingPix, isError: pixPollingError, refetch: refetchPixStatus} = useQuery({
    queryKey: ["activation-pix-auto-status", orderId],
    queryFn: () => edge<PixOrder>("/v1/pix/status?orderId=" + encodeURIComponent(orderId), undefined, PAYMENTS_API),
    enabled: Boolean(selected && orderId),
    staleTime: 0,
    retry: false,
    refetchOnWindowFocus: true,
    refetchIntervalInBackground: false,
    refetchInterval: (query) => {
      const data = query.state.data;
      const status = data?.status ?? pixOrder?.status;
      if (["activated", "refunded", "cancelled", "incorrect", "failed"].includes(status ?? "")) return false;
      if (status === "needs_review") return 30_000;
      return ["submitted", "paid_pending_activation"].includes(status ?? "") ? 12_000 : 10_000;
    },
  });
  useEffect(() => {
    if (!livePixStatus || !orderId || livePixStatus.orderId !== orderId) return;
    const signature = [orderId, livePixStatus.status, livePixStatus.supplierState ?? ""].join(":");
    const previousStatus = pixOrder?.status;
    const previousSupplier = pixOrder?.supplierState;
    setPixOrder(current => {
      if (!current || current.orderId !== livePixStatus.orderId) return current;
      if (current.status === livePixStatus.status && current.supplierState === livePixStatus.supplierState && current.cancelPending===livePixStatus.cancelPending) return current;
      return {...current, ...livePixStatus, pix: livePixStatus.cancelPending?null:livePixStatus.pix ?? current.pix,
        qrImage: livePixStatus.cancelPending?null:livePixStatus.qrImage ?? current.qrImage};
    });
    if (lastNotifiedStatus.current === signature) return;
    lastNotifiedStatus.current = signature;
    if (previousStatus === livePixStatus.status && previousSupplier === livePixStatus.supplierState) return;
    if (livePixStatus.status === "activated") {
      toast.success("Aplicativo ativado! O fornecedor confirmou a licença.");
    } else if (livePixStatus.status === "submitted") {
      toast.success("Pagamento confirmado. A solicitação foi recebida pelo fornecedor.");
    } else if (livePixStatus.status === "paid_pending_activation") {
      toast.success("Pagamento confirmado! Aguardando envio ao fornecedor.");
    } else if (livePixStatus.status === "refunded" && livePixStatus.paymentMethod === "wallet") {
      toast.success("Ativação não concluída. O valor foi devolvido à sua carteira. Confira o MAC e faça um novo pedido.");
      void cache.invalidateQueries({queryKey:["activation-wallet"]});
    } else if (livePixStatus.status === "needs_review") {
      toast.warning("Pedido em análise. Não gere outro Pix para o mesmo MAC.");
    }
    void cache.invalidateQueries({queryKey: ["activation-pix-orders"]});
    void cache.invalidateQueries({queryKey: ["ativeapp-history"]});
    if (livePixStatus.status === "activated") void cache.invalidateQueries({queryKey:["ativeapp-catalog"]});
  }, [livePixStatus, orderId, pixOrder?.status, pixOrder?.supplierState, cache]);

  const { data: catalog, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["ativeapp-catalog"],
    queryFn: () => edge<Catalog>("/v1/catalog"),
    staleTime: 30_000,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    retry: 1,
  });
  const { data: history, isLoading: historyLoading } = useQuery({
    queryKey: ["ativeapp-history"],
    queryFn: () => edge<{ items: Item[] }>("/v1/history"),
    enabled: tab === "historico",
    staleTime: 30_000,
    retry: 1,
  });
  const {data:previousOrders,isLoading:ordersLoading}=useQuery({
    queryKey:["activation-pix-orders"],
    queryFn:()=>edge<{items:Array<PixOrder & {createdAt:number}>}>("/v1/pix/orders",undefined,PAYMENTS_API),
    enabled:tab==="historico",staleTime:30_000,retry:1,
  });
  const giftPromo=useQuery({queryKey:["smartone-gift-promo"],queryFn:()=>edge<{active:boolean;remaining:number;gift:{status:string}|null}>("/v1/tvplus/smartone-gift",undefined,PAYMENTS_API),refetchInterval:15000,staleTime:5000,retry:false});
  const live = !error && catalog?.live === true;
  const list = catalog?.items ?? [];
  async function readMacPhoto(file:File){
    if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>12*1024*1024)throw Error("Envie uma foto JPG, PNG ou WebP de até 12 MB.");
    const {data:{session}}=await supabase.auth.getSession();if(!session?.access_token)throw Error("Entre na conta novamente.");
    const url=URL.createObjectURL(file);
    let blob:Blob;
    try{const img=new Image();await new Promise<void>((resolve,reject)=>{img.onload=()=>resolve();img.onerror=()=>reject(Error("Imagem inválida."));img.src=url;});
      const s=Math.min(1,1800/Math.max(img.naturalWidth,img.naturalHeight)),canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(img.naturalWidth*s));canvas.height=Math.max(1,Math.round(img.naturalHeight*s));const ctx=canvas.getContext("2d");if(!ctx)throw Error("Imagem indisponível.");ctx.drawImage(img,0,0,canvas.width,canvas.height);
      blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("Não foi possível preparar a foto.")),"image/jpeg",.9));
    }finally{URL.revokeObjectURL(url);}
    const response=await fetch("https://streammonitor-whatsapp.victorsampaio133.workers.dev/v1/activation/read-mac",{method:"POST",headers:{authorization:"Bearer "+session.access_token,"x-sm-public-key":import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,"content-type":"image/jpeg"},body:blob,signal:AbortSignal.timeout(45000)});
    const result=await response.json().catch(()=>null);if(!response.ok||!normalizeIboMac(result?.mac))throw Error(result?.error||"Não consegui ler o MAC. Digite manualmente.");
    return String(result.mac);
  }
  function reviewChat(app:CatalogApp,id:string){
    if(!canActivate||!live||sending||checkoutInFlight.current||selected||pixOrder){toast.info("Conclua ou consulte o pedido anterior antes de iniciar outro.");return;}
    const latest=list.find(a=>a.id===app.id);if(!latest||!latest.priceCents||(!isNormalizedActivationIdentifier(latest.id,id)&&!(activationIdentifierKind(latest.id)==="email"&&id==="")))return;
    setSelected(latest);setMac(id);setAppPassword("");setAck(false);setReviewing(false);setPixOrder(null);setPurchaseId("");paymentAttempt.current=null;
  }
  const count = (app: CatalogApp) => Number.isSafeInteger(app.activationCount) && (app.activationCount ?? 0) > 0 ? app.activationCount! : 0;
  const popular = list.filter(a => count(a)>0 && (a.priceCents ?? 0)>0).sort((a,b)=>count(b)-count(a)||a.name.localeCompare(b.name,"pt-BR")||a.id.localeCompare(b.id)).slice(0,8);
  const popularIds = new Set(popular.map(a=>a.id));
  const term=search.trim().toLowerCase();
  const filtered = list.filter(a => [a.name,a.module??""].some(v=>v.toLowerCase().includes(term)));
  const totalCompleted = list.reduce((sum,a)=>sum+count(a),0);
  const renderApp = (app:CatalogApp, rank?:number) => <Card key={app.id} className={"sm-blue-card group relative isolate flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-gradient-to-br from-[#10223b] via-[#0b182c] to-[#08111f] p-4 text-slate-100 shadow-lg transition-colors hover:border-cyan-400/60 "+(rank!==undefined?"border-cyan-400/35":"border-blue-400/15")}>
    <div className="pointer-events-none absolute -right-16 -top-16 h-44 w-44 rounded-full bg-cyan-500/10 blur-3xl" aria-hidden="true"/>
    <div className="relative flex min-w-0 items-center gap-3">
      <div className="sm-blue-card-logo flex h-[76px] w-[76px] shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-blue-300/20 bg-[#071221] text-xl font-black shadow-[0_0_24px_rgba(56,189,248,0.10)]">
        {app.logoUrl?<img src={app.logoUrl} alt="" className="h-full w-full object-contain" loading="lazy"/>:app.name.slice(0,2)}
      </div>
      <div className="min-w-0 flex-1"><div className="mb-1.5 flex flex-wrap gap-1"><span className={"rounded-full px-2 py-0.5 text-[10px] font-bold "+(rank!==undefined?"bg-cyan-400/15 text-cyan-200":"bg-emerald-500/10 text-emerald-300")}>{rank!==undefined?"#"+rank+" · Mais ativado":"Licença de app"}</span></div><h3 className="break-words text-sm font-extrabold leading-snug">{app.name}</h3><p className="mt-1 truncate text-xs text-slate-400" title={app.module??""}>{app.module||"Reprodutor de mídia"}</p></div>
    </div>
    <div className="relative mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-blue-300/10 pt-4">
      <div><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Valor da ativação</p><p className="mt-1 text-xl font-black tracking-tight text-white">{money(app.priceCents)}</p>{rank!==undefined&&<p className="mt-1 text-[11px] text-cyan-200">{count(app)} {count(app)===1?"ativação concluída":"ativações concluídas"}</p>}</div>
      <Button type="button" disabled={!app.priceCents||entitlement.isLoading||entitlement.isError||!canActivate} className="sm-blue-cta min-h-10 flex-1 gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 font-bold text-white shadow-[0_5px_18px_rgba(37,99,235,.22)] hover:from-blue-500 hover:to-cyan-400"
        onClick={()=>{if(!canActivate){toast.info("A ativação de aplicativos é exclusiva para assinantes.");void navigate({to:"/app/subscription"});return;}setSelected(app);setMac("");setAppPassword("");setAck(false);setReviewing(false);setPixOrder(null);setPurchaseId("");paymentAttempt.current=null;}}>
        {canActivate?<Zap size={16}/>:<LockKeyhole size={16}/>}
        {canActivate?(live?"Selecionar":"Conferir MAC (prévia)"):"Ativar assinatura"}
      </Button>
    </div>
  </Card>;
  const emailApp = activationIdentifierKind(selected?.id) === "email";
  const passwordOk = !emailApp || activationAppPasswordSchema.safeParse(appPassword).success;
  const validId = validActivationAccountFields(selected?.id, mac, appPassword);
  const ready = canActivate && !!selected && reviewing && validId && ack && live &&
    Number(selected.priceCents) > 0;
  function reviewActivationData() {
    if (!selected || sending || pixOrder) return;
    // Browser autofill may populate the input without updating React state yet.
    const identifier = normalizeActivationIdentifier(selected.id, activationIdentifierRef.current?.value ?? mac);
    const password = emailApp ? (activationPasswordRef.current?.value ?? appPassword) : "";
    if (!identifier) {
      setReviewError(emailApp ? "Informe um e-mail válido cadastrado no Clouddy." : "Informe o MAC válido exibido no aplicativo.");
      activationIdentifierRef.current?.focus();
      return;
    }
    if (emailApp && !activationAppPasswordSchema.safeParse(password).success) {
      setReviewError("Informe a senha da conta Clouddy: de 1 a 64 caracteres, sem caracteres de controle.");
      activationPasswordRef.current?.focus();
      return;
    }
    if (!validActivationAccountFields(selected.id, identifier, password)) {
      setReviewError("Confira os dados do aplicativo antes de continuar.");
      return;
    }
    setMac(identifier);
    setAppPassword(password);
    setAck(false);
    setReviewError("");
    setReviewing(true);
  }
  async function submit(method:"pix"|"wallet"="pix") {
    if (!ready || sending || !selected || !canActivate || checkoutInFlight.current) return;
    if(paymentAttempt.current&&paymentAttempt.current!==method){toast.warning("Confira o pedido anterior antes de trocar a forma de pagamento.");return}
    if(method==="wallet"&&(!wallet?.enabled||walletQuery.isError||wallet.held||access?.kind!=="paid"||wallet.balanceCents<Number(selected.priceCents)))return;
    paymentAttempt.current=method;
    checkoutInFlight.current=true;
    const requestId=purchaseId||crypto.randomUUID();
    setPurchaseId(requestId);
    setSending(true);
    try {
      const data=await edge<PixOrder>(method==="wallet"?"/v1/wallet/spend":"/v1/pix/create",{
        method:"POST",body:JSON.stringify({appId:selected.id,mac,...(emailApp?{appPassword}:{}),requestId,acknowledged:true,...(method==="wallet"?{expectedCents:selected.priceCents}:{})})
      },PAYMENTS_API);
      lastNotifiedStatus.current = [data.orderId, data.status, data.supplierState ?? ""].join(":");
      setPixOrder(data);
      setAppPassword("");setShowPassword(false);
      toast.success(method==="wallet"?"Pagamento com saldo registrado. Acompanhamento automático iniciado.":"Pix gerado. A verificação automática está ativa.");
      void cache.invalidateQueries({queryKey:["activation-tool-access"]});
    }catch(error){
      if(error instanceof ActivationRequestError&&error.conflictOrderId){try{const old=await edge<PixOrder>("/v1/pix/status?orderId="+encodeURIComponent(error.conflictOrderId),undefined,PAYMENTS_API);if(old.appId===selected.id&&old.mac===mac){setPixOrder(old);setCancelMessage("");}}catch{}}
      toast.error(error instanceof Error?error.message:"Não foi possível confirmar o Pix. Confira Meus pedidos antes de tentar novamente.");
    }finally{checkoutInFlight.current=false;setSending(false);void cache.invalidateQueries({queryKey:["activation-wallet",user.id]});void cache.invalidateQueries({queryKey:["activation-tool-access"]});void cache.invalidateQueries({queryKey:["ativeapp-catalog"]});}
  }
  async function cancelUnpaidPix(){
    if(!pixOrder||sending||checkoutInFlight.current||pixOrder.status!=="awaiting_payment"||pixOrder.paymentMethod!=="pix")return;
    if(!pixOrder.cancelPending&&!window.confirm("Cancelar este Pix? Só poderá pagar com saldo após confirmar que o Pix não foi pago. Nenhuma cobrança será feita agora."))return;
    checkoutInFlight.current=true;setSending(true);
    try{const result=await edge<{cancelled:boolean;checking?:boolean;retryAfterSeconds?:number}>("/v1/pix/cancel-unpaid",{method:"POST",body:JSON.stringify({orderId:pixOrder.orderId,confirmed:true})},PAYMENTS_API);
      if(result.cancelled){setPixOrder(null);setPurchaseId("");paymentAttempt.current=null;setCancelMessage("");setReviewing(!emailApp);if(emailApp)setAck(false);toast.success(emailApp?"Pix cancelado. Informe novamente a senha da conta Clouddy para escolher outro pagamento.":"Pix cancelado. Confira os dados e escolha pagar com saldo.");}
      else {setPixOrder(current=>current?{...current,cancelPending:true,pix:null,qrImage:null}:current);setCancelMessage("Pix desativado; conferência financeira em andamento. Confira novamente em "+Math.max(1,Math.ceil((result.retryAfterSeconds??120)/60))+" min.");}
    }catch(e){toast.error(e instanceof Error?e.message:"Não foi possível confirmar o cancelamento.");void refetchPixStatus();}
    finally{checkoutInFlight.current=false;setSending(false);void cache.invalidateQueries({queryKey:["activation-pix-orders"]});void cache.invalidateQueries({queryKey:["activation-wallet",user.id]});}
  }
  async function verifyPix() {
    if (!pixOrder || checkingPix) return;
    const result = await refetchPixStatus();
    if (result.error) {
      toast.error("Não foi possível consultar o pedido agora. A atualização automática continuará tentando.");
    } else if (result.data?.status === pixOrder.status && result.data?.supplierState === pixOrder.supplierState) {
      toast.info("Nenhuma mudança até agora. O acompanhamento automático continua ativo.");
    }
  }
  return <div className="sm-blue-activation mx-auto max-w-[1600px] space-y-5 pb-16">
    <header className="sm-blue-hero relative isolate overflow-hidden rounded-[26px] border border-cyan-400/20 bg-gradient-to-br from-[#061326] via-[#0b2345] to-[#0d1938] px-6 py-7 text-white shadow-xl sm:px-8 sm:py-9">
      <div className="pointer-events-none absolute -right-16 -top-24 h-96 w-96 rounded-full bg-cyan-500/15 blur-3xl" aria-hidden="true"/>
      <div className="relative grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_190px_220px]">
        <div>
          <div className="mb-3 inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[.2em] text-cyan-300"><Sparkles size={14}/> Stream Monitor · Blue Edition</div>
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">Ativação de <span className="bg-gradient-to-r from-blue-300 to-cyan-300 bg-clip-text text-transparent">Aplicativos</span></h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-blue-100/75">Escolha seu aplicativo, confira o MAC e acompanhe cada etapa da sua ativação em uma única central.</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-300/20 bg-blue-300/5 px-3 py-1.5 text-xs"><ShieldCheck size={14}/> Processo protegido</span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-300/20 bg-blue-300/5 px-3 py-1.5 text-xs"><Smartphone size={14}/> Apenas MAC</span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-300/20 bg-blue-300/5 px-3 py-1.5 text-xs"><Clock3 size={14}/> Histórico</span>
          </div>
        </div>
        <div className="relative hidden h-40 items-center justify-center lg:flex" aria-hidden="true"><div className="absolute h-36 w-36 rounded-full bg-blue-500/25 blur-2xl"/><Tv2 size={130} strokeWidth={1.2} className="relative text-cyan-300 drop-shadow-[0_0_20px_rgba(34,211,238,.65)]"/><div className="absolute bottom-2 left-2 rounded-2xl border border-cyan-300/30 bg-blue-950 p-3 text-cyan-300 shadow-xl"><LockKeyhole size={28}/></div></div>
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
          <div className="flex items-center gap-3 rounded-xl border border-blue-400/20 bg-[#061326]/55 p-3"><Layers3 className="shrink-0 text-cyan-300" size={22}/><div><p className="text-2xl font-extrabold tabular-nums">{catalog?list.length:"—"}</p><p className="text-[11px] text-blue-100/70">Aplicativos disponíveis</p></div></div>
          <div className="flex items-center gap-3 rounded-xl border border-blue-400/20 bg-[#061326]/55 p-3"><CheckCircle2 className="shrink-0 text-cyan-300" size={22}/><div><p className="text-2xl font-extrabold tabular-nums">{list.length&&list.every(a=>Number.isSafeInteger(a.activationCount))?totalCompleted:"—"}</p><p className="text-[11px] text-blue-100/70">Ativações no catálogo</p></div></div>
        </div>
      </div>
    </header>
    <ActivationQuickChat key={user.id} apps={list} read={readMacPhoto} onReview={reviewChat} enabled={canActivate&&live&&!entitlement.isError}/>
    {wallet&&<ActivationWallet key={user.id} summary={wallet} canRecharge={access?.kind==="paid"&&access.allowed&&!walletQuery.isError} open={walletOpen} onOpenChange={setWalletOpen} refresh={()=>walletQuery.refetch()} createTopup={(amountCents,requestId)=>edge<WalletTopup>("/v1/wallet/topup",{method:"POST",body:JSON.stringify({amountCents,requestId})},PAYMENTS_API)}/>}

    {!wallet&&<Card className="rounded-2xl border-cyan-400/30 p-5"><p className="font-bold">Minha carteira de ativações</p><p className="mt-2 text-sm text-muted-foreground">{walletQuery.isError?"Não foi possível consultar o saldo agora.":"Consultando seu saldo..."}</p>{walletQuery.isError&&<Button className="mt-3" variant="outline" onClick={()=>void walletQuery.refetch()}>Tentar novamente</Button>}</Card>}
    <div className="grid gap-3 md:grid-cols-2">
      <div className="rounded-2xl border border-amber-400/25 bg-amber-400/5 p-4">
        <p className="flex items-center gap-2 text-sm font-extrabold text-amber-500"><AlertTriangle size={18}/> Confira o MAC antes de ativar</p>
        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
          Digite exatamente o MAC exibido no aplicativo da TV. Se o fornecedor confirmar dados incorretos, pedidos pagos com saldo recebem uma devolução automática única. Pix direto continua sujeito à análise. Revise também o nome do aplicativo antes da confirmação.
        </p>
      </div>
      <div className="rounded-2xl border border-blue-400/20 bg-blue-400/5 p-4">
        <p className="flex items-center gap-2 text-sm font-bold"><LockKeyhole size={17} className="text-blue-400"/> Licenças de aplicativos</p>
        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
          Não inclui canais, filmes, séries ou assinatura de conteúdo.
        </p>
      </div>
    </div>
    {trialActive && <section role="status" className="rounded-2xl border border-emerald-400/35 bg-emerald-500/10 p-4 sm:p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="flex items-center gap-2 text-base font-extrabold text-emerald-500"><Clock3 size={19}/> Teste de 24 horas liberado!</h2><p className="mt-1 text-sm text-muted-foreground">Acesso exclusivo à ativação de aplicativos. As licenças são pagas normalmente pelo Pix. As outras ferramentas exigem acesso válido ao Stream Monitor.</p></div><div className="rounded-xl border border-emerald-500/25 px-4 py-2"><p className="text-xs text-muted-foreground">Tempo restante</p><p className="text-2xl font-black tabular-nums text-emerald-500">{countdown}</p></div></div><p className="mt-2 text-xs text-muted-foreground"><strong>{access?.trialRemaining??0} de {access?.trialLimit??1} ativação disponível neste teste.</strong> Cada Pix em aberto reserva uma vaga. Ao atingir o limite de pedidos ou completar 24 horas, ative sua assinatura para continuar.</p><Link to="/app/subscription" className="mt-3 inline-flex items-center gap-2 text-sm font-bold text-blue-400">Ver planos <ArrowRight size={15}/></Link></section>}
    <NewUserTelegramSupport compact />
    {entitlement.isError && <p role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300">Não foi possível confirmar sua assinatura. A ativação está temporariamente bloqueada, mas você pode consultar o catálogo.</p>}
    {!canActivate && !entitlement.isLoading && <section role="status" className="rounded-2xl border border-sky-400/30 bg-gradient-to-r from-blue-500/10 to-slate-900/80 p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <LockKeyhole className="mt-0.5 h-5 w-5 shrink-0 text-sky-400"/>
        <div className="space-y-2">
          <h2 className="text-base font-bold">Ativação de aplicativos é exclusiva para assinantes</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {access?.kind==="email_unconfirmed"?"Confirme seu e-mail para aproveitar o período de 24 horas contado desde o cadastro.":access?.kind==="verification_required"?"Não foi possível liberar o teste por segurança. Entre em contato com o suporte ou ative sua assinatura.":access?.kind==="trial_limit"?"Você já utilizou sua ativação de teste ou tem um Pix reservado. Ative sua assinatura para continuar. Seus pedidos existentes continuam disponíveis no histórico.":"Para ativar aplicativos você precisa ser assinante do Stream Monitor. Você pode consultar os aplicativos e preços; assine para liberar as ativações."}
          </p>
          <Link to="/app/subscription" className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-500">
            <CreditCard size={16}/> Assinar e liberar ativações <ArrowRight size={15}/>
          </Link>
        </div>
      </div>
    </section>}
    {catalog?.canary && <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
      <p className="font-extrabold text-amber-500">Teste restrito ao administrador — Pix real</p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        O checkout está aberto apenas para homologação. Gerar um Pix cria uma cobrança real na conta vinculada.
        Não pague nem compartilhe o código antes de confirmar o recebedor, o valor e a entrega da licença.
        Clientes comuns ainda não podem comprar.
      </p>
    </div>}
    {live&&giftPromo.data?.active&&!giftPromo.data.gift&&<Card className="border-emerald-400/40 bg-emerald-500/10 p-5 space-y-2"><p className="text-xs font-bold uppercase text-emerald-400">Promoção limitada · {giftPromo.data.remaining} de 5 brindes restantes</p><h2 className="text-xl font-black">SmartOne IPTV + TV+ Express grátis!</h2><p className="text-sm">As cinco primeiras contas elegíveis com Pix confirmado de uma nova ativação SmartOne IPTV ganham um código TV+ Express de 30 dias. Um por conta, sem cobrança adicional.</p><p className="text-xs text-muted-foreground">A disponibilidade é confirmada no pagamento, não ao gerar o Pix.</p></Card>}
    {giftPromo.data?.gift&&<Card className="border-emerald-400/30 p-4"><p className="font-semibold">Você garantiu um brinde TV+ Express!</p><Link to="/app/tvplus-express" className="text-sm font-bold text-primary">Acompanhar meu código em TV+ Express</Link></Card>}
    {!isLoading && !live && <div role="status" className="flex flex-col gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div><p className="text-sm font-bold">🔧 Ativação de aplicativos em manutenção — voltamos já!</p>
        <p className="mt-1 text-xs text-muted-foreground">Novas ativações estão pausadas por alguns instantes. Você pode consultar os aplicativos, os preços e as suas ativações anteriores. Pedidos já pagos continuam sendo entregues normalmente.</p>
      </div><Badge variant="outline" className="w-fit border-blue-400/30 text-blue-400">Sem cobranças</Badge>
    </div>}
    <div className="flex flex-wrap items-center gap-2 border-b border-border/70 pb-3">
      <Button type="button" variant={tab === "catalogo" ? "default" : "outline"} onClick={() => setTab("catalogo")} className="gap-2 rounded-xl"><Tv2 size={16}/> Aplicativos</Button>
      <Button type="button" variant={tab === "historico" ? "default" : "outline"} onClick={() => setTab("historico")} className="gap-2 rounded-xl"><History size={16}/> Minhas ativações</Button>
    </div>
    {tab === "catalogo" ? <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Escolha seu aplicativo</h2>
          <p className="mt-1 text-xs text-muted-foreground">{!catalog?.configured ? "Catálogo disponível após conexão com o fornecedor" : list.length + " aplicativos com preço definido pelo Stream Monitor"}</p>
        </div>
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1 sm:w-72">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"/>
            <Input aria-label="Buscar aplicativos" placeholder="Buscar aplicativo..." className="h-10 rounded-xl pl-9" value={search} onChange={e => setSearch(e.target.value)}/>
          </div>
          <Button variant="outline" title="Atualizar catálogo" aria-label="Atualizar catálogo" className="h-10 w-10 rounded-xl p-0" onClick={() => void refetch()} disabled={isFetching}>
            <RefreshCw size={17} className={isFetching ? "animate-spin" : ""}/>
          </Button>
        </div>
      </div>
      {error && <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">Não foi possível consultar a Cloudflare. Tente atualizar a página.</div>}
      {isLoading && <p className="text-sm text-muted-foreground">Carregando catálogo da Cloudflare...</p>}
      {!term && popular.length>0 && <section className="space-y-3">
        <div className="flex items-center gap-3"><div className="rounded-xl border border-cyan-400/20 bg-cyan-500/10 p-2 text-cyan-400"><TrendingUp size={22}/></div><div><h2 className="text-xl font-extrabold tracking-tight">Mais ativados</h2><p className="text-xs text-muted-foreground">Ranking por ativações concluídas no Stream Monitor.</p></div></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">{popular.map((app,index)=>renderApp(app,index+1))}</div>
      </section>}
      <div className="flex items-center justify-between gap-2"><div><h2 className="text-xl font-bold tracking-tight">{term?"Resultados da busca":"Todos os aplicativos"}</h2><p className="text-xs text-muted-foreground">{filtered.length} {filtered.length===1?"aplicativo":"aplicativos"} disponíveis</p></div></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">{filtered.filter(a=>term||!popularIds.has(a.id)).map(app=>renderApp(app))}</div>
      {!filtered.length && <div className="rounded-2xl border border-dashed p-12 text-center text-sm text-muted-foreground">Nenhum aplicativo liberado com preço definido. Outros aplicativos aparecerão aqui quando o administrador cadastrar seus valores.</div>}
    </> : <section className="space-y-4">
      <div><h2 className="text-xl font-bold">Histórico de ativações</h2><p className="mt-1 text-xs text-muted-foreground">Resultados da sua conta, sem mostrar ativações de outros usuários.</p></div>
      <Card className="space-y-3 rounded-2xl p-4">
        <h3 className="font-bold">Meus pedidos Pix</h3>
        {ordersLoading?<p className="text-xs text-muted-foreground">Consultando pedidos...</p>:
          !previousOrders?.items?.length?<p className="text-xs text-muted-foreground">Nenhum Pix gerado ainda.</p>:
          previousOrders.items.map(order=><div key={order.orderId}
            className="flex flex-wrap items-center justify-between gap-3 border-t border-border/50 py-3">
            <div className="text-xs">
              <p><strong>{money(order.amountCents)}</strong> — <code>{order.mac}</code></p>
              <p className="mt-1 text-muted-foreground">{statusLabel(order.supplierState==="accepted"?"submitted":order.status)} • {new Date(order.createdAt).toLocaleString("pt-BR")}</p>
            </div>
            <Button size="sm" variant="outline" onClick={async()=>{
              try{
                const updated=await edge<PixOrder>("/v1/pix/status?orderId="+encodeURIComponent(order.orderId),
                  undefined,PAYMENTS_API);
                const match=list.find(x=>x.id===order.appId);
                setSelected(match||{id:order.appId,name:"Aplicativo",module:null,logoUrl:null,priceCents:order.amountCents});
                setAppPassword("");setShowPassword(false);setMac(order.mac);setReviewing(true);setAck(true);setPixOrder(updated);
              }catch(e){toast.error(e instanceof Error?e.message:"Não foi possível abrir o pedido.");}
            }}>Ver pedido</Button>
          </div>)}
      </Card>
      {historyLoading ? <p className="text-sm text-muted-foreground">Consultando histórico...</p> :
        !history?.items?.length ? <Card className="flex flex-col items-center gap-3 rounded-2xl border-dashed p-12 text-center">
          <History size={32} className="text-muted-foreground"/><p className="font-semibold">Nenhuma ativação solicitada</p><p className="text-xs text-muted-foreground">Quando suas ativações começarem, o acompanhamento aparecerá aqui.</p>
        </Card> : <div className="space-y-3">{history.items.map(item => <Card key={item.id} className="flex items-start justify-between gap-3 rounded-2xl p-3 sm:p-4">
          <div className="min-w-0 flex-1"><p className="break-words text-sm font-bold sm:text-base">{item.appName}</p><p className="mt-1 break-all font-mono text-xs text-muted-foreground">{idLabel(item.mac)}: {item.mac}</p>
            <p className="mt-1 text-xs text-muted-foreground">{activationRequestedLabel(item.createdAt)}</p></div>
          {item.status==="activated"?<Button type="button" size="sm" variant="outline" onClick={()=>setReceipt(item)} aria-label={"Ativado · copiar comprovante de "+item.appName} className="h-auto shrink-0 flex-col gap-1 rounded-xl border-emerald-400/30 bg-emerald-500/10 px-2.5 py-2 text-emerald-400 hover:bg-emerald-500/20 hover:text-emerald-300"><span className="flex items-center gap-1.5 font-bold"><CheckCircle2 size={14}/>Ativado</span><span className="flex items-center gap-1 text-[10px]"><Copy size={11}/>Copiar dados</span></Button>:<Badge variant="outline" className="shrink-0">{statusLabel(item.status)}</Badge>}
        </Card>)}</div>}
    </section>}
    {selected && (canActivate || !!pixOrder) && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true" aria-label="Confirmar ativação">
      <Card className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[26px] border border-blue-400/25 p-6 shadow-2xl sm:p-8">
        <div className="mb-5 flex items-start justify-between gap-3"><div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-500/15"><Smartphone size={24} className="text-blue-400"/></div><Button type="button" variant="ghost" size="icon" aria-label="Fechar confirmação de ativação" title="Fechar" onClick={closeActivation} disabled={sending} className="h-11 w-11 shrink-0 rounded-xl border border-blue-400/30 bg-blue-500/10 text-foreground hover:bg-blue-500/20"><X size={22}/></Button></div>
        <h2 className="text-2xl font-extrabold">{live ? "Confirmar ativação" : "Prévia da ativação"}</h2>
        <p className="mt-2 text-sm text-muted-foreground">Aplicativo: <strong className="text-foreground">{selected.name}</strong></p>
        <div className="mt-5 space-y-2">
          {emailApp ? <>
            <label htmlFor="activation-mac" className="text-xs font-bold uppercase tracking-wider">E-mail cadastrado no Clouddy</label>
            <Input ref={activationIdentifierRef} id="activation-mac" type="email" inputMode="email" placeholder="E-mail da conta Clouddy" required={!pixOrder} aria-required={!pixOrder} autoComplete="off" autoCapitalize="none" spellCheck={false} className="h-12 text-base" value={mac} disabled={!!pixOrder} onChange={e => { setMac(e.target.value.trim().toLowerCase().slice(0,254)); setReviewing(false); setAck(false); setReviewError(""); }}/>
            <label htmlFor="activation-app-password" className="block pt-3 text-xs font-bold uppercase tracking-wider">Senha da conta Clouddy</label>
            <div className="flex gap-2">
              <Input ref={activationPasswordRef} id="activation-app-password" type={showPassword ? "text" : "password"} placeholder="Senha da conta Clouddy" required={!pixOrder} aria-required={!pixOrder} aria-describedby="clouddy-password-help clouddy-password-status" aria-invalid={!pixOrder && !passwordOk} autoComplete="off" autoCapitalize="none" spellCheck={false} className="h-12 min-w-0 flex-1 text-base" value={appPassword} disabled={!!pixOrder} onChange={e => { setAppPassword(e.target.value); setReviewing(false); setAck(false); setReviewError(""); }}/>
              <Button type="button" variant="outline" className="h-12 shrink-0" disabled={!!pixOrder} aria-controls="activation-app-password" aria-label={showPassword ? "Ocultar senha da conta Clouddy" : "Mostrar senha da conta Clouddy"} onClick={() => setShowPassword(v => !v)}>{showPassword ? "Ocultar" : "Mostrar"}</Button>
            </div>
            <p id="clouddy-password-help" className="text-xs font-semibold text-amber-500">Não use a senha da sua conta Google/Gmail; informe a senha da conta do aplicativo Clouddy.</p>
            <p className="text-xs text-muted-foreground">Informe o e-mail e a senha cadastrados no Clouddy, não o MAC. A senha não aparece no resumo ou histórico.</p>
            {mac.length > 0 && !isNormalizedActivationIdentifier(selected.id, mac) && <p role="alert" className="text-xs text-amber-500">Informe um e-mail válido cadastrado no Clouddy.</p>}
            <p id="clouddy-password-status" role="status" className="text-xs text-amber-500">{pixOrder ? "Pedido existente: não é necessário informar a senha novamente para acompanhar o Pix." : !passwordOk ? (appPassword.length === 0 ? "Informe também a senha da conta Clouddy para revisar os dados e escolher o pagamento." : "Informe uma senha válida de 1 a 64 caracteres, sem caracteres de controle.") : ""}</p>
          </> : <>
            <label htmlFor="activation-mac" className="text-xs font-bold uppercase tracking-wider">MAC do dispositivo</label>
            <Input ref={activationIdentifierRef} id="activation-mac" placeholder={selected.id===IBO_PLAYER_APP_ID?"gz:a5:uz:jo:4r:6k":"AA:BB:CC:DD:EE:FF"} autoComplete="off" autoCapitalize="none" spellCheck={false} className="h-12 font-mono text-base tracking-wider" value={mac} disabled={!!pixOrder} onChange={e => { setMac(macFormat(e.target.value,selected.id)); setReviewing(false); setAck(false); setReviewError(""); }}/>
            {!pixOrder&&<MacPhotoButton key={selected.id} read={readMacPhoto} disabled={sending} onMac={value=>{const normalized=normalizeActivationIdentifier(selected.id,value);if(!normalized){toast.error("O identificador não é válido para o aplicativo selecionado.");return;}setMac(normalized);setAck(false);setReviewing(false);setReviewError("");}}/>}
            <p className="text-xs text-muted-foreground">Informe somente o MAC exibido no aplicativo. Não é necessária Device KEY.</p>
          </>}
        </div>
        <div className="mt-5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm">
          <p className="flex items-center gap-2 font-bold text-amber-500"><AlertTriangle size={17}/> Atenção: confira os dados</p>
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">Confira cuidadosamente o aplicativo e cada caractere do {emailApp ? "e-mail cadastrado no Clouddy" : "MAC"}. Não envie informações incorretas.</p>
        </div>

        {pixOrder && <div className="mt-5 space-y-3 rounded-2xl border border-blue-400/25 bg-blue-500/5 p-4">
          <p className="text-sm font-bold">Seu pedido — {statusLabel(pixOrder.status)}</p>
          <PixLiveProgress order={pixOrder} refreshing={checkingPix} hasError={pixPollingError}/>
          <p className="text-xs text-muted-foreground">Valor: <strong>{money(pixOrder.amountCents)}</strong> • {idLabel(pixOrder.mac)}: <code>{pixOrder.mac}</code></p>
          {pixOrder.status === "awaiting_payment" && !pixOrder.cancelPending && pixOrder.qrImage&&<img className="mx-auto h-48 w-48 bg-white p-2" alt="QR Code Pix da cobrança"
            src={"data:image/png;base64,"+pixOrder.qrImage}/>}
          {pixOrder.status === "awaiting_payment" && !pixOrder.cancelPending && pixOrder.pix&&<div className="space-y-2">
            <label className="text-xs font-semibold">Pix Copia e Cola</label>
            <Input readOnly aria-label="Código Pix Copia e Cola" value={pixOrder.pix} className="font-mono text-xs"/>
            <Button type="button" variant="outline" className="w-full" onClick={()=>{
              void navigator.clipboard.writeText(pixOrder.pix||"")
                .then(()=>toast.success("Código Pix copiado."))
                .catch(()=>toast.error("Copie o código manualmente."));
            }}>Copiar Pix</Button>
          </div>}
          {pixOrder.status !== "activated" && <Button type="button" variant="outline" disabled={checkingPix}
            onClick={()=>void verifyPix()} className="w-full gap-2">
            <RefreshCw size={16} className={checkingPix ? "motion-safe:animate-spin" : ""}/>
            {checkingPix?"Conferindo automaticamente...":"Atualizar status agora (opcional)"}
          </Button>}
          {pixOrder.status==="awaiting_payment"&&pixOrder.paymentMethod==="pix"&&<div className="space-y-2"><Button type="button" variant="outline" className="w-full" disabled={sending} onClick={()=>void cancelUnpaidPix()}>{pixOrder.cancelPending?"Conferir cancelamento":"Cancelar Pix para pagar com saldo"}</Button>{pixOrder.cancelPending&&<p className="text-xs text-amber-400">{cancelMessage||"Cancelamento em conferência. Não pague o Pix anterior."}</p>}</div>}
          <p className="text-xs text-amber-500">Não efetue outro pagamento para este pedido. A licença só é solicitada após confirmação do pagamento.</p>
        </div>}
        {reviewing && <div className="mt-4 rounded-xl border border-blue-400/30 bg-blue-400/5 p-3 text-xs">
          <p className="font-bold">Última conferência</p><p className="mt-1">App: {selected.name}</p><p>{emailApp ? "E-mail cadastrado no Clouddy" : "MAC"}: <span className="font-mono font-bold">{mac}</span></p><p>Preço: {money(selected.priceCents)}</p>
          {!live && <p className="mt-2 font-semibold text-amber-500">Somente conferência: nenhum Pix será gerado e nenhuma ativação será enviada.</p>}
        </div>}
        {reviewing && !pixOrder && <div className="mt-4 rounded-xl border border-blue-400/30 p-3">
          <label className="flex cursor-pointer items-start gap-3 text-sm">
            <input type="checkbox" checked={ack} onChange={e => setAck(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-blue-500"/>
            <span>Conferi o {emailApp ? "e-mail e a senha da conta Clouddy" : "MAC"} e o aplicativo e estou ciente de que <strong>o saldo é devolvido uma única vez por pedido pago com carteira se o fornecedor confirmar dados incorretos</strong>. Pagamentos via Pix direto não têm devolução automática.</span>
          </label>
          {!ack && <p className="mt-2 text-xs font-semibold text-amber-500">Marque a confirmação acima para liberar o pagamento.</p>}
        </div>}
        {reviewError && !pixOrder && <p role="alert" className="mt-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm font-medium text-amber-500">{reviewError}</p>}
        <div ref={reviewFooterRef} className="mt-6 flex flex-col gap-2 sm:flex-row">
          <Button variant="outline" onClick={closeActivation} disabled={sending} className="rounded-xl sm:flex-1">{pixOrder?"Fechar":"Cancelar"}</Button>
          {pixOrder?null:!reviewing ? <Button type="button" disabled={sending} className="gap-2 rounded-xl sm:flex-1" onClick={reviewActivationData}><ShieldCheck size={16}/> Revisar dados</Button> :
          <div className="flex flex-1 flex-col gap-2">{wallet?.enabled&&access?.kind==="paid"&&!walletQuery.isError&&<><div className="rounded-lg border p-2 text-xs">Saldo disponível: <strong>{walletMoney(wallet.balanceCents)}</strong></div>{!wallet.held&&wallet.balanceCents>=Number(selected.priceCents)?<Button disabled={!ready||sending||paymentAttempt.current==="pix"} onClick={()=>void submit("wallet")} className="gap-2 rounded-xl"><CreditCard size={16}/> Pagar com saldo</Button>:<Button variant="outline" disabled={sending||wallet.held||!!paymentAttempt.current} onClick={()=>{closeActivation();setWalletOpen(true)}}>Adicionar saldo</Button>}</>}<Button variant={wallet?.enabled?"outline":"default"} disabled={!ready||sending||paymentAttempt.current==="wallet"} onClick={()=>void submit("pix")} className="gap-2 rounded-xl"><CreditCard size={16}/>{!live?"Pix ainda indisponível":sending?"Processando...":"Pagar via Pix"}</Button></div>}
        </div>
      </Card>
    </div>}
    <Dialog open={!!receipt&&!!receiptText} onOpenChange={open=>{if(!open)setReceipt(null)}}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-2xl">
        <DialogHeader><DialogTitle className="flex items-center gap-2 text-emerald-400"><CheckCircle2 size={20}/>Aplicativo ativado com sucesso!</DialogTitle><DialogDescription>Copie os dados para enviar ao seu cliente.</DialogDescription></DialogHeader>
        {receipt&&receiptText&&<div className="space-y-3 rounded-xl border border-border border-l-4 border-l-emerald-400 bg-muted/30 p-4 text-sm">
          <p><span className="text-muted-foreground">App ativado:</span> <strong>{receipt.appName}</strong></p>
          <p className="break-all"><span className="text-muted-foreground">{idLabel(receipt.mac)}:</span> <span className="font-mono">{receipt.mac}</span></p>
          <p><span className="text-muted-foreground">Solicitado em:</span> {activationRequestedLabel(receipt.createdAt)}</p>
          <p><span className="text-muted-foreground">Data de expiração:</span> {activationExpiryLabel(receipt.expiresAt)}</p>
        </div>}
        <Button type="button" className="w-full gap-2" onClick={()=>void copyReceipt()}><Copy size={16}/>Copiar texto</Button>
        <details className="text-xs text-muted-foreground"><summary className="cursor-pointer">Texto para copiar manualmente</summary><textarea ref={receiptRef} readOnly value={receiptText||""} onFocus={e=>e.currentTarget.select()} className="mt-2 min-h-40 w-full rounded-lg border bg-background p-2 text-xs text-foreground" aria-label="Comprovante da ativação"/></details>
        <Button type="button" variant="outline" className="w-full" onClick={()=>setReceipt(null)}>Fechar</Button>
      </DialogContent>
    </Dialog>
    <footer className="flex items-center gap-2 text-xs text-muted-foreground"><CheckCircle2 size={16} className="text-blue-400"/> Serviços de licenciamento de aplicativos. A disponibilidade e o conteúdo dependem de fornecedores externos.</footer>
  </div>;
}
