import {describe,it,expect,vi} from "vitest";
import {validateAchievementSnapshot} from "../migration-sandbox/achievement-contract.mjs";
import {nativeAchievements} from "./achievements-read.mjs";
const id="11111111-2222-4333-8444-555555555555",now=Date.now(),url=new URL("https://staging.streammonitor.site/cf-api/v1/achievements");
const row={id:"aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",user_id:id,achievement_code:"yearly_subscriber",unlocked_at:new Date(now).toISOString(),server_id:null};
const cat={code:"yearly_subscriber",emoji:"👑",title:"Anual",description:"Assinatura anual"};
const payload=()=>({ok:true,mode:"SHADOW_ONLY",resource:"achievement_snapshot",page:0,has_more:false,total_count:1,source_time_ms:now,records:[{catalog:[cat],unlocked:[row]}]});
const fixture=(status=200,age=0)=>{const bind=vi.fn(()=>({}));const prepare=vi.fn(()=>({bind}));return {bind,prepare,env:{CORE:{fetch:async()=>Response.json({user:{id}},{status})},MIGRATION_DB:{prepare,batch:async()=>[{success:true,results:[{source_time_ms:now-age,catalog_count:1}]},{success:true,results:[cat]},{success:true,results:[{achievement_code:row.achievement_code,unlocked_at:row.unlocked_at,server_id:null}]}]}}}};
describe("achievement snapshots",()=>{
 it("validates complete export and preserves nullable server reference",()=>{expect(validateAchievementSnapshot(payload(),now).unlocked[0].server_id).toBe(null)});
 it("rejects malformed data",()=>{const p=payload();p.records[0].unlocked=[{...row,achievement_code:"fake"}];expect(()=>validateAchievementSnapshot(p,now)).toThrow()});
 it("requires native authentication before reading D1",async()=>{const f=fixture(401);expect((await nativeAchievements(new Request(url),f.env,url)).status).toBe(401);expect(f.prepare).not.toHaveBeenCalled()});
 it("rejects stale snapshots and client supplied IDs",async()=>{const f=fixture(200,700000);expect((await nativeAchievements(new Request(url),f.env,url)).status).toBe(503);const bad=new URL(url);bad.searchParams.set("user_id",id);expect((await nativeAchievements(new Request(bad),f.env,bad)).status).toBe(400)});
 it("uses only session ID",async()=>{const f=fixture();const res=await nativeAchievements(new Request(url),f.env,url);expect(res.status).toBe(200);expect(f.bind).toHaveBeenCalledWith(id);expect((await res.json()).unlocked[0]).not.toHaveProperty("user_id")});
});
