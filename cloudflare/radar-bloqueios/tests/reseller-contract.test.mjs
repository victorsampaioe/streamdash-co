// Support both the standalone Node test command and the project Vitest suite.
const { test } = process.env.VITEST ? await import("vitest") : await import("node:test");
import assert from "node:assert/strict";
import {toResellerRecord,toResellerDiagnosis,toResellerHistory,formatRadarTelegram} from "../reseller-contract.mjs";
const id="12345678-1234-4234-8234-123456789abc";
const sourceSecrets={source_id:"ooni",source_label:"Globalping",source_url:"https://example.org/private",record_json:JSON.stringify({token:"VERY_SECRET"}),api_token:"abc",auth:"Bearer SECRET",network_id:"isp-br-a",technical_json:JSON.stringify({regions:["isp-br-a"],source:"RIPE Atlas"})};
const row=(status,reason_code="insufficient_evidence",extra={})=>({server_id:id,status,reason_code,confidence:"low",last_checked_ms:1795000000000,...sourceSecrets,...extra});
test("reseller response only contains explicit public fields",()=>{
 const v=toResellerRecord(row("unknown"));const str=JSON.stringify(v);
 assert.deepEqual(Object.keys(v).sort(),["diagnosis","explanation","label","lastCheckedAt","serverId"].sort());
 for(const word of ["source","token","Bearer","RIPE Atlas","Globalping","ooni","https://","network_id","technical_json"]) assert.equal(str.includes(word),false,word);
 assert.equal(v.label,"Em análise");
});
test("verified high evidence can be called identified, with evidence type",()=>{
 const a=toResellerRecord(row("confirmed","independent_network_evidence",{confidence:"high"}));
 assert.equal(a.label,"Bloqueio identificado");
 assert.equal(a.evidenceType,"network_observation");
 const b=toResellerRecord(row("confirmed","verified_documented_block",{confidence:"high"}));
 assert.equal(b.evidenceType,"documented");
 assert.equal(toResellerRecord(row("confirmed","insufficient_evidence")).diagnosis,"analysis");
});
test("cannot claim future block from risk",()=>{
 const x=toResellerRecord(row("risk","verified_future_record"));
 assert.equal(x.label,"Em análise");
 assert.equal(x.explanation.includes("futur"),false);
});
test("regional block requires validated Brazilian network comparison",()=>{
 const x=toResellerRecord(row("possible","repeated_network_disagreement",{
   technical_json:JSON.stringify({regions:["cf-edge"],brNetworkEvidenceVerified:false})}));
 assert.equal(x.label,"Instabilidade detectada");
 const y=toResellerRecord(row("possible","repeated_network_disagreement",{
   technical_json:JSON.stringify({brNetworkEvidenceVerified:true,brNetworkCount:2,brReachableComparison:true})}));
 assert.equal(y.label,"Possível bloqueio regional");
});
test("DNS/HTTP outages alone are not confirmed network blocks",()=>{
 assert.equal(toResellerDiagnosis(row("unknown","insufficient_evidence",{dns_down:6,http_down:6})).label,"Em análise");
});
test("recovery is clearly distinguished from ordinary normal checks",()=>{
 const a=toResellerDiagnosis(row("normalized"));assert.equal(a.label,"DNS funcionando normalmente");assert.match(a.message,/voltou a funcionar/);
 const b=toResellerDiagnosis(row("normal"));assert.match(b.message,/não confirma a disponibilidade/);
});
test("history and Telegram never expose internal evidence",()=>{
 const h=toResellerHistory([{to_status:"confirmed",status:"confirmed",reason_code:"source-url",source_url:"https://secret.site",occurred_ms:1795000000000}]);
 assert.deepEqual(Object.keys(h[0]).sort(),["at","label"]);
 const text=formatRadarTelegram({label:"Possível bloqueio regional",serverName:"Meu DNS",lastCheckedAt:"2026-11-22T00:00:00.000Z"});
 assert.match(text,/STREAM MONITOR/);
 for(const word of ["ANCINE","OONI","Cloudflare","Globalping","API","https://"]) assert.equal(text.includes(word),false);
});
