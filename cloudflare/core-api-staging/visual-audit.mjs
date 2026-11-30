import {handleAccessRead} from "./access-read.mjs";
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const H={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
const reply=(body,status=200)=>Response.json(body,{status,headers:H});
const base="https://streammonitor.site";
const targets=[{label:"Página principal",url:base+"/"},{label:"Login e autenticação",url:base+"/auth"},{label:"Status da API",url:base+"/api/public/health"}];
function allowedTarget(value){try{const u=new URL(value);return u.origin===base&&!u.username&&!u.password&&!u.search&&!u.hash&&(["/","/auth","/api/public/health"].includes(u.pathname)||/^\/ajuda\/[a-z0-9-]{2,40}$/.test(u.pathname));}catch{return false;}}
export function classifyProbe(httpStatus,expected,error){
 if(error||httpStatus===null)return {status:"unavailable",diagnostic:error||"audit_network_unavailable"};
 if(httpStatus>=200&&httpStatus<300&&expected)return {status:"partial",diagnostic:"http_only_no_browser_capture"};
 return {status:"failed",diagnostic:"http_"+httpStatus+"_or_invalid_body"};
}
async function boundedText(r,limit=2*1024*1024){
 const rd=r.body?.getReader();if(!rd)return "";
 let n=0,s="";const decoder=new TextDecoder();
 for(;;){const x=await rd.read();if(x.done)break;n+=x.value.byteLength;if(n>limit){await rd.cancel();throw Error("body_limit");}s+=decoder.decode(x.value,{stream:true});}
 return s+decoder.decode();
}
export async function auditTarget(target,env,owner,fetchImpl=fetch){
 if(!allowedTarget(target.url))throw Error("target_invalid");
 const start=Date.now(),id=crypto.randomUUID();
 let httpStatus=null,mode="http",path=null,diagnostic=null,status="unavailable";
 try{
  // Browser capture remains optional. Credentials never leave the Worker.
  if(env.AUDIT_BROWSER_ACCOUNT_ID&&env.AUDIT_BROWSER_API_TOKEN&&env.AUDIT_ASSETS){
   try{
    const response=await fetchImpl("https://api.cloudflare.com/client/v4/accounts/"+env.AUDIT_BROWSER_ACCOUNT_ID+"/browser-rendering/snapshot",{method:"POST",headers:{authorization:"Bearer "+env.AUDIT_BROWSER_API_TOKEN,"content-type":"application/json"},body:JSON.stringify({url:target.url,formats:["content","screenshot"],screenshotOptions:{type:"png",fullPage:false},gotoOptions:{waitUntil:"domcontentloaded",timeout:15000}}),redirect:"error",signal:AbortSignal.timeout(22000)});
    if(response.ok){
     const data=JSON.parse(await boundedText(response,14*1024*1024)),code=Number(data.meta?.status);
     if(data.success===true&&Number.isInteger(code)&&code>=100&&code<=599){
      httpStatus=code;mode="browser";const content=String(data.result?.content||"");
      const expected=target.url.endsWith("/api/public/health")?/"status"\s*:\s*"ok"/.test(content):/<html\b/i.test(content)&&/<body\b/i.test(content);
      ({status,diagnostic}=classifyProbe(httpStatus,expected,null));
      const raw=data.result?.screenshot;
      if(typeof raw==="string"&&raw.length>32&&raw.length<=12*1024*1024){
       const bytes=Uint8Array.from(atob(raw),c=>c.charCodeAt(0));
       if([137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v)){
        const key="migration-staging/v1/visual-audit/"+owner+"/"+id+".png";
        await env.AUDIT_ASSETS.put(key,bytes,{httpMetadata:{contentType:"image/png"}});
        const head=await env.AUDIT_ASSETS.head(key);
        if(head?.size===bytes.length){path=key;if(status==="partial"){status="ok";diagnostic=null;}}
       }
      }
      if(status==="partial"&&!path)diagnostic="browser_screenshot_unavailable";
     }
    }
   }catch{/* Retry as an explicitly partial HTTP check. */mode="http";httpStatus=null;path=null;}
  }
  if(mode==="http"){
   const r=await fetchImpl(target.url,{method:"GET",redirect:"manual",headers:{"user-agent":"StreamMonitorVisualAudit/1.0"},signal:AbortSignal.timeout(12000)});
   httpStatus=r.status;const body=await boundedText(r);
   const expected=target.url.endsWith("/api/public/health")?/"status"\s*:\s*"ok"/.test(body):/<html\b/i.test(body)&&/<body\b/i.test(body);
   ({status,diagnostic}=classifyProbe(httpStatus,expected,null));
  }
 }catch(e){({status,diagnostic}=classifyProbe(null,false,e?.name==="TimeoutError"||e?.name==="AbortError"?"audit_request_timeout":"audit_network_unavailable"));httpStatus=null;}
 const durationMs=Math.max(1,Date.now()-start);
 const result=await env.MIGRATION_DB.prepare("INSERT INTO migration_visual_audit_pilot(id,owner_id,label,target_url,status,http_status,duration_ms,checked_at,diagnostic,probe_mode,screenshot_storage_path) VALUES(?,?,?,?,?,?,?,?,?,?,?)").bind(id,owner,target.label,target.url,status,httpStatus,durationMs,new Date().toISOString(),diagnostic,mode,path).run();
 if(!result.success)throw Error("audit_save_failed");
 return {checkId:id,label:target.label,url:target.url,status,httpStatus,durationMs,mode,screenshot:!!path,diagnostic};
}
export async function handleVisualAudit(request,env,url,fetchImpl=fetch){
 const m=/^\/cf-api\/v1\/admin\/visual-audit(?:\/(run|capture|probe))?$/.exec(url.pathname);
 if(!m||url.search&&m[1]!=="capture")return reply({error:"invalid_route"},400);
 const action=m[1]||"history",method=action==="run"||action==="probe"?"POST":"GET";
 if(request.method!==method)return reply({error:"method_not_allowed"},405);
 const authHeaders={cookie:request.headers.get("cookie")||"",Accept:"application/json"};
 const auth=await env.CORE.fetch(new Request(new URL("/auth/me",url.origin),{headers:authHeaders}));
 if(!auth.ok)return reply({error:"unauthorized"},auth.status===401?401:503);
 const session=await auth.json(),owner=session?.user?.id;
 if(typeof owner!=="string"||!UUID.test(owner)||!session.roles?.includes("admin"))return reply({error:"admin_only"},403);
 const db=env.MIGRATION_DB;if(!db)return reply({error:"unavailable"},503);
 const access=await handleAccessRead(db,owner,Date.now(),"premium");
 if(access.status!==200||access.body.state!=="admin")return reply({error:"admin_unverified"},403);
 const gate=await db.prepare("SELECT enabled FROM migration_cutover_control WHERE id=1").first();
 if(gate?.enabled!==0)return reply({error:"pilot_closed"},503);
 if(action==="history"){
  const snapshot=await db.prepare("SELECT status,source_count,edge_count,last_checked_at FROM migration_module_audit WHERE module='auto_shadow_visual_audit'").first();
  const checked=Date.parse(String(snapshot?.last_checked_at||"").replace(" ","T")+(String(snapshot?.last_checked_at||"").includes("T")?"":"Z"));
  if(snapshot?.status!=="metadata_synced"||snapshot.source_count!==snapshot.edge_count||!Number.isFinite(checked)||checked<Date.now()-1800000||checked>Date.now()+60000)return reply({error:"audit_history_stale"},503);
  const rows=await db.prepare("SELECT id,label,target_url,status,http_status,duration_ms,checked_at,diagnostic,probe_mode,NULL AS screenshot_storage_path,has_capture AS legacy_capture FROM migration_visual_audit_stage s WHERE owner_id=? AND NOT EXISTS(SELECT 1 FROM migration_shadow_tombstones t WHERE t.source_table='visual_audit' AND t.source_id=s.id) UNION ALL SELECT id,label,target_url,status,http_status,duration_ms,checked_at,diagnostic,probe_mode,CASE WHEN screenshot_storage_path IS NOT NULL THEN id ELSE NULL END,0 FROM migration_visual_audit_pilot WHERE owner_id=? ORDER BY checked_at DESC LIMIT 75").bind(owner,owner).all();
  if(!rows.success)return reply({error:"history_unavailable"},503);
  return reply({ok:true,rows:rows.results,mode:"STAGING_PILOT"});
 }
 if(action==="capture"){
  const id=url.searchParams.get("id");
  if(url.searchParams.size!==1||!UUID.test(id||""))return reply({error:"invalid_id"},400);
  const row=await db.prepare("SELECT screenshot_storage_path FROM migration_visual_audit_pilot WHERE id=? AND owner_id=?").bind(id,owner).first();
  if(row?.screenshot_storage_path!=="migration-staging/v1/visual-audit/"+owner+"/"+id+".png")return reply({error:"not_found"},404);
  const object=await env.AUDIT_ASSETS?.get(row.screenshot_storage_path);
  if(!object||object.httpMetadata?.contentType!=="image/png"||object.size>9*1024*1024)return reply({error:"capture_unavailable"},503);
  return new Response(object.body,{headers:{...H,"Content-Type":"image/png"}});
 }
 if(request.headers.get("origin")!==url.origin||request.headers.get("sec-fetch-site")==="cross-site")return reply({error:"forbidden"},403);
 const csrf=await env.CORE.fetch(new Request(new URL("/auth/csrf",url.origin),{headers:authHeaders}));
 const expected=csrf.ok?(await csrf.json()).csrf:null;
 if(typeof expected!=="string"||!/^[a-f0-9]{64}$/.test(expected)||request.headers.get("x-csrf-token")!==expected)return reply({error:"csrf_invalid"},403);
 if(action==="probe"){
  const raw=await boundedText(request,4096),data=JSON.parse(raw);
  if(!UUID.test(data?.checkId||"")||!(data.httpStatus===null||Number.isInteger(data.httpStatus)&&data.httpStatus>=100&&data.httpStatus<=599)||!Number.isInteger(data.durationMs)||data.durationMs<1||data.durationMs>60000||typeof data.hasExpectedContent!=="boolean"||!["none","browser_network_failure","browser_timeout","browser_invalid_response"].includes(data.errorCode))return reply({error:"invalid_probe"},400);
  const success=data.httpStatus!==null&&data.httpStatus>=200&&data.httpStatus<300&&data.hasExpectedContent;
  const status=success?"partial":data.httpStatus===null?"unavailable":"failed";
  const diagnostic=success?"client_http_only_no_screenshot":data.errorCode==="none"?"client_http_unexpected_content_or_status":data.errorCode;
  const result=await db.prepare("UPDATE migration_visual_audit_pilot SET status=?,http_status=?,duration_ms=?,diagnostic=?,probe_mode='client_http' WHERE id=? AND owner_id=? AND http_status IS NULL AND julianday(checked_at)>julianday('now','-5 minutes')").bind(status,data.httpStatus,data.durationMs,diagnostic,data.checkId,owner).run();
  return reply({updated:result.success&&result.meta?.changes===1,status});
 }
 const now=Date.now(),lock=await db.prepare("INSERT INTO migration_visual_audit_locks(owner_id,until_ms) VALUES(?,?) ON CONFLICT(owner_id) DO UPDATE SET until_ms=excluded.until_ms WHERE migration_visual_audit_locks.until_ms<=?").bind(owner,now+180000,now).run();
 if(!lock.success||lock.meta?.changes!==1)return reply({error:"audit_rate_limited"},429);
 const all=[...targets];
 const pages=await db.prepare("SELECT rows_json,source_time_ms FROM migration_public_reseller_pages WHERE id=1").first();
 if(pages&&Number.isSafeInteger(pages.source_time_ms)&&Math.abs(now-pages.source_time_ms)<=90000){
  const help=JSON.parse(pages.rows_json).find(x=>x.kind==="help"&&/^[a-z0-9-]{2,40}$/.test(x.slug));
  if(help)all.push({label:"Central pública de Ajuda",url:base+"/ajuda/"+help.slug});
 }
 const results=await Promise.all(all.map(t=>auditTarget(t,env,owner,fetchImpl)));
 return reply({results,mode:results.some(x=>x.mode==="browser")?"browser":"http"});
}
