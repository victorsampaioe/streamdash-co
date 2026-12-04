// Collective read-only radar. No host, server or owner identifiers cross the API.
const PRIVATE={"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff"};
const fail=status=>Response.json({error:"unavailable"},{status,headers:PRIVATE});
export const MIN_TARGETS=10;
const WINDOW=5*60_000;
const REGIONS=new Set(["sa-east-1","us-east-1","eu-central-1","ap-northeast-1","GRU","IAD","FRA","NRT"]);
export function summarize(row){
 const total=row?.total,healthy=row?.healthy,down=row?.down,degraded=row?.degraded;
 if(![total,healthy,down,degraded].every(v=>Number.isSafeInteger(v)&&v>=0)||total<MIN_TARGETS||healthy+down+degraded>total)return null;
 const unknown=total-healthy-down-degraded;
 return {total,healthy,down,degraded,unknown,availability:healthy+down+degraded>=MIN_TARGETS?Math.round(1000*healthy/(healthy+down+degraded))/10:null};
}
export async function radarBrasilRead(request,env,url,now=Date.now()){
 if(request.method!=="GET")return fail(405);
 if(url.search)return fail(400);
 if(!env.CORE||!env.DNS_DB)return fail(503);
 const headers={cookie:request.headers.get("cookie")||"",Accept:"application/json"};
 const auth=await env.CORE.fetch(new Request(new URL("/auth/me",url.origin),{headers}));
 if(!auth.ok)return fail(auth.status===401?401:503);
 const session=await auth.json();
 if(typeof session?.user?.id!=="string"||!session.user.id)return fail(401);
 const access=await env.CORE.fetch(new Request(new URL("/v1/account/access",url.origin),{headers}));
 if(!access.ok)return fail(access.status===401?401:503);
 const a=await access.json();
 if(a.ok!==true||a.mode!=="STAGING_READ_ONLY"||a.authoritative!==false)return fail(503);
 if(!["admin","reseller_credits","subscription_active"].includes(a.state))return fail(403);
 return readRadarBrasilAggregate(env,now);
}
export async function readRadarBrasilAggregate(env,now=Date.now()){
 // Deduplicate by host; contradictory results are inconclusive, not proof of a fault.
 const dnsSQL=`WITH per_host AS (
 SELECT lower(trim(t.host)) host,
 CASE WHEN min(c.status)=max(c.status) THEN min(c.status) ELSE 'unknown' END status
 FROM dns_current c JOIN dns_targets t ON t.server_id=c.server_id
 WHERE t.active=1 AND c.checked_at_ms BETWEEN ? AND ? AND c.checked_at_ms>=t.updated_at_ms
 AND length(trim(t.host))>0 GROUP BY lower(trim(t.host)))
 SELECT count(*) total,coalesce(sum(status='ok'),0) healthy,coalesce(sum(status='down'),0) down,0 degraded FROM per_host`;
 // Each configured probe code is a measurement vantage, NOT a residential ISP or verified geography.
 // Latest observation for each active target and probe; do not count repeated tests as separate targets.
 const httpSQL=`WITH ranked AS (
 SELECT h.region_code,h.status,lower(trim(t.host)) host,
 row_number() OVER(PARTITION BY h.region_code,h.server_id ORDER BY h.checked_at_ms DESC,h.id DESC) rn
 FROM edge_http_samples h JOIN dns_targets t ON t.server_id=h.server_id
 WHERE t.active=1 AND h.checked_at_ms BETWEEN ? AND ? AND h.checked_at_ms>=t.updated_at_ms
 AND length(trim(t.host))>0),
 per_host AS (SELECT region_code,host,CASE WHEN min(status)=max(status) THEN min(status) ELSE 'unknown' END status
 FROM ranked WHERE rn=1 GROUP BY region_code,host)
 SELECT region_code,count(*) total,coalesce(sum(status='up'),0) healthy,coalesce(sum(status='down'),0) down,
 coalesce(sum(status='degraded'),0) degraded FROM per_host GROUP BY region_code LIMIT 32`;
 const result=await env.DNS_DB.batch([env.DNS_DB.prepare(dnsSQL).bind(now-WINDOW,now),env.DNS_DB.prepare(httpSQL).bind(now-WINDOW,now)]);
 if(result.length!==2||result.some(r=>!r.success||!Array.isArray(r.results)))return fail(503);
 const dns=summarize(result[0].results[0]);
 const probes=result[1].results.flatMap(r=>{const summary=summarize(r);return REGIONS.has(r.region_code)&&summary?[{code:r.region_code,...summary}]:[]});
 return Response.json({ok:true,asOf:new Date(now).toISOString(),windowMinutes:5,dns,probes,ispCoverage:"unavailable",diagnosis:"observations_only"},{headers:PRIVATE});
}
