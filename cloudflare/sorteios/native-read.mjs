// Staging-only reader. Uses existing raffle D1, never performs mutations.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEADERS={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"};
const json=(data,status=200)=>Response.json(data,{status,headers:HEADERS});
const fail=(status,error)=>json({error},status);
const OPEN="a.cancelled_at IS NULL AND julianday(a.published_at)<=julianday('now') AND julianday(d.opens_at)<=julianday('now') AND julianday('now')<julianday(d.closes_at)";
async function core(request,env,path){
 const r=await env.CORE.fetch(new Request(new URL(path,request.url),{headers:{cookie:request.headers.get("cookie")||"",Accept:"application/json"}}));
 if(!r.ok)return {status:r.status};
 return {status:200,body:await r.json()};
}
export async function nativeRaffleRead(request,env,url,action){
 if(request.method!=="GET")return fail(405,"read_only");
 if(!["access","drafts","open","history"].includes(action))return fail(404,"not_found");
 if(action==="history"?(!/^\?page=(0|[1-9]\d{0,3})$/.test(url.search)||Number(url.searchParams.get("page"))>1000):!!url.search)return fail(400,"invalid_query");
 if(!env.CORE||!env.RAFFLES)return fail(503,"raffles_unavailable");
 const s=await core(request,env,"/auth/me");
 if(s.status!==200)return fail(s.status===401?401:503,"authentication_required");
 const id=s.body?.user?.id,roles=s.body?.roles;
 if(typeof id!=="string"||!UUID.test(id)||!Array.isArray(roles))return fail(401,"authentication_required");
 const a=await core(request,env,"/v1/account/access");
 if(a.status!==200||a.body?.ok!==true||a.body?.mode!=="STAGING_READ_ONLY"||a.body?.authoritative!==false||!["admin","subscription_active","reseller_credits","inactive","referral_verification_required"].includes(a.body.state))return fail(503,"access_snapshot_unavailable");
 const admin=roles.includes("admin")&&a.body.state==="admin";
 if(action==="access")return json({admin});
 if(action==="drafts"&&!admin)return fail(403,"admin_required");
 async function q(sql,...params){
  const statement=env.RAFFLES.prepare(sql);
  const r=await (params.length?statement.bind(...params):statement).all();
  if(!r.success||!Array.isArray(r.results))throw Error("raffle_read_failed");
  return r.results;
 }
 if(action==="drafts")return json(await q("SELECT d.id,d.title,d.prize,d.description,d.opens_at,d.closes_at,d.draw_at,d.regulation,d.cover_image,d.created_at,CASE WHEN r.draft_id IS NOT NULL THEN 'drawn' WHEN p.cancelled_at IS NOT NULL THEN 'cancelled' WHEN p.draft_id IS NOT NULL THEN 'published' ELSE 'draft' END AS status,r.winner_display_name,(SELECT count(*) FROM raffle_confirmations e WHERE e.draft_id=d.id) AS confirmed_count FROM raffle_drafts d LEFT JOIN raffle_publications p ON p.draft_id=d.id LEFT JOIN raffle_results r ON r.draft_id=d.id ORDER BY d.created_at DESC LIMIT 30"));
 if(action==="open")return json({eligible:false,campaigns:await q("SELECT d.id,d.title,d.prize,d.description,d.opens_at,d.closes_at,d.draw_at,d.cover_image,d.regulation,EXISTS(SELECT 1 FROM raffle_confirmations e WHERE e.draft_id=d.id AND e.user_id=?) AS confirmed,(SELECT count(*) FROM raffle_confirmations e WHERE e.draft_id=d.id) AS confirmed_count FROM raffle_drafts d JOIN raffle_publications a ON a.draft_id=d.id WHERE "+OPEN+" ORDER BY d.closes_at LIMIT 15",id)});
 return json(await q("SELECT d.id,d.title,d.prize,d.description,d.cover_image,d.closes_at,d.draw_at,(SELECT count(*) FROM raffle_confirmations e WHERE e.draft_id=d.id) AS confirmed_count,r.winner_display_name,r.recorded_at,CASE WHEN p.cancelled_at IS NOT NULL THEN 'cancelled' WHEN r.draft_id IS NOT NULL THEN 'drawn' WHEN julianday(d.draw_at)<=julianday('now') AND NOT EXISTS(SELECT 1 FROM raffle_confirmations e WHERE e.draft_id=d.id) THEN 'empty' ELSE 'awaiting' END AS status FROM raffle_drafts d JOIN raffle_publications p ON p.draft_id=d.id LEFT JOIN raffle_results r ON r.draft_id=d.id WHERE p.cancelled_at IS NOT NULL OR julianday(d.closes_at)<=julianday('now') ORDER BY d.draw_at DESC,d.id LIMIT 8 OFFSET ?",Number(url.searchParams.get("page"))*8));
}
