import {describe,expect,it,vi} from "vitest";
vi.mock("@/lib/backend/mode",()=>({backendConfig:{mode:"cloudflare",apiBase:"/cf-api"}}));
import {generateVitrineAi,saveVitrineBrand,storeVitrineArtwork} from "./selected/vitrine-studio.cloudflare";
const owner="11111111-2222-4333-8444-555555555555";
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json"}});

describe("Cloudflare Vitrine browser contract",()=>{
 it("generates AI with cookie/CSRF and no bearer token or tenant field",async()=>{
  const fetcher=vi.fn(async(url:string,init?:RequestInit)=>url.endsWith("/auth/csrf")?json({csrf:"a".repeat(64)}):json({ownerId:owner,image:"data:image/png;base64,"+"A".repeat(300)}));
  vi.stubGlobal("fetch",fetcher);
  await generateVitrineAi(owner,{title:"Obra",mediaType:"movie",overview:"Sinopse",genre:"Drama",style:"drama",format:"feed"});
  const call=fetcher.mock.calls.find(([url])=>String(url).endsWith("/v1/vitrine/ai/generate"));
  expect(call).toBeDefined();const init=call?.[1] as RequestInit;const body=JSON.parse(String(init.body));
  expect(body).not.toHaveProperty("ownerId");expect(body).not.toHaveProperty("owner_id");expect(init.headers).not.toHaveProperty("Authorization");expect(init.credentials).toBe("same-origin");
 });
 it("saves brand fields without sending owner_id or updated_at",async()=>{
  const fetcher=vi.fn(async(url:string,_init?:RequestInit)=>url.endsWith("/auth/csrf")?json({csrf:"a".repeat(64)}):json({ok:true}));
  vi.stubGlobal("fetch",fetcher);
  await saveVitrineBrand(owner,{owner_id:owner,brand_name:"Minha marca",logo_url:null,whatsapp:"11999999999",primary_color:"#2563eb",updated_at:"client-value"});
  const call=fetcher.mock.calls.find(([url])=>String(url).endsWith("/v1/vitrine/brand"));const body=JSON.parse(String(call?.[1]?.body));
  expect(body).toEqual({brand_name:"Minha marca",logo_url:null,whatsapp:"11999999999",primary_color:"#2563eb"});
 });
 it("uploads a banner as multipart without client tenant or storage path",async()=>{
  const fetcher=vi.fn(async(url:string,_init?:RequestInit)=>url.endsWith("/auth/csrf")?json({csrf:"a".repeat(64)}):json({ok:true}));
  vi.stubGlobal("fetch",fetcher);
  await storeVitrineArtwork({recordId:"aaaaaaaa-2222-4333-8444-555555555555",image:new Blob([new Uint8Array([137,80,78,71,13,10,26,10])],{type:"image/png"}),path:"client/path.png",ownerId:owner,mediaType:"movie",template:"featured",format:"feed",title:"Banner",items:[],caption:""});
  const call=fetcher.mock.calls.find(([url])=>String(url).endsWith("/v1/vitrine/generations"));const form=call?.[1]?.body as FormData;
  expect(form).toBeInstanceOf(FormData);expect(form.has("ownerId")).toBe(false);expect(form.has("path")).toBe(false);expect(form.get("title")).toBe("Banner");
 });
});
