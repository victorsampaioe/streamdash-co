import { describe, expect, it, vi } from "vitest";
import { fetchNativeServerSnapshot } from "./native-server-snapshot";

const row = (n:number)=>({server_id:"00000000-0000-0000-0000-"+String(n).padStart(12,"0"),name:"Teste",host:"example.test",current_status:null,dns_status:null,health_score:null});
const json=(servers:unknown[])=>new Response(JSON.stringify({ok:true,mode:"STAGING_READ_ONLY",servers}),{headers:{"Content-Type":"application/json"}});
describe("native server inventory",()=>{
 it("paginates without client-supplied owner identifiers",async()=>{
  const f=vi.fn(async (url:string)=>url.includes("&after=")?json([row(51)]):json(Array.from({length:50},(_,i)=>row(i+1))));
  const result=await fetchNativeServerSnapshot("/cf-api",f as unknown as typeof fetch);
  expect(result).toHaveLength(51);
  expect(f.mock.calls[1][0]).toContain("&after="+row(50).server_id);
  expect(f.mock.calls.every(c=>!c[0].includes("owner_id"))).toBe(true);
 });
 it("rejects repeated cursor rather than silently truncating",async()=>{
  const f=vi.fn(async (url:string)=>url.includes("&after=")?json([row(50)]):json(Array.from({length:50},(_,i)=>row(i+1))));
  await expect(fetchNativeServerSnapshot("/cf-api",f as unknown as typeof fetch)).rejects.toMatchObject({code:"invalid_inventory_snapshot"});
 });
 it("does not disguise an authorization failure as an empty inventory",async()=>{
  await expect(fetchNativeServerSnapshot("/cf-api",async()=>new Response(JSON.stringify({error:"authentication_required"}),{status:401}))).rejects.toMatchObject({status:401});
 });
});
