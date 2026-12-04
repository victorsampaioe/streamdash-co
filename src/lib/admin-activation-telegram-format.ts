// Administrative receipts are informational; they never mutate an order or wallet.
export const ADMIN_ACTIVATION_START=Date.parse("2026-12-04T16:54:00Z");
export type AdminActivationEvent={orderId:string;ownerId:string;appId:string;appName?:string|null;mac:string;status:string;supplierState:string;paidAtMs:number;updatedAtMs:number;amountCents?:number;paymentMethod?:string|null;balanceAfterCents?:number|null};
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const esc=(v:string)=>v.replace(/[&<>]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[c]||c));
const money=(v:number)=>(v/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const names:Record<string,string>={"1704894303347x184932924313636160":"SMARTONE IPTV","1704893631925x176586575932592640":"IBO PLAYER","1704894163703x920138830586853900":"BOB PLAYER","1747326492093x423553348487348200":"9XTREAM 4K PLAYER","1704896223738x856982862427069300":"A PLUS PLAYER"};
export function adminActivationReceipt(o:AdminActivationEvent,name:string,now=Date.now()){
 if(!uuid.test(o.orderId)||!uuid.test(o.ownerId)||!Number.isSafeInteger(o.paidAtMs)||o.paidAtMs<ADMIN_ACTIVATION_START||o.paidAtMs>now||!Number.isSafeInteger(o.updatedAtMs)||o.updatedAtMs<o.paidAtMs||o.updatedAtMs>now+10000||!Number.isSafeInteger(o.amountCents)||Number(o.amountCents)<100||!["wallet","pix"].includes(o.paymentMethod??"")||!/^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(o.mac))return null;
 const phase=o.status==="activated"?"activated":o.status==="paid_pending_activation"?"pending":o.status==="needs_review"||o.status==="failed"?"review":o.status==="refunded"?"refunded":null;
 if(!phase)return null;
 const status=phase==="activated"?"✅ Ativação confirmada.":phase==="pending"?(o.supplierState==="accepted"?"📨 Solicitação aceita pelo fornecedor; aguardando conclusão.":"⏳ Pagamento confirmado; aguardando ativação."):phase==="review"?"⚠️ Ativação em análise. Não repita o pedido.":"↩️ Pedido registrado como estornado.";
 const app=names[o.appId]||o.appName||"Aplicativo "+o.appId;
 const balance=o.paymentMethod==="wallet"&&Number.isSafeInteger(o.balanceAfterCents)?["💵 Saldo após o débito: <b>"+money(o.balanceAfterCents!)+"</b>"]:[];
 return {key:"admin-app-activation:"+o.orderId+":"+phase,text:["📲 <b>ATIVAÇÃO DE APLICATIVO — STREAM MONITOR</b>","","👤 Cliente: "+esc(name.slice(0,120)),"📱 Aplicativo: <b>"+esc(app.slice(0,140))+"</b>","📺 MAC: <code>"+esc(o.mac)+"</code>","💰 Valor do pedido: <b>"+money(o.amountCents!)+"</b>","💳 Pagamento: "+(o.paymentMethod==="wallet"?"Saldo da carteira":"Pix Asaas"),...balance,"",status,"📅 Pagamento: "+new Date(o.paidAtMs).toLocaleString("pt-BR",{timeZone:"America/Fortaleza"})].join("\n")};
}
