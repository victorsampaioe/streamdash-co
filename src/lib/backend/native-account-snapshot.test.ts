import {describe,expect,it} from "vitest";
import {fetchNativeAccountSnapshot} from "./native-account-snapshot";
const snapshot={mode:"STAGING_READ_ONLY",profile:{user_id:"synthetic",username:"demo",display_name:null,credits:0,imported_at:"2026-11-25T00:00:00Z"},roles_snapshot:["customer"],wallet_credits:null,subscriptions:[],active_subscriptions_snapshot:[],payments:[]};
const send=(data:unknown,status=200):typeof fetch=>async()=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json"}});
describe("native read-only account data",()=>{
 it("accepts the tenant's read-only account envelope",async()=>expect(await fetchNativeAccountSnapshot("/cf-api",send({account:snapshot}))).toEqual(snapshot));
 it("rejects missing roles or fabricated negative credit balances",async()=>{
   for(const a of [{...snapshot,roles_snapshot:null},{...snapshot,wallet_credits:-1}])await expect(fetchNativeAccountSnapshot("/cf-api",send(a))).rejects.toMatchObject({code:"invalid_account_snapshot"});
 });
 it("never turns a failed account request into an expired subscription",async()=>{
   await expect(fetchNativeAccountSnapshot("/cf-api",send({error:"authentication_required"},401))).rejects.toMatchObject({status:401});
 });
});
