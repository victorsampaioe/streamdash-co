import {describe,it,expect,vi} from "vitest";
import {handleRadarBrasil,serveRadarBrasil} from "./radar-brasil-production.mjs";
const url="https://streammonitor.site/api/radar-brasil";
const headers={Authorization:"Bearer "+"a".repeat(40),"x-sm-public-key":"b".repeat(20)};
const req=()=>new Request(url,{headers});
const identity={id:"12345678-1234-1234-1234-123456789abc"};
const mock=(allowed=true)=>vi.fn(async (u,init)=>u.endsWith("/auth/v1/user")?Response.json(identity):Response.json(allowed));
const db=()=>({prepare:vi.fn(()=>({bind:()=>({})})),batch:vi.fn(async()=>[{success:true,results:[{total:12,healthy:10,down:1,degraded:0}]},{success:true,results:[]}])});
describe("Radar Brasil production",()=>{
 it("rejects anonymous and cross-site before auth",async()=>{const fetchImpl=vi.fn();expect((await handleRadarBrasil(new Request(url),{},{fetchImpl})).status).toBe(401);expect((await handleRadarBrasil(new Request(url,{headers:{...headers,"sec-fetch-site":"cross-site"}}),{},{fetchImpl})).status).toBe(403);expect(fetchImpl).not.toHaveBeenCalled()});
 it("denies inactive before D1 or cache",async()=>{const DNS_DB=db();const cache={match:vi.fn()};expect((await handleRadarBrasil(req(),{DNS_DB},{fetchImpl:mock(false),cache})).status).toBe(403);expect(DNS_DB.batch).not.toHaveBeenCalled();expect(cache.match).not.toHaveBeenCalled()});
 it("returns actual aggregates despite cache errors",async()=>{const DNS_DB=db();const cache={match:vi.fn(async()=>{throw Error("cache unavailable")}),put:vi.fn(async()=>{throw Error("cache unavailable")})};const fetchImpl=mock();const r=await handleRadarBrasil(req(),{DNS_DB},{fetchImpl,cache});expect(r.status).toBe(200);expect((await r.json()).dns.total).toBe(12);expect(fetchImpl.mock.calls[1][1].method).toBe("POST");expect(fetchImpl.mock.calls.every(([,init])=>init.redirect==="manual")).toBe(true);expect(r.headers.get("cache-control")).toBe("private, no-store")});
 it("rejects redirects during session and entitlement verification",async()=>{const redirect=async()=>new Response(null,{status:302,headers:{Location:"https://example.com"}});const session=await handleRadarBrasil(req(),{},{fetchImpl:vi.fn(redirect)});expect(session.status).toBe(503);expect((await session.json()).error).toBe("session_verification_failed");const entitlementFetch=vi.fn(async u=>u.endsWith("/auth/v1/user")?Response.json(identity):redirect());const entitlement=await handleRadarBrasil(req(),{},{fetchImpl:entitlementFetch});expect(entitlement.status).toBe(503);expect((await entitlement.json()).error).toBe("entitlement_verification_failed")});
 it("does not allow caller-selected accounts",async()=>{expect((await handleRadarBrasil(new Request(url+"?user_id=x",{headers}),{})).status).toBe(404)});
 it("fails closed on invalid identity",async()=>{const fetchImpl=vi.fn(async()=>Response.json({id:"invalid"}));expect((await handleRadarBrasil(req(),{},{fetchImpl})).status).toBe(401)});
});

describe("Radar Brasil dedicated API CORS",()=>{
 it("allows only the production site preflight",async()=>{const u="https://streammonitor-radar-brasil.victorsampaio133.workers.dev/api/radar-brasil";const r=await serveRadarBrasil(new Request(u,{method:"OPTIONS",headers:{Origin:"https://streammonitor.site"}}),{});expect(r.status).toBe(204);expect(r.headers.get("access-control-allow-origin")).toBe("https://streammonitor.site");expect((await serveRadarBrasil(new Request(u,{method:"OPTIONS",headers:{Origin:"https://other.example"}}),{})).status).toBe(403)});
 it("still requires authentication on the dedicated endpoint",async()=>{const r=await serveRadarBrasil(new Request("https://streammonitor-radar-brasil.victorsampaio133.workers.dev/api/radar-brasil",{headers:{Origin:"https://streammonitor.site"}}),{});expect(r.status).toBe(401);expect(r.headers.get("access-control-allow-origin")).toBe("https://streammonitor.site")});
});
