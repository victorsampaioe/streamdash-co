import {describe,it,expect,vi} from "vitest";
import {validatePageSettingsExport} from "../migration-sandbox/page-settings-contract.mjs";
import {nativePageSettings} from "./page-settings-read.mjs";
const id="11111111-2222-4333-8444-555555555555",sid="aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",now=Date.now(),url=new URL("https://staging.streammonitor.site/cf-api/v1/page/settings");
const server={id:sid,name:"Teste",public_display_name:null,public_dns_label:null,show_on_reseller_page:false};
const payload=()=>({ok:true,mode:"SHADOW_ONLY",resource:"page_settings_snapshot",page:0,has_more:false,total_count:1,source_time_ms:now,records:[{pages:[],status:[],servers:[{owner_id:id,...server}]}]});
const fixture=(status=200,age=0)=>{const bind=vi.fn(()=>({})),prepare=vi.fn(()=>({bind}));return {bind,prepare,env:{CORE:{fetch:async()=>Response.json({user:{id}},{status})},MIGRATION_DB:{prepare,batch:async()=>[{success:true,results:[{source_time_ms:now-age}]},{success:true,results:[{payload_json:JSON.stringify({page:null,status:null,servers:[server]})}]}]}}}};
describe("private page settings",()=>{
 it("preserves hidden visibility and rejects credentials",()=>{const p=payload();expect(JSON.parse(validatePageSettingsExport(p,now)[0].payload_json).servers[0].show_on_reseller_page).toBe(false);p.records[0].servers[0].host="private";expect(()=>validatePageSettingsExport(p,now)).toThrow()});
 it("rejects anonymous sessions",async()=>{const f=fixture(401);expect((await nativePageSettings(new Request(url),f.env,url)).status).toBe(401);expect(f.prepare).not.toHaveBeenCalled()});
 it("uses session tenant and rejects stale state and writes",async()=>{const f=fixture();expect((await nativePageSettings(new Request(url),f.env,url)).status).toBe(200);expect(f.bind).toHaveBeenCalledWith(id);expect((await nativePageSettings(new Request(url,{method:"POST"}),f.env,url)).status).toBe(405);expect((await nativePageSettings(new Request(url),fixture(200,700000).env,url)).status).toBe(503)});
});
