import {describe,it,expect,vi} from "vitest";
import {claimNativeVitrineQuota,handleNativeVitrine,vitrineQuotaDay} from "./native.mjs";
const owner="11111111-2222-4333-8444-555555555555";
const other="99999999-2222-4333-8444-555555555555";
const generation="aaaaaaaa-2222-4333-8444-555555555555";
const core={fetch:async request=>{const path=new URL(request.url).pathname;if(path==="/auth/authorize"||path==="/auth/me")return Response.json({user:{id:owner},roles:["reseller"]});if(path==="/v1/account/access")return Response.json({ok:true,mode:"STAGING_READ_ONLY",authoritative:false,state:"reseller_credits"});return Response.json({},{status:404});}};
const request=(path="/native/generations",init={})=>new Request("https://staging.streammonitor.site"+path,init);
function quotaStore(){const rows=new Map();const prepare=vi.fn(()=>({bind:(id,day)=>({first:async()=>{const key=id+":"+day,used=rows.get(key)||0;if(used>=5)return null;rows.set(key,used+1);return {used_count:used+1};}})}));return {prepare,rows};}

describe("native Vitrine quotas",()=>{
 it("allows exactly five reseller AI generations per Fortaleza day and rejects the sixth",async()=>{
  const db=quotaStore();for(let used=1;used<=5;used++)expect(await claimNativeVitrineQuota(db,owner,false,"2026-12-02")).toMatchObject({allowed:true,used,remaining:5-used});
  expect(await claimNativeVitrineQuota(db,owner,false,"2026-12-02")).toMatchObject({allowed:false,used:5,remaining:0});
  expect(await claimNativeVitrineQuota(db,owner,false,"2026-12-03")).toMatchObject({allowed:true,used:1});
 });
 it("keeps administrators unlimited without writing quota rows",async()=>{
  const db=quotaStore();for(let i=0;i<8;i++)expect(await claimNativeVitrineQuota(db,owner,true)).toMatchObject({allowed:true,unlimited:true,remaining:null});
  expect(db.prepare).not.toHaveBeenCalled();
 });
 it("uses the Fortaleza calendar day",()=>expect(vitrineQuotaDay(new Date("2026-12-03T02:30:00Z"))).toBe("2026-12-02"));
});

describe("native Vitrine catalog",()=>{
 it("keeps TMDB credentials server-side and preserves feed search",async()=>{
  const fetcher=vi.fn(async()=>Response.json({results:[{id:42,media_type:"movie",title:"Obra sintética",poster_path:"/poster.jpg",overview:"Sinopse"}]}));vi.stubGlobal("fetch",fetcher);
  const response=await handleNativeVitrine(request("/native/catalog",{method:"POST",body:JSON.stringify({feed:"movie_recent",query:"Obra"})}),{CORE:core,TMDB_API_KEY:"synthetic-key"},new URL("https://staging.streammonitor.site/native/catalog"));
  expect(response.status).toBe(200);expect(new URL(String(fetcher.mock.calls[0][0])).pathname).toBe("/3/search/multi");const body=await response.json();expect(body.items[0]).toMatchObject({tmdb_id:42,title:"Obra sintética"});expect(JSON.stringify(body)).not.toContain("synthetic-key");
 });
});

describe("native Vitrine tenant storage",()=>{
 it("saves unlimited banner PNGs without touching AI quota and derives the R2 key from the session",async()=>{
  const put=vi.fn(async()=>({})),run=vi.fn(async()=>({success:true,meta:{changes:1}}));const prepare=vi.fn(()=>({bind:()=>({run})}));
  const form=new FormData();form.set("id",generation);form.set("owner_id",other);form.set("mediaType","movie");form.set("template","featured");form.set("format","feed");form.set("title","Banner sintético");form.set("items","[]");form.set("caption","Teste");form.set("image",new File([new Uint8Array([137,80,78,71,13,10,26,10,1,2,3])],"art.png",{type:"image/png"}));
  const response=await handleNativeVitrine(request("/native/generations",{method:"POST",body:form}),{CORE:core,MIGRATION_DB:{prepare},VITRINE_ASSETS:{put}},new URL(request().url));
  expect(response.status).toBe(200);expect(put.mock.calls[0][0]).toBe("vitrine-generations/v1/"+owner+"/"+generation+".png");expect(put.mock.calls[0][0]).not.toContain(other);expect(prepare).toHaveBeenCalledTimes(1);expect(prepare.mock.calls[0][0]).not.toContain("vitrine_ai_daily_quota");
 });
 it("never opens another tenant's generation, even with its record ID",async()=>{
  const bind=vi.fn(()=>({first:async()=>null})),get=vi.fn();
  const req=request("/native/generations/"+generation+"/file");
  const response=await handleNativeVitrine(req,{CORE:core,MIGRATION_DB:{prepare:()=>({bind})},VITRINE_ASSETS:{get}},new URL(req.url));
  expect(response.status).toBe(404);expect(bind).toHaveBeenCalledWith(generation,owner);expect(get).not.toHaveBeenCalled();
 });
 it("rejects invalid PNG data before R2 or D1 writes",async()=>{
  const put=vi.fn(),prepare=vi.fn();const form=new FormData();form.set("id",generation);form.set("mediaType","movie");form.set("template","featured");form.set("format","feed");form.set("title","Inválido");form.set("items","[]");form.set("caption","");form.set("image",new File(["not-a-png"],"art.png",{type:"image/png"}));
  const response=await handleNativeVitrine(request("/native/generations",{method:"POST",body:form}),{CORE:core,MIGRATION_DB:{prepare},VITRINE_ASSETS:{put}},new URL(request().url));
  expect(response.status).toBe(400);expect(put).not.toHaveBeenCalled();expect(prepare).not.toHaveBeenCalled();
 });
});
