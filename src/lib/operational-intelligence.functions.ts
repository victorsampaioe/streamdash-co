import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  SUPPLIERS, describeNetwork, extractHostname, registrationDomain, parseDomainExpiry,
  domainExpiryLabel, normalizeSupplier, type ObservedServer, type ObservedIncident,
} from "./operational-intelligence-core";

/**
 * All account-specific queries are authorized server-side and tenant scoped.
 * The page adds no writes to the legacy database.
 * Network signals are only correlated using first-party server measurements.
 */
export const getOperationalIntelligence = createServerFn({method:"GET"})
  .middleware([requireSupabaseAuth])
  .handler(async ({context}) => {
    const {data:servers,error:serversError} = await context.supabase
      .from("servers")
      .select("id,name,host,current_status,dns_status,ssl_days_remaining,last_checked_at,monitoring_paused")
      .eq("owner_id",context.userId).order("name").limit(250);
    if(serversError)throw new Error("Não foi possível consultar os servidores autorizados.");
    const list=(servers??[]) as ObservedServer[];
    const ids=list.map(s=>s.id);
    let incidents:ObservedIncident[]=[];
    if(ids.length){
      const {data,error}=await context.supabase.from("incidents")
        .select("id,server_id,started_at,ended_at,incident_type,reason")
        .in("server_id",ids).order("started_at",{ascending:false}).limit(70);
      if(error)throw new Error("Não foi possível consultar o histórico de incidentes.");
      incidents=(data??[]) as ObservedIncident[];
    }
    return {
      servers:list.map(x=>({
        id:x.id,name:x.name,host:x.host,current_status:x.current_status,
        dns_status:x.dns_status,ssl_days_remaining:x.ssl_days_remaining,
        last_checked_at:x.last_checked_at,monitoring_paused:x.monitoring_paused,
      })), incidents,
      network:describeNetwork(list),
      networkDataLicense:"Sinais BGP externos ainda não habilitados para uso comercial.",
      incidentWorkflow:"diagnóstico → revisão → comunicação → recuperação",
      generatedAt:new Date().toISOString(),
    };
  });

export const getOfficialSupplierStatuses=createServerFn({method:"GET"})
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const now=new Date().toISOString();
    return await Promise.all(SUPPLIERS.map(async (supplier) => {
      try {
        const response=await fetch(supplier.api,{
          headers:{"accept":"application/json"},
          redirect:"error",cache:"no-store",signal:AbortSignal.timeout(7000),
        });
        if(!response.ok || !(response.headers.get("content-type")||"").includes("json"))
          throw new Error("status_endpoint_unavailable");
        if(Number(response.headers.get("content-length")||0)>500_000)
          throw new Error("status_response_oversize");
        const raw=await response.text();
        if(raw.length>500_000)throw new Error("status_response_oversize");
        return normalizeSupplier(JSON.parse(raw),supplier,now);
      } catch {
        return {
          id:supplier.id,name:supplier.name,indicator:"unknown",label:"Não foi possível consultar",
          incidents:[] as Array<{title:string;status:string;updatedAt:string|null}>,
          checkedAt:now,updatedAt:null,pageUrl:supplier.page,available:false,
        };
      }
    }));
  });

const inputSchema=z.object({serverId:z.string().uuid()});
type DnsAnswer={name:string;type:number;TTL:number;data:string};
async function dnsLookup(host:string,type:string){
  try {
    const url="https://cloudflare-dns.com/dns-query?name="+encodeURIComponent(host)+"&type="+type;
    const response=await fetch(url,{
      headers:{Accept:"application/dns-json"},redirect:"error",
      cache:"no-store",signal:AbortSignal.timeout(6500),
    });
    if(!response.ok)throw new Error("dns_error");
    const payload=await response.json() as {Status?:number;AD?:boolean;Answer?:DnsAnswer[]};
    return {
      status:Number.isInteger(payload.Status)?payload.Status:null,
      validatedByResolver:payload.AD===true,
      answers:Array.isArray(payload.Answer)?payload.Answer.slice(0,12).map(a=>({
        value:String(a.data||"").slice(0,200),ttl:Number(a.TTL||0),
      })):[],
    };
  }catch{return {status:null,validatedByResolver:false,answers:[] as Array<{value:string;ttl:number}>};}
}
export const inspectOwnDomain=createServerFn({method:"POST"})
  .middleware([requireSupabaseAuth])
  .inputValidator((raw:{serverId:string})=>inputSchema.parse(raw))
  .handler(async ({context,data})=>{
    const {data:server,error}=await context.supabase.from("servers")
      .select("id,name,host,ssl_days_remaining")
      .eq("owner_id",context.userId).eq("id",data.serverId).maybeSingle();
    if(error||!server)throw new Error("Servidor não encontrado na sua conta.");
    const host=extractHostname(server.host);
    if(!host)throw new Error("Este servidor não possui um domínio público válido para essa consulta.");
    const registered=registrationDomain(host);
    const [a,ns,ds,rdap]=await Promise.all([
      dnsLookup(host,"A"),dnsLookup(registered,"NS"),dnsLookup(registered,"DS"),
      (async()=>{
        try{
          const response=await fetch("https://rdap.org/domain/"+encodeURIComponent(registered),{
            headers:{Accept:"application/rdap+json, application/json"},redirect:"follow",
            cache:"no-store",signal:AbortSignal.timeout(9000)
          });
          if(!response.ok)throw new Error("rdap_unavailable");
          if(Number(response.headers.get("content-length")||0)>200_000)
            throw new Error("rdap_oversize");
          const raw=await response.text();
          if(raw.length>200_000)throw new Error("rdap_oversize");
          const json=JSON.parse(raw) as {events?:unknown;status?:string[]};
          return {expiration:parseDomainExpiry(json.events),states:Array.isArray(json.status)?json.status.slice(0,8):[]};
        }catch{return {expiration:null,states:[] as string[]};}
      })()
    ]);
    return {
      serverId:server.id,serverName:server.name,host,registeredDomain:registered,
      expiration:rdap.expiration,expirationText:domainExpiryLabel(rdap.expiration),
      registrationStatuses:rdap.states,
      sslDaysRemaining:typeof server.ssl_days_remaining==="number"?server.ssl_days_remaining:null,
      sslSource:"última medição gravada pelo monitoramento atual, não um novo teste TLS",
      dns:{a,ns,ds},
      dnssecNotice:ds.answers.length
        ?"Há registro DS publicado; não equivale a auditoria completa de DNSSEC."
        :"Nenhum registro DS foi localizado nesta consulta; isso não comprova falha de DNSSEC.",
      checkedAt:new Date().toISOString(),
    };
  });

export const auditOwnHelpLinks=createServerFn({method:"GET"})
  .middleware([requireSupabaseAuth])
  .handler(async ({context})=>{
    const {data:settings,error}=await (context.supabase as any)
      .from("reseller_help_settings").select("slug,enabled")
      .eq("owner_id",context.userId).maybeSingle();
    if(error)throw new Error("Não foi possível verificar sua página de ajuda.");
    const slug=String(settings?.slug||"");
    if(!settings?.enabled||!/^[a-z0-9-]{2,45}$/.test(slug)){
      return {configured:false,checkedAt:new Date().toISOString(),results:[],message:"Configure primeiro sua Central de Ajuda pública."};
    }
    // Audit only a validated Stream Monitor page. Never fetch arbitrary user-supplied hosts.
    const base="https://streammonitor.site/ajuda/"+slug;
    const response=await fetch(base,{method:"GET",redirect:"error",
      signal:AbortSignal.timeout(7500),headers:{Accept:"text/html"}});
    if(!response.ok)throw new Error("Sua Central de Ajuda não respondeu normalmente.");
    if(Number(response.headers.get("content-length")||0)>300_000)
      throw new Error("Página muito grande para o teste gratuito.");
    const html=await response.text();
    if(html.length>300_000)throw new Error("Página muito grande para o teste gratuito.");
    const links=new Set<string>();
    for(const m of html.matchAll(/href\s*=\s*["']([^"'#]{1,250})["']/gi)){
      try {
        const u=new URL(m[1],base);
        if(u.origin==="https://streammonitor.site"&&
           !u.pathname.startsWith("/api/")&&links.size<8)links.add(u.pathname+u.search);
      }catch{}
    }
    const results=await Promise.all([...links].map(async path=>{
      try {
        const r=await fetch("https://streammonitor.site"+path,{
          method:"HEAD",redirect:"manual",signal:AbortSignal.timeout(5500)});
        return {path,status:r.status,classification:r.status===405?"não testável por HEAD":
          r.status>=400?"possível link quebrado":r.status>=300?"redirecionamento":"respondendo"};
      }catch{return {path,status:null,classification:"não foi possível verificar"};}
    }));
    return {configured:true,checkedAt:new Date().toISOString(),page:base,
      results,message:"Auditoria leve de links internos da sua página; resultados não são prova de indisponibilidade externa."};
  });
