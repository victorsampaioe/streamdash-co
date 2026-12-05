import {describe,it,expect,vi} from "vitest";
import {validateHelpExport} from "../migration-sandbox/help-settings-contract.mjs";
import {nativeHelpSettings} from "./help-settings-read.mjs";
const id="11111111-2222-4333-8444-555555555555",other="aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",now=Date.now(),url=new URL("https://staging.streammonitor.site/cf-api/v1/help/settings");
const setting={slug:"fixture",display_name:"Fixture",tagline:"Ajuda",logo_url:null,whatsapp:null,enabled:true};
const payload=()=>({ok:true,mode:"SHADOW_ONLY",resource:"help_settings_snapshot",page:0,has_more:false,total_count:1,source_time_ms:now,records:[{help:[{owner_id:id,...setting}],legacy:[],links:[{owner_id:id,server_id:other}]}]});
const fixture=(status=200,age=0)=>{const bind=vi.fn(()=>({}));const prepare=vi.fn(()=>({bind}));return {bind,prepare,env:{CORE:{fetch:async()=>Response.json({user:{id}},{status})},MIGRATION_DB:{prepare,batch:async()=>[{success:true,results:[{source_time_ms:now-age,owner_count:1}]},{success:true,results:[{payload_json:JSON.stringify({settings:setting,legacy:null,selected:[other]})}]},{success:true,results:[{last_checked_at:new Date(now).toISOString()}]},{success:true,results:[]}]}}}};
describe("private help settings snapshots",()=>{
 it("preserves configuration without exporting private server credentials",()=>{expect(JSON.parse(validateHelpExport(payload(),now)[0].payload_json).settings).toEqual(setting);const p=payload();p.records[0].help[0].password="private";expect(()=>validateHelpExport(p,now)).toThrow()});
 it("requires native session",async()=>{const f=fixture(401);expect((await nativeHelpSettings(new Request(url),f.env,url)).status).toBe(401);expect(f.prepare).not.toHaveBeenCalled()});
 it("rejects stale snapshots and writes",async()=>{const f=fixture(200,700000);expect((await nativeHelpSettings(new Request(url),f.env,url)).status).toBe(503);expect((await nativeHelpSettings(new Request(url,{method:"POST"}),f.env,url)).status).toBe(405)});
 it("uses session owner for both queries and filters unowned server IDs",async()=>{const f=fixture();const res=await nativeHelpSettings(new Request(url),f.env,url);expect(res.status).toBe(200);expect(f.bind.mock.calls).toEqual([[id],[id]]);expect((await res.json()).account.selected).toEqual([])});
});
