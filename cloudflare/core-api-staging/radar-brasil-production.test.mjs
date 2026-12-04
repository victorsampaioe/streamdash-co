import {describe,it,expect,vi} from "vitest";
import worker from "./radar-brasil-production.mjs";
const url="https://streammonitor.site/api/radar-brasil";
const auth={Authorization:"Bearer "+"a".repeat(40),"x-sm-public-key":"b".repeat(20)};
describe("Radar Brasil production gateway",()=>{
 it("rejects unauthenticated access before contacting service",async()=>{const env={DNS_HISTORY:{fetch:vi.fn()}};expect((await worker.fetch(new Request(url),env)).status).toBe(401);expect(env.DNS_HISTORY.fetch).not.toHaveBeenCalled()});
 it("rejects query scope and cross-site requests",async()=>{expect((await worker.fetch(new Request(url+"?owner_id=x"),{})).status).toBe(404);expect((await worker.fetch(new Request(url,{headers:{...auth,"sec-fetch-site":"cross-site"}}),{})).status).toBe(403)});
 it("fails closed when current entitlement service denies access",async()=>{const env={DNS_HISTORY:{fetch:vi.fn(async()=>new Response("",{status:403}))}};expect((await worker.fetch(new Request(url,{headers:auth}),env)).status).toBe(403)});
 it("rejects an unverified successful response",async()=>{const env={DNS_HISTORY:{fetch:vi.fn(async()=>Response.json({verifiedOwnership:false,servers:[]}))}};expect((await worker.fetch(new Request(url,{headers:auth}),env)).status).toBe(503)});
});
