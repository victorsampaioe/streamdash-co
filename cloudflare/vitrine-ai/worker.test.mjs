import {describe,it,expect,vi} from "vitest";
import worker from "./worker.js";
const owner="11111111-2222-4333-8444-555555555555";
const core={fetch:async request=>{const path=new URL(request.url).pathname;if(path==="/auth/authorize")return Response.json({user:{id:owner},roles:["reseller"]});if(path==="/v1/account/access")return Response.json({ok:true,mode:"STAGING_READ_ONLY",authoritative:false,state:"reseller_credits"});return Response.json({},{status:404});}};

describe("native Vitrine AI generation",()=>{
 it("uses native session and D1 quota without any legacy auth/API request",async()=>{
  const legacyFetch=vi.fn();vi.stubGlobal("fetch",legacyFetch);
  const bind=vi.fn(()=>({first:async()=>({used_count:1})})),prepare=vi.fn(()=>({bind}));
  const run=vi.fn(async(model)=>model.includes("moondream")?{answer:"NO"}:{image:"A".repeat(300)});
  const request=new Request("https://staging.streammonitor.site/native/generate",{method:"POST",headers:{Origin:"https://staging.streammonitor.site","Content-Type":"application/json","X-CSRF-Token":"a".repeat(64)},body:JSON.stringify({title:"Obra sintética",mediaType:"movie",overview:"Uma história original",genre:"Drama",style:"drama",format:"feed"})});
  const response=await worker.fetch(request,{CORE:core,MIGRATION_DB:{prepare},AI:{run}});
  const body=await response.json();expect(response.status).toBe(200);expect(body.ownerId).toBe(owner);expect(body.used).toBe(1);expect(body.image).toMatch(/^data:image\/png;base64,/);expect(legacyFetch).not.toHaveBeenCalled();expect(bind).toHaveBeenCalledWith(owner,expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/));
 });
});
