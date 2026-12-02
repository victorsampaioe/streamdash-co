import {describe,it,expect} from "vitest";
import {validatePublicSnapshots} from "./public-snapshots-sync.mjs";
const now=1700000000000;
const fixture=()=>({ok:true,mode:"SHADOW_ONLY",resource:"public_reseller_snapshots",page:0,has_more:false,source_time_ms:now,total_count:1,records:[{snapshot_key:"help:fixture",payload:{name:"Fixture",servers:[{id:"fixture",name:"Synthetic",status:"unknown",checked_at:null,dns_label:null}]}}]});
describe("public snapshot validation",()=>{
 it("accepts explicitly published fields and complete empty exports",()=>{expect(validatePublicSnapshots(fixture(),now)).toHaveLength(1);expect(validatePublicSnapshots({...fixture(),records:[],total_count:0},now)).toHaveLength(0)});
 it("rejects private server host and page owner",()=>{const a=fixture();a.records[0].payload.servers[0].host="private.invalid";expect(()=>validatePublicSnapshots(a,now)).toThrow();const b=fixture();b.records[0].payload.owner_id="private";expect(()=>validatePublicSnapshots(b,now)).toThrow()});
 it("rejects stale, duplicate and incomplete exports",()=>{expect(()=>validatePublicSnapshots({...fixture(),source_time_ms:now-60001},now)).toThrow();const a=fixture();a.records.push(a.records[0]);a.total_count=2;expect(()=>validatePublicSnapshots(a,now)).toThrow();expect(()=>validatePublicSnapshots({...fixture(),has_more:true},now)).toThrow()});
});
