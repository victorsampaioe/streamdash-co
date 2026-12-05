const ROOT="/cf-api/v1/admin/audit-lab";
const HEADERS={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"};
const json=(b,status=200)=>Response.json(b,{status,headers:HEADERS});
const fail=(status,error)=>json({error},status);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TARGETS=[{label:"Página principal",url:"https://streammonitor.site/"},{label:"Login e autenticação",url:"https://streammonitor.site/auth"},{label:"Status da API",url:"https://streammonitor.site/api/public/health"}];
async function actor(request,env,url,mutation){
 const h={cookie:request.headers.get("cookie")||"",Accept:"application/json"};
 if(mutation)h["x-csrf-token"]=request.headers.get("x-csrf-token")||"";
 const r=await env.CORE.fetch(new Request(new URL(mutation?"/auth/authorize":"/auth/me",url.origin),{method:mutation?"POST":"GET",headers:h}));
 if(!r.ok)return null;
 const s=await r.json();
 if(!UUID.test(s?.user?.id||"")||!Array.isArray(s.roles)||!s.roles.includes("admin"))return null;
 const a=await env.CORE.fetch(new Request(new URL("/v1/account/access",url.origin),{headers:{cookie:h.cookie,Accept:"application/json"}}));
 if(!a.ok)return null;
 const v=await a.json();
 return v.ok===true&&v.mode==="STAGING_READ_ONLY"&&v.authoritative===false&&v.state==="admin"?s.user.id:null;
}
async function boundedText(response){
 if(!response.body)return "";
 const reader=response.body.getReader(),decoder=new TextDecoder();
 let n=0,out="";
 try{while(n<262144){const {done,value}=await reader.read();if(done)break;const part=value.slice(0,262144-n);n+=part.length;out+=decoder.decode(part,{stream:true});}return out+decoder.decode();}
 finally{await reader.cancel().catch(()=>{});}
}
export async function probeTarget(target,fetchImpl=fetch){
 const start=Date.now();let status="unavailable",httpStatus=null,diagnostic="audit_network_unavailable";
 try{
  const r=await fetchImpl(target.url,{method:"GET",redirect:"manual",headers:{Accept:target.url.endsWith("/api/public/health")?"application/json":"text/html","User-Agent":"StreamMonitorNativeAudit/1.0"},signal:AbortSignal.timeout(12000)});
  httpStatus=r.status;
  const body=await boundedText(r);
  const expected=target.url.endsWith("/api/public/health")?/"status"\s*:\s*"ok"/.test(body):/<html\b/i.test(body)&&/<body\b/i.test(body);
  status=r.ok&&expected?"partial":r.status>=400?"failed":"unavailable";
  diagnostic=status==="partial"?"http_only_no_browser_capture":status==="failed"?"http_"+r.status+"_or_invalid_body":"browser_invalid_response";
 }catch(e){diagnostic=e?.name==="TimeoutError"||e?.name==="AbortError"?"audit_request_timeout":"audit_network_unavailable";}
 return {...target,checkId:crypto.randomUUID(),status,httpStatus,durationMs:Math.max(1,Date.now()-start),screenshot:false,mode:"http",diagnostic};
}
export async function nativeAuditLab(request,env,url,fetchImpl=fetch){
 if(env.NATIVE_AUDIT_LAB_ENABLED!=="true"||!env.CORE||!env.MIGRATION_DB)return fail(503,"audit_lab_unconfigured");
 if(url.search)return fail(400,"invalid_query");
 const mutation=url.pathname===ROOT+"/run"&&request.method==="POST";
 if(!mutation&&!(url.pathname===ROOT&&request.method==="GET"))return fail(405,"method_not_allowed");
 if(mutation&&(request.headers.get("origin")!==url.origin||request.headers.get("sec-fetch-site")==="cross-site"||!request.headers.get("x-csrf-token")))return fail(403,"origin_denied");
 const id=await actor(request,env,url,mutation);if(!id)return fail(403,"admin_required");
 const db=env.MIGRATION_DB;
 if(!mutation){
  const r=await db.prepare("SELECT id,label,target_url,status,http_status,duration_ms,NULL AS screenshot_storage_path,checked_at,diagnostic,'http' AS probe_mode FROM migration_audit_lab_checks WHERE owner_id=? ORDER BY checked_at DESC LIMIT 75").bind(id).all();
  if(!r.success||!Array.isArray(r.results))return fail(503,"history_unavailable");
  return json({mode:"STAGING_HTTP_ONLY",records:r.results});
 }
 const length=Number(request.headers.get("content-length")||0);if(length>64)return fail(413,"invalid_body");
 const raw=await request.text();if(raw.trim()!=="{}")return fail(400,"invalid_body");
 const now=Date.now();
 const lock=await db.prepare("INSERT INTO migration_audit_lab_limits(owner_id,last_run_ms) VALUES(?,?) ON CONFLICT(owner_id) DO UPDATE SET last_run_ms=excluded.last_run_ms WHERE migration_audit_lab_limits.last_run_ms<=? RETURNING last_run_ms").bind(id,now,now-60000).first();
 if(!lock)return fail(429,"audit_rate_limit");
 const results=await Promise.all(TARGETS.map(t=>probeTarget(t,fetchImpl)));
 const statements=results.map(r=>db.prepare("INSERT INTO migration_audit_lab_checks(id,owner_id,label,target_url,status,http_status,duration_ms,diagnostic,checked_at) VALUES(?,?,?,?,?,?,?,?,?)").bind(r.checkId,id,r.label,r.url,r.status,r.httpStatus,r.durationMs,r.diagnostic,new Date().toISOString()));
 const saved=await db.batch(statements);
 if(saved.length!==statements.length||saved.some(r=>r.success!==true||r.meta?.changes!==1))return fail(503,"audit_save_failed");
 return json({results,mode:"http"});
}
