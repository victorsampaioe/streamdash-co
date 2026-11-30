import {describe,it,expect,vi} from "vitest";
import {rangeFor,validateVideoMeta,handleVideoModels} from "./video-models.mjs";
const id="11111111-2222-4333-8444-555555555555";
describe("native video models",()=>{
 it("supports bounded byte ranges for playback and rejects invalid ranges",()=>{
 expect(rangeFor("bytes=10-19",100)).toEqual({offset:10,length:10});
 expect(rangeFor("bytes=90-",100)).toEqual({offset:90,length:10});
 expect(rangeFor("bytes=-20",100)).toEqual({offset:80,length:20});
 expect(()=>rangeFor("bytes=100-200",100)).toThrow("invalid_range");
 expect(()=>rangeFor("bytes=0-1,3-4",100)).toThrow("invalid_range");
 });
 it("validates vertical video metadata, size and storage path",()=>{
 const v={title:"Modelo",description:"",path:"templates/"+id+".mp4",seconds:20,width:720,height:1280,bytes:1024};
 expect(validateVideoMeta(v).id).toBe(id);
 expect(()=>validateVideoMeta({...v,width:1280,height:720})).toThrow("invalid_metadata");
 expect(()=>validateVideoMeta({...v,path:"../private.mp4"})).toThrow("invalid_metadata");
 expect(()=>validateVideoMeta({...v,bytes:104857601})).toThrow("invalid_metadata");
 });
 it("denies anonymous playback before touching storage",async()=>{
 const u=new URL("https://staging.streammonitor.site/cf-api/v1/video-models/stream?id="+id);
 const env={CORE:{fetch:vi.fn(async()=>new Response(null,{status:401}))},VIDEO_MODEL_ASSETS:{head:vi.fn()},MIGRATION_DB:{prepare:vi.fn()}};
 expect((await handleVideoModels(new Request(u),env,u)).status).toBe(401);
 expect(env.MIGRATION_DB.prepare).not.toHaveBeenCalled();expect(env.VIDEO_MODEL_ASSETS.head).not.toHaveBeenCalled();
 });
});
