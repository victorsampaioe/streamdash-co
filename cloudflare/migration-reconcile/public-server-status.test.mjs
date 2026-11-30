import {describe,it,expect,vi} from "vitest";
import {sanitizePublicStatus,readPublicServerStatus} from "./public-server-status.mjs";
const now=Date.now(),iso=new Date(now).toISOString();
const entry={slug:"public-demo",server:{id:"11111111-2222-4333-8444-555555555555",name:"Demo",description:null,current_status:"up",last_latency_ms:80,last_checked_at:iso,ssl_days_remaining:50,dns_status:"online",last_dns_check_at:iso,monitoring_paused:false,dns_enabled:true,host:"private",owner_id:"private"},checks:[{status:"up",checked_at:iso,latency_ms:80,error:"private"}]};
describe("native public status",()=>{
 it("projects only intentionally public fields",()=>{
 const r=sanitizePublicStatus(entry);expect(r.server).not.toHaveProperty("host");expect(r.server).not.toHaveProperty("owner_id");expect(r.checks[0]).not.toHaveProperty("error");
 });
 it("fails closed for stale or missing snapshots",async()=>{
 const db={prepare:vi.fn(()=>({bind:()=>({first:async()=>({source_time_ms:now-100000,rows_json:JSON.stringify([entry])})})}))};
 expect((await readPublicServerStatus(db,"public-demo",now)).status).toBe(503);
 });
 it("returns only the exact published slug",async()=>{
 const db={prepare:vi.fn(()=>({bind:()=>({first:async()=>({source_time_ms:now,rows_json:JSON.stringify([entry])})})}))};
 expect((await readPublicServerStatus(db,"other",now)).status).toBe(404);
 expect((await readPublicServerStatus(db,"public-demo",now)).status).toBe(200);
 });
});