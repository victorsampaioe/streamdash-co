import {describe,it,expect,vi} from "vitest";
import {validateLanding,validateLandingExport} from "../migration-sandbox/landing-contract.mjs";
import {nativeLanding} from "./public-landing.mjs";
const now=Date.now(),slug="fixture",url=new URL("https://staging.streammonitor.site/cf-api/v1/public/landing/"+slug);
const fixture=()=>({page:{slug,display_name:"Fixture",tagline:"Teste",intro:null,logo_url:null,primary_color:"#123456",accent_color:"#abcdef",whatsapp:null,telegram:null,show_servers:true,show_dns:false,show_novidades:false},servers:[{id:"s1",name:"Public",status:"up",health:100,latency_ms:20,last_checked_at:new Date(now-3600000).toISOString(),dns:null}],news:[]});
const env=(p,age=0,row=true)=>({MIGRATION_DB:{prepare:()=>({bind:()=>({})}),batch:async()=>[{success:true,results:[{source_time_ms:now-age}]},{success:true,results:row?[{source_time_ms:now-age,payload_json:JSON.stringify(p)}]:[]}]}}); 
describe("published reseller landing",()=>{
 it("rejects private fields and hidden DNS",()=>{const p=fixture();expect(validateLanding(p,slug)).toBe(true);p.servers[0].dns="private";expect(validateLanding(p,slug)).toBe(false);p.servers[0].dns=null;p.servers[0].host="private";expect(validateLanding(p,slug)).toBe(false)});
 it("rejects duplicate export keys",()=>{const d={ok:true,mode:"SHADOW_ONLY",resource:"public_reseller_landings",page:0,has_more:false,source_time_ms:now,total_count:2,records:[{snapshot_key:"landing:fixture",payload:fixture()},{snapshot_key:"landing:fixture",payload:fixture()}]};expect(()=>validateLandingExport(d,now)).toThrow()});
 it("fails closed when manifest expires and returns 404 for absent published page",async()=>{expect((await nativeLanding(new Request(url),env(fixture(),11*60000),url,slug)).status).toBe(503);expect((await nativeLanding(new Request(url),env(fixture(),0,false),url,slug)).status).toBe(404)});
 it("keeps stale measurements unknown",async()=>{const r=await nativeLanding(new Request(url),env(fixture()),url,slug);expect(r.status).toBe(200);expect((await r.json()).data.servers[0]).toMatchObject({status:"unknown",health:null,latency_ms:null})});
});
