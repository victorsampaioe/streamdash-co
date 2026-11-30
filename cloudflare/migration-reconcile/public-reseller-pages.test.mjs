import {describe,it,expect,vi} from "vitest";
import {sanitizePublicPages,readPublicResellerPage} from "./public-reseller-pages.mjs";
const id="11111111-2222-4333-8444-555555555555";
const other="aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const now=1760000000000;
const row={kind:"help",slug:"revenda",payload:{page:{name:"Revenda",tagline:"Ajuda",logo_url:null,whatsapp:null,owner_id:"private",servers:[{id,name:"Servidor",status:"up",checked_at:null,host:"private.invalid"}]},resolutions:[{server_id:id,error_kind:"buffer",items:[{solution:"Reinicie o aplicativo",outcome:"resolved",customer:"private"}]}]}};
const db=(rows,time=now)=>({prepare:()=>({bind:()=>({first:async()=>({rows_json:JSON.stringify(rows),source_time_ms:time})})})});
describe("native public reseller help",()=>{
 it("projects only approved public fields and separates memories from the page",async()=>{
  const r=await readPublicResellerPage(db([row]),"help","revenda",now);
  expect(r.status).toBe(200);expect(r.page).not.toHaveProperty("owner_id");expect(r.page.servers[0]).not.toHaveProperty("host");expect(r.page).not.toHaveProperty("resolutions");
  const m=await readPublicResellerPage(db([row]),"help","revenda",now,{server_id:id,error_kind:"buffer"});
  expect(m.page).toEqual([{solution:"Reinicie o aplicativo",outcome:"resolved"}]);
 });
 it("rejects unrelated servers and unpublished pages",async()=>{
  expect((await readPublicResellerPage(db([row]),"help","revenda",now,{server_id:other,error_kind:"buffer"})).status).toBe(404);
  expect((await readPublicResellerPage(db([]),"help","revenda",now)).status).toBe(404);
 });
 it("fails closed when stale or duplicate",async()=>{
  expect((await readPublicResellerPage(db([row],now-90001),"help","revenda",now)).status).toBe(503);
  expect(()=>sanitizePublicPages([row,row])).toThrow("public_page_duplicate");
 });
 it("rejects a memory for a non-listed server or unresolved outcome",()=>{
  const unrelated=structuredClone(row);unrelated.payload.resolutions[0].server_id=other;
  expect(()=>sanitizePublicPages([unrelated])).toThrow("help_memory_invalid");
  const unresolved=structuredClone(row);unresolved.payload.resolutions[0].items[0].outcome="pending";
  expect(()=>sanitizePublicPages([unresolved])).toThrow("public_field_invalid");
 });
});
