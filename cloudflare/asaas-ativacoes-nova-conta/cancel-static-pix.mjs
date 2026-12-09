// Cancel only the authenticated owner's unpaid static QR. Never charge or fulfill.
export const GRACE_MS=120000;
export function emptyPayments(p){return Array.isArray(p?.data)&&p.data.length===0&&(p.hasMore===false||p.totalCount===0);}
export async function cancelStaticPix(env,owner,input,deps,now=Date.now()){
 const db=env.NEW_ASAAS_DB;
 const first=(sql,...args)=>db.prepare(sql).bind(...args).first();
 const run=(sql,...args)=>db.prepare(sql).bind(...args).run();
 const reply=(status,body)=>({status,body});
 const fail=(status,error)=>reply(status,{error});
 if(input?.confirmed!==true||!deps.uuid(input?.orderId))return fail(400,"Confirme o cancelamento do Pix.");
 const id=input.orderId;
 const o=await first("SELECT * FROM pix_orders WHERE order_id=? AND owner_user_id=?",id,owner);
 if(!o)return fail(404,"Pedido não encontrado.");
 if(o.status==="cancelled"&&o.last_error_code==="pix_cancelled_by_user")return reply(200,{cancelled:true});
 if(o.status!=="awaiting_payment"||o.supplier_state!=="not_submitted"||o.paid_at_ms!=null||o.asaas_payment_id!=null||!o.static_qr_id||o.external_reference!==id)return fail(409,"Pedido não pode ser cancelado automaticamente. Confira o pagamento.");
 if(String(o.static_qr_id).startsWith("lxqr_"))return fail(409,"Este Pix não pode ser cancelado: ele expira sozinho em cerca de 30 minutos. Se já pagou, aguarde a confirmação.");
 if(!await deps.merchantReady())return fail(503,"Gateway indisponível para conferir o Pix.");
 const m=await first("SELECT value FROM merchant_config WHERE key='merchant_fingerprint'");
 if(m?.value!==o.merchant_fingerprint||deps.environment()!==o.asaas_environment)return fail(503,"Recebedor não confirmado.");
 const noPayment=async()=>{
  const a=await deps.paymentCall("/payments?pixQrCodeId="+encodeURIComponent(o.static_qr_id)+"&limit=10");
  const b=await deps.paymentCall("/payments?externalReference="+encodeURIComponent(id)+"&limit=10");
  return emptyPayments(a)&&emptyPayments(b);
 };
 try{
  let c=await first("SELECT phase,deleted_at_ms FROM activation_pix_cancellations WHERE order_id=?",id);
  if(!c){
   if(!await noPayment())return fail(409,"Já existe registro de pagamento no sistema de pagamento. Confira o pedido.");
   const lock=await run("INSERT OR IGNORE INTO activation_pix_cancellations(order_id,phase,created_at_ms) VALUES(?,'deleting',?)",id,now);
   if(lock.meta?.changes!==1)return fail(409,"Cancelamento em andamento. Consulte o pedido novamente.");
   const mark=await run("UPDATE pix_orders SET last_error_code='pix_cancel_requested',updated_at_ms=? WHERE order_id=? AND owner_user_id=? AND status='awaiting_payment' AND asaas_payment_id IS NULL AND paid_at_ms IS NULL AND supplier_state='not_submitted'",now,id,owner);
   if(mark.meta?.changes!==1)return fail(409,"O pedido mudou de situação. Confira o pagamento.");
   // A second provider lookup after the local claim catches concurrent receipts.
   if(!await noPayment())return fail(409,"Pagamento encontrado. Não tente pagar com saldo.");
   try{await deps.paymentCall("/pix/qrCodes/static/"+encodeURIComponent(o.static_qr_id),{method:"DELETE"});}
   catch{return fail(503,"Não foi possível confirmar a exclusão do Pix. Pedido em verificação; fale com o suporte.");}
   const deleted=Date.now();
   await run("UPDATE activation_pix_cancellations SET phase='deleted',deleted_at_ms=? WHERE order_id=? AND phase='deleting'",deleted,id);
   return reply(202,{cancelled:false,checking:true,retryAfterSeconds:120});
  }
  if(c.phase!=="deleted"||!Number.isFinite(c.deleted_at_ms))return fail(409,"Cancelamento em verificação. Se persistir, fale com o suporte.");
  const left=c.deleted_at_ms+GRACE_MS-now;
  if(left>0)return reply(202,{cancelled:false,checking:true,retryAfterSeconds:Math.ceil(left/1000)});
  if(!await noPayment())return fail(409,"Pagamento encontrado no sistema de pagamento. Não tente pagar novamente.");
  const result=await run("UPDATE pix_orders SET status='cancelled',last_error_code='pix_cancelled_by_user',pix_payload=NULL,updated_at_ms=? WHERE order_id=? AND owner_user_id=? AND status='awaiting_payment' AND supplier_state='not_submitted' AND paid_at_ms IS NULL AND asaas_payment_id IS NULL AND last_error_code='pix_cancel_requested'",Date.now(),id,owner);
  if(result.meta?.changes!==1)return fail(409,"O pedido mudou de situação. Confira o histórico.");
  return reply(200,{cancelled:true});
 }catch{return fail(503,"Não foi possível validar o cancelamento com o sistema de pagamento. Não pague novamente.");}
}
