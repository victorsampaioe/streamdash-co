import {describe,it,expect} from "vitest";
import {projectRanking,readRanking} from "./ranking-snapshot.mjs";
const owner="11111111-2222-4333-8444-555555555555",other="22222222-3333-4444-8555-666666666666",server="33333333-4444-4555-8666-777777777777",masked="44444444-5555-4666-8777-888888888888",now=1760000000000;
const data={iptv:[{owner_id:owner,server_id:server,masked_id:masked,name:"Servidor A",health_score:90,channels:10,movies:20,series:30,categories:5,latency_ms:40,api_ms:50,synced_at:new Date(now-60000).toISOString(),host:"private"}],stability:[{owner_id:owner,server_id:server,name:"Servidor A",masked_name:"Servidor ABCDE",avg_latency_ms:40,max_latency_ms:60,down_count:1,total_checks:10,instability_score:10.4}]};
describe("ranking privacy and freshness",()=>{
 it("preserves owner visibility and masks other users",()=>{
 const mine=projectRanking(data,owner,now),theirs=projectRanking(data,other,now);
 expect(mine.iptv[0]).toMatchObject({server_id:server,is_mine:true});
 expect(theirs.iptv[0]).toMatchObject({server_id:masked,is_mine:false});
 expect(theirs.stability[0].name).toBe("Servidor ABCDE");
 expect(theirs.iptv[0]).not.toHaveProperty("owner_id");
 expect(theirs.iptv[0]).not.toHaveProperty("host");
 });
 it("rejects impossible count and excludes expired IPTV samples",()=>{
 const expired=structuredClone(data);expired.iptv[0].synced_at=new Date(now-172800001).toISOString();
 expect(projectRanking(expired,owner,now).iptv).toEqual([]);
 const invalid=structuredClone(data);invalid.stability[0].down_count=11;
 expect(()=>projectRanking(invalid,owner,now)).toThrow("ranking_invalid");
 });
 it("fails closed on stale snapshot",async()=>{
 const db={prepare:()=>({first:async()=>({source_time_ms:now-90001})})};
 await expect(readRanking(db,owner,now)).rejects.toThrow("ranking_stale");
 });
});
