// Support both the standalone Node test command and the project Vitest suite.
const { test } = process.env.VITEST ? await import("vitest") : await import("node:test");
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source=readFileSync(new URL("../doh-comparison.fragment.mjs",import.meta.url),"utf8");
const mod=runInNewContext(source+"\n({dohHost,dohVerdict,safeDoHStatus,dohLookup})",{
  URL,Date,AbortSignal,
  fetch:async()=>({ok:true,headers:{get:()=>null},
    text:async()=>JSON.stringify({Status:0,Answer:[{type:1,data:"192.0.2.1"}]})}),
});
test("only public DNS hostnames are accepted",()=>{
 assert.equal(mod.dohHost("https://Example.COM/watch?token=secret"),"example.com");
 assert.equal(mod.dohHost("streammonitor.site"),"streammonitor.site");
 assert.equal(mod.dohHost("my-server.local"),null);
 assert.equal(mod.dohHost("127.0.0.1"),null);
 assert.equal(mod.dohHost("https://user:secret@example.com/path"),null);
 assert.equal(mod.dohHost("http://localhost/test"),null);
});
test("two resolvers never prove blocking",()=>{
 assert.equal(mod.dohVerdict([{code:0,answers:2},{code:0,answers:1}]),"responding");
 assert.equal(mod.dohVerdict([{code:0,answers:2},{code:3,answers:0}]),"different");
 assert.equal(mod.dohVerdict([{code:3,answers:0},{code:3,answers:0}]),"not_found");
 assert.equal(mod.dohVerdict([{code:null,answers:0},{code:0,answers:1}]),"inconclusive");
});
test("user payload never includes external names or URLs",()=>{
 for(const kind of ["responding","different","not_found","inconclusive"]){
  const record=mod.safeDoHStatus(kind,Date.now(),false);
  assert.deepEqual(Object.keys(record).sort(),["diagnosis","label","explanation","lastCheckedAt","fromRecentCheck"].sort());
  const json=JSON.stringify(record);
  for(const word of ["Google","Cloudflare","https:","resolver","dns.google","1.1.1.1"])assert.equal(json.includes(word),false);
  assert.equal(json.includes("Bloqueio identificado"),false);
 }
});
test("public request has no customer identity, credential or secret",async()=>{
 const m=runInNewContext(source+"\n({dohLookup})",{
   URL,Date,AbortSignal,
   fetch:async(url,opts)=>{
    assert.equal(opts.method,"GET");
    assert.equal(opts.redirect,"manual");
    assert.deepEqual(Object.keys(opts.headers),["Accept"]);
    assert.equal(url.startsWith("https://dns.google/resolve?"),true);
    assert.equal(url.includes("secret"),false);
    return {ok:true,headers:{get:()=>null},text:async()=>JSON.stringify({Status:0,Answer:[{type:1,data:"192.0.2.1"}]})};
   }
 });
 const res=await m.dohLookup({id:"resolver-google-doh",endpoint:"https://dns.google/resolve",accept:"application/json"},"example.com");
 assert.equal(res.code,0);
 assert.equal(res.answers,1);
});
