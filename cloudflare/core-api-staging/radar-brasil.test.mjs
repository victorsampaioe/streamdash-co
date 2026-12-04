import {describe,it,expect,vi} from "vitest";
import {summarize,radarBrasilRead} from "./radar-brasil.mjs";
const url=new URL("https://example.test/cf-api/v1/radar/brasil");
const req=()=>new Request(url);
function env(state="subscription_active",rows=[{success:true,results:[{total:12,healthy:10,down:2,degraded:0,host:"private.example"}]},{success:true,results:[{region_code:"GRU",total:12,healthy:9,down:1,degraded:1},{region_code:"IAD",total:3,healthy:3,down:0,degraded:0}]}]){
 const db={prepare:vi.fn(()=>({bind:vi.fn(()=>({}))})),batch:vi.fn(async()=>rows)};
 return {DNS_DB:db,CORE:{fetch:vi.fn(async r=>Response.json(new URL(r.url).pathname==="/auth/me"?{user:{id:"user"}}:{ok:true,mode:"STAGING_READ_ONLY",authoritative:false,state}))}};
}
describe("radar Brasil",()=>{
 it("suppresses small/invalid groups",()=>{expect(summarize({total:9,healthy:9,down:0,degraded:0})).toBeNull();expect(summarize({total:10,healthy:11,down:0,degraded:0})).toBeNull()});
 it("rejects inactive users before DB access",async()=>{const e=env("inactive");expect((await radarBrasilRead(req(),e,url)).status).toBe(403);expect(e.DNS_DB.batch).not.toHaveBeenCalled()});
 it("rejects arbitrary filters and mutations",async()=>{const e=env();expect((await radarBrasilRead(new Request(url,{method:"POST"}),e,url)).status).toBe(405);expect((await radarBrasilRead(req(),e,new URL(url+"?owner_id=x"))).status).toBe(400);expect(e.CORE.fetch).not.toHaveBeenCalled()});
 it("returns allowlisted aggregates only, with no unsupported attribution",async()=>{const response=await radarBrasilRead(req(),env(),url);expect(response.status).toBe(200);const body=await response.json();expect(body.dns.total).toBe(12);expect(body.probes).toHaveLength(1);expect(body.ispCoverage).toBe("unavailable");expect(JSON.stringify(body)).not.toContain("private.example");expect(response.headers.get("cache-control")).toBe("private, no-store")});
 it("fails closed on a failed read",async()=>{expect((await radarBrasilRead(req(),env("admin",[{success:false,results:[]},{success:true,results:[]}]),url)).status).toBe(503)});
});
