import {describe,it,expect} from "vitest";
import {validateServerStatus,validateServerStatusExport} from "../migration-sandbox/server-status-contract.mjs";
import {nativePublicServerStatus} from "./public-server-status.mjs";
const now=Date.now(),slug="fixture",url=new URL("https://staging.streammonitor.site/cf-api/v1/public/server-status/"+slug);
const fixture=()=>({server:{id:"11111111-2222-4333-8444-555555555555",name:"Public",description:null,current_status:"up",last_latency_ms:20,last_checked_at:new Date(now-3600000).toISOString(),ssl_days_remaining:30,dns_status:"up",last_dns_check_at:null,monitoring_paused:false,dns_enabled:true},checks:[],regions:[]});
const env=(p,age=0,row=true)=>({MIGRATION_DB:{prepare:()=>({bind:()=>({})}),batch:async()=>[{success:true,results:[{source_time_ms:now-age}]},{success:true,results:row?[{source_time_ms:now-age,payload_json:JSON.stringify(p)}]:[]}]}}); 
describe("published server status",()=>{
 it("rejects private fields",()=>{const p=fixture();expect(validateServerStatus(p)).toBe(true);p.server.host="private";expect(validateServerStatus(p)).toBe(false)});
 it("rejects duplicate slugs",()=>{const p={ok:true,mode:"SHADOW_ONLY",resource:"public_server_status_snapshot",page:0,has_more:false,total_count:2,source_time_ms:now,records:[{snapshot_key:"server-status:fixture",payload:fixture()},{snapshot_key:"server-status:fixture",payload:fixture()}]};expect(()=>validateServerStatusExport(p,now)).toThrow()});
 it("rejects stale publication permission and missing pages",async()=>{expect((await nativePublicServerStatus(new Request(url),env(fixture(),100000),url,slug)).status).toBe(503);expect((await nativePublicServerStatus(new Request(url),env(fixture(),0,false),url,slug)).status).toBe(404)});
 it("marks stale checks unknown",async()=>{const r=await nativePublicServerStatus(new Request(url),env(fixture()),url,slug);expect(r.status).toBe(200);expect((await r.json()).server).toMatchObject({current_status:"unknown",last_latency_ms:null,ssl_days_remaining:null,dns_status:"unknown"})});
});
