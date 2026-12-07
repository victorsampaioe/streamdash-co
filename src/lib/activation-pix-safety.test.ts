import {describe,it,expect,vi} from "vitest";
// @ts-expect-error Cloudflare Worker source lives outside the TS application.
import paymentWorker from "../../cloudflare/asaas-ativacoes-nova-conta/worker.js";

const worker=paymentWorker as {fetch:(request:Request,env:Record<string,unknown>,ctx?:unknown)=>Promise<Response>};
const endpoint="https://pagamentos.streammonitor.site";

describe("Pix de aplicativos — proteções de produção",()=>{
  it("não expõe detalhes financeiros no health",async()=>{
    const res=await worker.fetch(new Request(endpoint+"/health"),{});
    const body=await res.json() as Record<string,unknown>;
    expect(res.status).toBe(200);
    expect(body).toEqual({status:"ok"});
    expect(JSON.stringify(body)).not.toContain("API");
  });
  it("rejeita origem fora do Stream Monitor",async()=>{
    const res=await worker.fetch(new Request(endpoint+"/v1/pix/create",{
      method:"POST",headers:{"origin":"https://exemplo-invalido.test","content-type":"application/json"},
      body:"{}"}),{});
    expect(res.status).toBe(403);
  });
  it("rejeita emissão de Pix sem usuário autenticado",async()=>{
    const res=await worker.fetch(new Request(endpoint+"/v1/pix/create",{
      method:"POST",headers:{"origin":"https://streammonitor.site","content-type":"application/json"},
      body:"{}"}),{});
    const data=await res.json() as Record<string,unknown>;
    expect(res.status).toBe(401);
    expect(JSON.stringify(data)).not.toContain("api.asaas");
  });
  it("não aceita webhook sem token",async()=>{
    const res=await worker.fetch(new Request(endpoint+"/eventos/pagamentos",{
      method:"POST",body:JSON.stringify({id:"evt_fake",event:"PAYMENT_RECEIVED"})}),{});
    expect(res.status).toBe(503);
  });
  it("nega preflight para origens arbitrárias",async()=>{
    const res=await worker.fetch(new Request(endpoint+"/v1/pix/create",{
      method:"OPTIONS",headers:{"origin":"https://fraude.test"}}),{});
    expect(res.status).toBe(403);
  });
});

describe("Cota demonstrativa de uma ativação",()=>{
 it("bloqueia não assinantes (sem ativação de teste) e libera assinantes",async()=>{
  const now=Date.parse("2026-11-30T14:00:00Z"),created=now-3600000,expires=created+86400000;
  const secret="mock-test-secret-no-production",email="demo@example.test";
  const id="11111111-1111-4111-8111-111111111111";
  let count=0,paid=false;
  const enc=new TextEncoder();
  const key=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const hash=[...new Uint8Array(await crypto.subtle.sign("HMAC",key,enc.encode("activation-trial-v1:email:"+email)))].map(b=>b.toString(16).padStart(2,"0")).join("");
  vi.spyOn(Date,"now").mockReturnValue(now);
  vi.stubGlobal("fetch",vi.fn(async(input:RequestInfo|URL)=>{
   const url=String(input);
   if(url.includes("/auth/v1/user"))return Response.json({id,email,created_at:new Date(created).toISOString(),email_confirmed_at:new Date(created).toISOString()});
   if(url.includes("/rpc/has_role"))return Response.json(false);
   if(url.includes("/subscriptions?"))return Response.json(paid?[{plan:"monthly",status:"active",expires_at:new Date(now+86400000).toISOString()}]:[]);
   throw Error("Unexpected request");
  }));
  const env={SM_TELEGRAM_PIX_BRIDGE_SECRET:secret,NEW_ASAAS_DB:{prepare(sql:string){return {bind(){return {first:async()=>sql.includes("activation_trial_claims")?{identity_hash:hash,expires_at_ms:expires}:sql.includes("COUNT(*)")?{n:count}:null}}}}}};
  const access=async()=>{const res=await worker.fetch(new Request(endpoint+"/v1/pix/access",{headers:{authorization:"Bearer "+"a".repeat(40),"x-sm-public-key":"b".repeat(20),origin:"https://streammonitor.site"}}),env);expect(res.status).toBe(200);return res.json();};
  try{
   // The free trial activation is switched off: a new signup gets no app activation.
   expect(await access()).toMatchObject({kind:"inactive",allowed:false});
   count=1;
   expect(await access()).toMatchObject({kind:"inactive",allowed:false});
   paid=true;
   expect(await access()).toMatchObject({kind:"paid",allowed:true});
  }finally{vi.restoreAllMocks();vi.unstubAllGlobals();}
 });
});
