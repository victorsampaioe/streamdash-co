import test from "node:test";
import assert from "node:assert/strict";
import {createV3PayOrder,verifyV3PayOrder,webhookOrderId,checkoutUrl} from "./v3pay.mjs";
const env={V3PAY_API_TOKEN:"fake_test_token_not_a_real_key"};
const internalId="12345678-1234-4234-8234-123456789abc";
const expected={providerOrderId:"789",internalId,amountCents:990};
const confirmed={order_id:789,status:"paid",external_reference:internalId,amount:"9.90",currency:"BRL",metadata:{order_id:internalId}};
const response=(data,status=200)=>new Response(JSON.stringify(data),{status});
test("create avulso: exact price, server reference, no product_id or invented document",async()=>{
 const result=await createV3PayOrder(env,{internalId,amountCents:990,description:"Ativação de aplicativo",customer:{email:"test@example.com"}},async(url,init)=>{
  assert.equal(url,"https://api.v3pay.com.br/v1/orders");assert.equal(init.method,"POST");
  assert.equal(init.headers.Authorization,"Bearer "+env.V3PAY_API_TOKEN);
  const body=JSON.parse(init.body);assert.equal(body.amount,9.9);assert.equal(body.external_reference,internalId);
  assert.equal(body.origin,"Stream Monitor");assert.equal(body.metadata.order_id,internalId);
  assert.equal(body.product_id,undefined);assert.equal(body.customer.document,undefined);
  return response({order_id:789,status:"pending",checkout_url:"https://app.v3pay.com.br/payment?order_id=789"});
 });
 assert.equal(result.id,"789");
});
test("reject untrusted checkout URL and order mismatch",()=>{
 assert.throws(()=>checkoutUrl("https://fake.example/payment?order_id=789","789"));
 assert.throws(()=>checkoutUrl("https://app.v3pay.com.br/payment?order_id=788","789"));
 assert.throws(()=>checkoutUrl("https://app.v3pay.com.br/payment?order_id=789&order_id=788","789"));
});
test("verified paid status comes only from authenticated GET",async()=>{
 const result=await verifyV3PayOrder(env,expected,async(url,init)=>{
  assert.equal(url,"https://api.v3pay.com.br/v1/orders/789");assert.equal(init.method,"GET");
  return response(confirmed);
 });
 assert.equal(result.status,"paid");
});
for(const [name,patch] of Object.entries({amount:{amount:"0.01"},reference:{external_reference:"another"},id:{order_id:790},currency:{currency:"USD"},metadata:{metadata:{order_id:"another"}},unknown:{status:"approved"}})){
 test("reject "+name+" mismatch",async()=>assert.rejects(()=>verifyV3PayOrder(env,expected,async()=>response({...confirmed,...patch}))));
}
for(const status of ["pending","expired","refunded","canceled"]){
 test("non-paid status "+status+" never maps to paid",async()=>assert.equal((await verifyV3PayOrder(env,expected,async()=>response({...confirmed,status}))).status,status));
}
test("provider failure is not paid",async()=>assert.rejects(()=>verifyV3PayOrder(env,expected,async()=>response({},503))));
test("webhook extracts ID only, not paid claims",()=>{
 assert.equal(webhookOrderId({event:"order.paid",status:"paid",data:{order_id:789}}),"789");
 assert.throws(()=>webhookOrderId({order_id:789,data:{order_id:790}}));assert.throws(()=>webhookOrderId({status:"paid"}));
});
