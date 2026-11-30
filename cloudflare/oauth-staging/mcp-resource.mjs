import {eligible,writeEnabled} from "./consent.mjs";
import {writeTools,runWriteTool,readPilotRegistry} from "./dns-write-pilot.mjs";
const STATUS=["up","down","degraded","unknown"];
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const schema=(properties={})=>({type:"object",properties,additionalProperties:false});
const tool=(name,description,properties)=>({name,description,inputSchema:schema(properties),annotations:{readOnlyHint:true,idempotentHint:true,openWorldHint:false}});
export const tools=[
 tool("get_account_info","Consulta informações básicas da conta autenticada no piloto.",{}),
 tool("list_dns","Lista servidores próprios no último espelho validado. Não é uma medição em tempo real.",{status:{type:"string",enum:STATUS}}),
 tool("get_dns_status","Consulta o estado espelhado de um servidor próprio, por ID ou nome exato; histórico detalhado não disponível no piloto.",{id:{type:"string",format:"uuid"},name:{type:"string",maxLength:200}}),
 tool("get_subscription","Consulta o plano e validade no último espelho validado.",{}),
 tool("list_alerts","Lista incidentes espelhados dos servidores próprios, sem detalhes privados.",{hours:{type:"integer",minimum:1,maximum:720},only_open:{type:"boolean"}}),
 tool("generate_report","Relatório de incidentes históricos e distribuição do estado atual dos servidores próprios. Latência HTTP não disponível nesta fase.",{days:{type:"integer",minimum:1,maximum:90}})
];
function validArgs(name,args){
 if(!args||typeof args!=="object"||Array.isArray(args))return false;
 const keys=Object.keys(args);
 if(name==="list_dns")return keys.every(k=>k==="status")&&(!("status" in args)||STATUS.includes(args.status));
 if(name==="get_dns_status")return keys.length===1&&(keys[0]==="id"?typeof args.id==="string"&&UUID.test(args.id):keys[0]==="name"&&typeof args.name==="string"&&args.name.trim().length>0&&args.name.length<=200);
 if(name==="list_alerts")return keys.every(k=>["hours","only_open"].includes(k))&&(!("hours" in args)||Number.isInteger(args.hours)&&args.hours>=1&&args.hours<=720)&&(!("only_open" in args)||typeof args.only_open==="boolean");
 if(name==="generate_report")return keys.every(k=>k==="days")&&(!("days" in args)||Number.isInteger(args.days)&&args.days>=1&&args.days<=90);
 return keys.length===0;
}
async function fresh(db,module){
 const r=await db.prepare("SELECT last_checked_at FROM migration_module_audit WHERE module=? AND status='metadata_synced' AND source_count=edge_count AND julianday(last_checked_at) BETWEEN julianday('now','-30 minutes') AND julianday('now','+1 minute')").bind("auto_shadow_"+module).first();
 if(!r?.last_checked_at)throw Error("Espelho desatualizado; tente novamente.");
 return r.last_checked_at;
}
const output=data=>({content:[{type:"text",text:JSON.stringify(data)}],structuredContent:data});
const failure=message=>({content:[{type:"text",text:message}],isError:true});
export async function runReadTool(env,owner,name,args={},check=eligible){
 if(typeof owner!=="string"||!UUID.test(owner)||!await check(env,owner))return failure("Acesso indisponível para esta conta.");
 if(!tools.some(t=>t.name===name)||!validArgs(name,args))return failure("Ferramenta ou parâmetros inválidos.");
 const db=env.MIGRATION_DB;
 try{
  if(name==="get_account_info"){
   const synced_at=await fresh(db,"auth_users");
   const r=await db.prepare("SELECT user_id,email FROM migration_auth_accounts_stage a WHERE a.user_id=? AND disabled=0 AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='auth_users' AND t.source_id=a.user_id)").bind(owner).first();
   return r?output({account:r,synced_at,mode:"STAGING_READ_ONLY"}):failure("Conta indisponível.");
  }
  if(name==="get_subscription"){
   const synced_at=await fresh(db,"subscriptions");
   const rows=await db.prepare("SELECT plan,status,started_at,expires_at FROM migration_subscriptions_stage s WHERE user_id=? AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='subscriptions' AND t.source_id=s.subscription_id) LIMIT 2").bind(owner).all();
   if(!rows.success||rows.results.length>1)return failure("Assinatura indisponível.");
   return output({subscription:rows.results[0]??null,synced_at,mode:"STAGING_READ_ONLY",renewal_url:"https://streammonitor.site/app/subscription"});
  }
  const synced_at=await fresh(db,"servers");
  if(name==="list_alerts"||name==="generate_report"){
   const incidents_synced_at=await fresh(db,"mcp_incidents");
   const owned="s.owner_id=? AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='servers' AND t.source_id=s.server_id)";
   const visibleIncident="NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='mcp_incidents' AND t.source_id=i.id)";
   const now=new Date().toISOString();
   if(name==="list_alerts"){
    const hours=args.hours??24,since=new Date(Date.now()-hours*3600000).toISOString();
    const r=await db.prepare("SELECT i.id,i.server_id,s.name AS server_name,i.started_at,i.ended_at,i.incident_type FROM migration_mcp_incidents_stage i JOIN migration_servers_stage s ON s.server_id=i.server_id WHERE "+owned+" AND "+visibleIncident+" AND julianday(i.started_at)>=julianday(?) AND julianday(i.started_at)<=julianday(?)"+(args.only_open?" AND i.ended_at IS NULL":"")+" ORDER BY julianday(i.started_at) DESC,i.id LIMIT 201").bind(owner,since,now).all();
    if(!r.success)return failure("Consulta de incidentes indisponível.");
    return output({incidents:r.results.slice(0,200),truncated:r.results.length>200,period_hours:hours,synced_at,incidents_synced_at,mode:"STAGING_READ_ONLY"});
   }
   const days=args.days??7,since=new Date(Date.now()-days*86400000).toISOString();
   const rows=await db.batch([
    db.prepare("SELECT current_status AS status,COUNT(*) AS total FROM migration_servers_stage s WHERE "+owned+" GROUP BY current_status").bind(owner),
    db.prepare("SELECT COUNT(*) AS total FROM migration_mcp_incidents_stage i JOIN migration_servers_stage s ON s.server_id=i.server_id WHERE "+owned+" AND "+visibleIncident+" AND i.incident_type='server' AND julianday(i.started_at)>=julianday(?) AND julianday(i.started_at)<=julianday(?)").bind(owner,since,now),
    db.prepare("SELECT s.server_id AS id,s.name,COUNT(i.id) AS incidents FROM migration_servers_stage s LEFT JOIN migration_mcp_incidents_stage i ON i.server_id=s.server_id AND "+visibleIncident+" AND i.incident_type='server' AND julianday(i.started_at)>=julianday(?) AND julianday(i.started_at)<=julianday(?) WHERE "+owned+" GROUP BY s.server_id,s.name ORDER BY incidents DESC,s.name,s.server_id LIMIT 10").bind(since,now,owner)
   ]);
   if(rows.length!==3||rows.some(r=>!r.success))return failure("Relatório indisponível.");
   const by_status=Object.fromEntries(STATUS.map(k=>[k,0]));for(const r of rows[0].results){if(!STATUS.includes(r.status)||!Number.isSafeInteger(r.total)||r.total<0)return failure("Estado dos servidores indisponível.");by_status[r.status]=r.total;}
   return output({period_days:days,total_dns:Object.values(by_status).reduce((a,b)=>a+b,0),by_status,total_incidents:rows[1].results[0]?.total??null,top_unstable:rows[2].results,average_latency_ms:null,latency_available:false,synced_at,incidents_synced_at,mode:"STAGING_READ_ONLY"});
  }
  const filter=name==="get_dns_status"?(args.id?" AND s.server_id=?":" AND s.name=?"):args.status?" AND s.current_status=?":"";
  const param=name==="get_dns_status"?(args.id??args.name):args.status;
  const q=db.prepare("SELECT server_id AS id,name,category,current_status,dns_status,health_score,monitoring_paused,updated_at FROM migration_servers_stage s WHERE owner_id=? AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='servers' AND t.source_id=s.server_id)"+filter+" ORDER BY name,server_id LIMIT "+(name==="get_dns_status"?2:201));
  const rows=await q.bind(owner,...(filter?[param]:[])).all();
  if(!rows.success)return failure("Consulta indisponível.");
  if(name==="get_dns_status"){
   if(rows.results.length!==1)return failure("Servidor não encontrado ou nome ambíguo.");
   return output({server:rows.results[0],synced_at,mode:"STAGING_READ_ONLY",history_available:false});
  }
  if(rows.results.length>200)return failure("Limite de resultados atingido; filtre por estado.");
  return output({servers:rows.results,count:rows.results.length,synced_at,mode:"STAGING_READ_ONLY"});
 }catch{return failure("Consulta temporariamente indisponível.");}
}
const response=(data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
const rpcError=(id,code,message)=>response({jsonrpc:"2.0",id,error:{code,message}});
const PROTOCOLS=["2025-11-25","2025-06-18","2025-03-26"];
export async function handlePilotMcp(request,env,ctx,check=eligible){
 const u=new URL(request.url),owner=ctx?.props?.userId;
 if(u.origin!=="https://staging.streammonitor.site"||u.pathname!=="/mcp-pilot"||u.search)return response({error:"not_found"},404);
 if(env.MIGRATION_OAUTH_PILOT!=="true"||!ctx?.auth?.scope?.includes("mcp:read")||!await check(env,owner))return response({error:"insufficient_scope"},403);
 if(request.headers.get("origin")&&request.headers.get("origin")!==u.origin)return response({error:"invalid_origin"},403);
 if(request.method!=="POST")return new Response(null,{status:405,headers:{Allow:"POST","Cache-Control":"no-store"}});
 const reader=request.body?.getReader();if(!reader)return rpcError(null,-32700,"Parse error");
 const decoder=new TextDecoder();let raw="",size=0;
 for(;;){const p=await reader.read();if(p.done)break;size+=p.value.byteLength;if(size>32768){await reader.cancel();return response({error:"too_large"},413);}raw+=decoder.decode(p.value,{stream:true});}
 let m;try{m=JSON.parse(raw+decoder.decode());}catch{return rpcError(null,-32700,"Parse error");}
 if(!m||Array.isArray(m)||m.jsonrpc!=="2.0"||typeof m.method!=="string"||("id" in m&&typeof m.id!=="string"&&typeof m.id!=="number"))return rpcError(null,-32600,"Invalid Request");
 if(!("id" in m))return new Response(null,{status:202});
 const result=(r)=>response({jsonrpc:"2.0",id:m.id,result:r});
 if(m.method==="initialize")return result({protocolVersion:PROTOCOLS.includes(m.params?.protocolVersion)?m.params.protocolVersion:PROTOCOLS[0],capabilities:{tools:{listChanged:false}},serverInfo:{name:"stream-monitor-pilot",version:"0.1.0"},instructions:"Homologação. Dados espelhados, não monitoramento em tempo real. Escrita, quando expressamente autorizada, é restrita a registros sintéticos .test."});
 if(m.method==="ping")return result({});
 const canWrite=ctx.auth.scope.includes("mcp:write")&&writeEnabled(env,owner);
 if(m.method==="tools/list")return result({tools:canWrite?[...tools,...writeTools]:tools});
 if(m.method==="tools/call"){
  if(typeof m.params?.name!=="string")return rpcError(m.id,-32602,"Invalid params");
  const name=m.params.name,args=m.params.arguments??{};
  if(writeTools.some(t=>t.name===name))return result(await runWriteTool(env,owner,name,args,ctx.auth.scope,check));
  if(canWrite&&name==="get_dns_status"&&validArgs(name,args)&&args.id){
   try{const records=await readPilotRegistry(env,owner,args.id);if(records.length===1)return result(output({server:records[0],mode:"STAGING_SYNTHETIC",history_available:false}));}catch{return result(failure("Registro de teste indisponível."));}
  }
  const r=await runReadTool(env,owner,name,args,check);
  if(canWrite&&name==="list_dns"&&!r.isError){
   try{return result(output({...r.structuredContent,pilot_servers:!args.status||args.status==="unknown"?await readPilotRegistry(env,owner):[],pilot_note:"Registros sintéticos, sem monitoramento."}));}catch{return result(failure("Registro de teste indisponível."));}
  }
  return result(r);
 }
 return rpcError(m.id,-32601,"Method not found");
}
