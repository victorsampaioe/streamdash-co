import {describe,it,expect,vi} from "vitest";
import {handleVideoLab} from "./video-lab.mjs";
const id="11111111-2222-4333-8444-555555555555",base="https://staging.streammonitor.site/native/video-lab",key="native-video-lab/v1/"+id+".mp4";
const make=(roles=["admin"],state="admin")=>{
 const prepare=vi.fn(sql=>({bind:()=>({first:async()=>({storage_path:key,size_bytes:1024,deleted_at:null}),run:async()=>({success:true,meta:{changes:1}})}),all:async()=>({success:true,results:[{id,storage_path:key,size_bytes:1024,active:1}]})}));
 const bucket={head:vi.fn(async()=>({size:1024})),get:vi.fn(async()=>({body:new Uint8Array(10)})),put:vi.fn(),delete:vi.fn()};
 const core=vi.fn(async req=>new URL(req.url).pathname==="/v1/account/access"?Response.json({ok:true,mode:"STAGING_READ_ONLY",authoritative:false,state}):Response.json({user:{id},roles}));
 return {env:{CORE:{fetch:core},NATIVE_VIDEO_LAB_ENABLED:"true",MIGRATION_DB:{prepare},VITRINE_ASSETS:bucket},prepare,bucket};
};
describe("isolated native video R2 lab",()=>{
 it("denies non-admin before accessing storage",async()=>{const t=make([]);expect((await handleVideoLab(new Request(base),t.env,new URL(base))).status).toBe(403);expect(t.prepare).not.toHaveBeenCalled()});
 it("requires matching admin entitlement",async()=>{const t=make(["admin"],"inactive");expect((await handleVideoLab(new Request(base),t.env,new URL(base))).status).toBe(403)});
 it("lists only verified objects with same origin paths",async()=>{const t=make();const r=await handleVideoLab(new Request(base),t.env,new URL(base));expect(r.status).toBe(200);expect((await r.json()).models[0].video_url).toBe("/cf-api/v1/vitrine/video-lab/file/"+id)});
 it("supports byte ranges without making the bucket public",async()=>{const t=make(),u=new URL(base+"/file/"+id);const r=await handleVideoLab(new Request(u,{headers:{range:"bytes=0-9"}}),t.env,u);expect(r.status).toBe(206);expect(r.headers.get("Content-Range")).toBe("bytes 0-9/1024");expect(t.bucket.get).toHaveBeenCalledWith(key,{range:{offset:0,length:10}})});
 it("rejects writes from another origin",async()=>{const t=make(),u=new URL(base+"/remove");expect((await handleVideoLab(new Request(u,{method:"POST",headers:{origin:"https://example.com"},body:JSON.stringify({id})}),t.env,u)).status).toBe(403);expect(t.bucket.delete).not.toHaveBeenCalled()});
});
