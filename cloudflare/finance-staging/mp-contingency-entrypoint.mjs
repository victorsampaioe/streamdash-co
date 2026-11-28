import {WorkerEntrypoint} from "cloudflare:workers";
import {mpCollector,createFallbackPix,verifyFallbackPix} from "./mp-fallback.mjs";
const EXPECTED_COLLECTOR="1723451119";
export class ContingencyPix extends WorkerEntrypoint {
 async collector(){
  const actual=await mpCollector(this.env);
  if(actual!==EXPECTED_COLLECTOR)throw Error("mp_receiving_account_mismatch");
  return actual;
 }
 async create(input){
  if(input?.collectorId!==EXPECTED_COLLECTOR||await this.collector()!==EXPECTED_COLLECTOR)throw Error("mp_receiving_account_mismatch");
  return createFallbackPix({MERCADOPAGO_ACCESS_TOKEN:this.env.MERCADOPAGO_ACCESS_TOKEN,MP_FALLBACK_ENABLED:"true"},input);
 }
 async verify(input){
  if(input?.collectorId!==EXPECTED_COLLECTOR)throw Error("mp_receiving_account_mismatch");
  return verifyFallbackPix(this.env,input);
 }
}
