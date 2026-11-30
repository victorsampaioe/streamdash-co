import {describe,it,expect,vi} from "vitest";
import {claimPilotQuota,validateArtwork,handleVitrineStudio} from "./vitrine-studio.mjs";
import {validateVitrinePrompt} from "./vitrine-scene.mjs";
const owner="11111111-2222-4333-8444-555555555555";
const day="2026-11-29";
describe("native vitrine studio",()=>{
 it("uses the existing five-art quota and rejects invalid owners",async()=>{
 const bind=vi.fn(()=>({first:async()=>({used_count:1})})),db={prepare:vi.fn(()=>({bind}))};
 expect(await claimPilotQuota(db,owner,day,5)).toEqual({allowed:false,used:5,remaining:0});
 expect(db.prepare).not.toHaveBeenCalled();
 expect(await claimPilotQuota(db,owner,day,4)).toEqual({allowed:true,used:5,remaining:0});
 expect(bind).toHaveBeenCalledWith(owner,day,4);
 expect(db.prepare.mock.calls[0][0]).toContain("used_count+?<5");
 await expect(claimPilotQuota(db,"other",day,0)).rejects.toThrow("quota_invalid");
 });
 it("validates selected artwork without accepting tenant or storage paths",()=>{
 const meta=validateArtwork({recordId:owner,title:"Filme",format:"feed",mediaType:"movie",template:"featured",caption:"",items:[{tmdb_id:1,media_type:"movie",title:"Filme"}],ownerId:"another",path:"../other"});
 expect(meta).not.toHaveProperty("ownerId");expect(meta).not.toHaveProperty("path");
 expect(()=>validateArtwork({...meta,items:[{tmdb_id:-1,media_type:"movie",title:"Filme"}]})).toThrow("art_invalid");
 });
 it("rejects invalid prompts before charging quota",()=>{
 expect(()=>validateVitrinePrompt({title:" "})).toThrow("invalid_prompt");
 expect(()=>validateVitrinePrompt({title:"Filme",style:{}})).toThrow("invalid_prompt");
 expect(validateVitrinePrompt({title:"Filme",overview:"a".repeat(1000)}).overview).toHaveLength(700);
 });
 it("rejects unauthenticated history and client-scoped queries",async()=>{
 const u=new URL("https://staging.streammonitor.site/cf-api/v1/vitrine/studio/history");
 const env={CORE:{fetch:vi.fn(async()=>new Response(null,{status:401}))},MIGRATION_DB:{prepare:vi.fn()}};
 expect((await handleVitrineStudio(new Request(u),env,u)).status).toBe(401);
 expect(env.MIGRATION_DB.prepare).not.toHaveBeenCalled();
 const q=new URL(u+"?owner_id="+owner);
 expect((await handleVitrineStudio(new Request(q),env,q)).status).toBe(400);
 });
});
