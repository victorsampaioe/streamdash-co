import { createFileRoute } from "@tanstack/react-router";

/**
 * Authenticated metadata-only migration bridge.
 * Production stays authoritative. No secret, password, session, Pix payload,
 * Telegram message body, bot token, or IPTV credential is returned. Telegram registry exports only numeric private chat IDs to the authenticated migration worker.
 */
const KEY: JsonWebKey = {
  kty: "EC", crv: "P-256", key_ops: ["verify"], ext: true,
  x: "DLVOgguEOh3SHzTZJhJye_J8bj1ajUJIlGSlZjC8n_4",
  y: "GOVjeYwpDcwXAi9dA8pfZ-mpSsrT78YhDoSL4TyVoo0",
} as const;
const PATH = "/api/public/migration/shadow-metadata";
const PAGE_SIZE = 100;
const RESOURCES = [
  "auth_users", "roles", "servers", "subscriptions", "payments",
  "alert_channels", "telegram_outbox", "reseller_wallet", "reseller_credit_history", "credit_history", "payment_finance", "telegram_registry", "public_dns_directory", "public_server_status", "public_reseller_pages", "ranking_snapshot", "achievement_snapshot", "vitrine_brands", "visual_audit", "vitrine_history", "vitrine_quota", "video_models", "mcp_incidents", "reseller_site", "reseller_status", "reseller_help", "reseller_help_links", "reseller_server_public",
] as const;
type Resource = (typeof RESOURCES)[number];
const HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
  "Access-Control-Allow-Origin": "null",
};
function error(status: number, code: string) {
  return Response.json({ ok: false, error: code }, { status, headers: HEADERS });
}
async function authorized(request: Request, resource: Resource, page: number) {
  const ts = request.headers.get("x-sm-migration-time") ?? "";
  const sig = request.headers.get("x-sm-migration-signature") ?? "";
  if (!/^\d{13}$/.test(ts) || !/^[a-f0-9]{128}$/i.test(sig)) return false;
  const time = Number(ts);
  if (!Number.isSafeInteger(time) || Math.abs(Date.now() - time) > 120_000) return false;
  const signed = ["streammonitor-shadow-metadata-v1", ts, "GET", PATH, resource, String(page)].join("\n");
  try {
    const key = await crypto.subtle.importKey("jwk", KEY, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    const raw = Uint8Array.from(sig.match(/.{2}/g) ?? [], h => parseInt(h, 16));
    return await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" }, key, raw, new TextEncoder().encode(signed)
    );
  } catch { return false; }
}

/** Explicit field allowlist for each source table, mapped to D1 staging column names. */
const TABLES = {
  roles: { table: "user_roles", columns: "user_id,role", order: "id" },
  servers: {
    table: "servers",
    columns: "id,owner_id,name,host,category,current_status,dns_status,monitoring_paused,interval_seconds,failure_threshold,health_score,created_at,updated_at,iptv_username,iptv_password",
    order: "id",
  },
  subscriptions: {
    table: "subscriptions",
    columns: "id,user_id,plan,status,started_at,expires_at,cancelled_at,updated_at",
    order: "id",
  },
  payments: {
    table: "payments",
    columns: "id,user_id,subscription_id,provider,provider_payment_id,status,amount_cents,paid_at,updated_at",
    order: "id",
  },
  reseller_wallet: { table: "reseller_wallet", columns: "id,reseller_id,credits,updated_at", order: "id" },
  reseller_credit_history: { table: "reseller_credit_history", columns: "id,user_id,amount,type,created_at", order: "id" },
  credit_history: { table: "credit_history", columns: "id,user_id,amount,type,created_at", order: "id" },
  payment_finance: { table: "payments", columns: "id,user_id,plan,payment_type,method,currency,gross_amount_cents,referral_discount_cents,api_plan_id,store_product_id,updated_at", order: "id" },
  telegram_registry: { table: "alert_channels", columns: "id,owner_id,target,kind,enabled", order: "id" },
  alert_channels: { table: "alert_channels", columns: "id,owner_id,name,kind,enabled", order: "id" },
  telegram_outbox: {
    table: "telegram_outbox",
    columns: "id,idempotency_key,source,status,attempts,created_at,delivered_at,server_id,incident_id,channel_id,alert_event",
    order: "id",
  },
} as const;

function sanitize(resource: Exclude<Resource, "auth_users" | "public_dns_directory" | "public_server_status" | "public_reseller_pages" | "ranking_snapshot" | "achievement_snapshot" | "vitrine_brands" | "visual_audit" | "vitrine_history" | "vitrine_quota" | "video_models" | "mcp_incidents" | "reseller_site" | "reseller_status" | "reseller_help" | "reseller_help_links" | "reseller_server_public">, item: Record<string, unknown>) {
  switch (resource) {
    case "roles":
      return { user_id: item.user_id, role: item.role };
    case "servers":
      return {
        server_id: item.id, owner_id: item.owner_id, name: item.name, host: item.host,
        category: item.category, current_status: item.current_status, dns_status: item.dns_status,
        monitoring_paused: item.monitoring_paused ? 1 : 0,
        interval_seconds: item.interval_seconds, failure_threshold: item.failure_threshold,
        health_score: item.health_score, created_at: item.created_at, updated_at: item.updated_at,
        credentials_present: item.iptv_username != null || item.iptv_password != null ? 1 : 0,
      };
    case "subscriptions":
      return {
        subscription_id: item.id, user_id: item.user_id, plan: item.plan,
        status: item.status, started_at: item.started_at, expires_at: item.expires_at,
        cancelled_at: item.cancelled_at, source_updated_at: item.updated_at,
      };
    case "payments":
      return {
        payment_id: item.id, user_id: item.user_id, subscription_id: item.subscription_id,
        provider: item.provider, provider_payment_id: item.provider_payment_id,
        status: item.status, amount_cents: item.amount_cents, paid_at: item.paid_at,
        source_updated_at: item.updated_at,
      };
    case "reseller_wallet":
      return { wallet_id: item.id, reseller_id: item.reseller_id, credits: item.credits, updated_at: item.updated_at };
    case "reseller_credit_history":
    case "credit_history":
      return { transaction_id: item.id, user_id: item.user_id, amount: item.amount, type: item.type, created_at: item.created_at };
    case "payment_finance":
      return { payment_id: item.id, user_id: item.user_id, plan: item.plan, payment_type: item.payment_type, method: item.method, currency: item.currency, gross_amount_cents: item.gross_amount_cents, referral_discount_cents: item.referral_discount_cents, api_plan_id: item.api_plan_id, store_product_id: item.store_product_id, source_updated_at: item.updated_at };
    case "telegram_registry": {
      const chat = typeof item.target === "string" ? item.target.trim().split(":").pop() ?? "" : "";
      const valid = item.kind === "telegram" && /^[1-9]\d{4,15}$/.test(chat);
      return { channel_id: item.id, owner_id: item.owner_id, chat_id: valid ? chat : null, enabled: valid && item.enabled ? 1 : 0 };
    }
    case "alert_channels":
      return {
        channel_id: item.id, owner_id: item.owner_id, name: item.name,
        kind: item.kind, enabled: item.enabled ? 1 : 0,
      };
    case "telegram_outbox":
      return {
        outbox_id: item.id, idempotency_key: item.idempotency_key,
        source: item.source, status: item.status, attempts: item.attempts,
        created_at: item.created_at, delivered_at: item.delivered_at,
        server_id: item.server_id, incident_id: item.incident_id,
        channel_id: item.channel_id, alert_event: item.alert_event,
      };
  }
}

async function readResource(resource: Resource, page: number) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  if (resource === "auth_users") {
    const { data, error: authError } = await supabaseAdmin.auth.admin.listUsers({
      page: page + 1, perPage: PAGE_SIZE,
    });
    if (authError || !data?.users) throw new Error("auth_source_unavailable");
    const records = data.users.map(user => ({
      user_id: user.id,
      email: user.email ?? null,
      email_confirmed: user.email_confirmed_at ? 1 : 0,
      disabled: user.banned_until && Date.parse(user.banned_until) > Date.now() ? 1 : 0,
    }));
    return { records, has_more: records.length === PAGE_SIZE, total_count: null };
  }

  if(resource==="reseller_site"){
    const result=await (supabaseAdmin as any).from("reseller_pages").select("owner_id,slug,display_name,tagline,intro,logo_url,primary_color,accent_color,whatsapp,telegram,show_servers,show_dns,show_novidades,published",{count:"exact"}).order("owner_id").range(page*PAGE_SIZE,(page+1)*PAGE_SIZE-1);
    if(result.error||!Array.isArray(result.data)||result.count===null)throw Error("reseller_editor_unavailable");
    const records=result.data.map((row:Record<string,unknown>)=>({...row,show_servers:row.show_servers?1:0,show_dns:row.show_dns?1:0,show_novidades:row.show_novidades?1:0,published:row.published?1:0}));
    return {records,has_more:(page+1)*PAGE_SIZE<result.count,total_count:result.count};
  }
  if(resource==="reseller_status"){
    const result=await (supabaseAdmin as any).from("reseller_status_pages").select("owner_id,slug,display_name,description,is_public",{count:"exact"}).order("owner_id").range(page*PAGE_SIZE,(page+1)*PAGE_SIZE-1);
    if(result.error||!Array.isArray(result.data)||result.count===null)throw Error("reseller_editor_unavailable");
    const records=result.data.map((row:Record<string,unknown>)=>({...row,is_public:row.is_public?1:0}));
    return {records,has_more:(page+1)*PAGE_SIZE<result.count,total_count:result.count};
  }
  if(resource==="reseller_help"){
    const result=await (supabaseAdmin as any).from("reseller_help_settings").select("owner_id,slug,display_name,tagline,logo_url,whatsapp,enabled",{count:"exact"}).order("owner_id").range(page*PAGE_SIZE,(page+1)*PAGE_SIZE-1);
    if(result.error||!Array.isArray(result.data)||result.count===null)throw Error("reseller_editor_unavailable");
    const records=result.data.map((row:Record<string,unknown>)=>({...row,enabled:row.enabled?1:0}));
    return {records,has_more:(page+1)*PAGE_SIZE<result.count,total_count:result.count};
  }
  if(resource==="reseller_help_links"){
    const result=await (supabaseAdmin as any).from("reseller_help_servers").select("owner_id,server_id",{count:"exact"}).order("owner_id").order("server_id").range(page*PAGE_SIZE,(page+1)*PAGE_SIZE-1);
    if(result.error||!Array.isArray(result.data)||result.count===null)throw Error("reseller_editor_unavailable");
    const records=result.data.map((row:Record<string,unknown>)=>({...row,link_id:String(row.owner_id)+":"+String(row.server_id)}));
    return {records,has_more:(page+1)*PAGE_SIZE<result.count,total_count:result.count};
  }
  if(resource==="reseller_server_public"){
    const result=await (supabaseAdmin as any).from("servers").select("id,owner_id,name,public_display_name,public_dns_label,show_on_reseller_page",{count:"exact"}).order("id").range(page*PAGE_SIZE,(page+1)*PAGE_SIZE-1);
    if(result.error||!Array.isArray(result.data)||result.count===null)throw Error("reseller_editor_unavailable");
    const records=result.data.map((row:Record<string,unknown>)=>({...row,show_on_reseller_page:row.show_on_reseller_page?1:0}));
    return {records,has_more:(page+1)*PAGE_SIZE<result.count,total_count:result.count};
  }
  if(resource==="mcp_incidents"){
    const result=await (supabaseAdmin as any).from("incidents").select("id,server_id,started_at,ended_at,incident_type",{count:"exact"}).order("id").range(page*PAGE_SIZE,(page+1)*PAGE_SIZE-1);
    if(result.error||!Array.isArray(result.data)||result.count===null)throw Error("mcp_incidents_unavailable");
    return {records:result.data,has_more:(page+1)*PAGE_SIZE<result.count,total_count:result.count};
  }
  if(resource==="video_models"){
    const result=await (supabaseAdmin as any).from("vitrine_video_templates").select("id,title,description,storage_path,duration_seconds,width,height,size_bytes,active,sort_order,created_at",{count:"exact"}).order("id").range(page*PAGE_SIZE,(page+1)*PAGE_SIZE-1);
    if(result.error||!Array.isArray(result.data)||result.count===null)throw Error("video_models_unavailable");
    const records=result.data.map((r:Record<string,unknown>)=>({...r,active:r.active?1:0,size_bytes:Number(r.size_bytes)}));
    return {records,has_more:(page+1)*PAGE_SIZE<result.count,total_count:result.count};
  }
  if(resource==="vitrine_history"){
    const result=await supabaseAdmin.from("promo_generations").select("id,owner_id,title,format,created_at,storage_path",{count:"exact"}).order("id").range(page*PAGE_SIZE,(page+1)*PAGE_SIZE-1);
    if(result.error||!Array.isArray(result.data)||result.count===null)throw Error("vitrine_history_unavailable");
    return {records:result.data,has_more:(page+1)*PAGE_SIZE<result.count,total_count:result.count};
  }
  if(resource==="vitrine_quota"){
    const result=await (supabaseAdmin as any).from("vitrine_ai_daily_quota").select("owner_id,quota_day,used_count",{count:"exact"}).order("owner_id").order("quota_day").range(page*PAGE_SIZE,(page+1)*PAGE_SIZE-1);
    if(result.error||!Array.isArray(result.data)||result.count===null)throw Error("vitrine_quota_unavailable");
    const records=result.data.map((r:{owner_id:string;quota_day:string;used_count:number})=>({...r,quota_id:r.owner_id+":"+r.quota_day}));
    return {records,has_more:(page+1)*PAGE_SIZE<result.count,total_count:result.count};
  }
  if(resource==="visual_audit"){
    const result=await supabaseAdmin.from("visual_audit_checks").select("id,owner_id,label,target_url,status,http_status,duration_ms,checked_at,diagnostic,probe_mode,screenshot_storage_path",{count:"exact"}).order("id").range(page*PAGE_SIZE,(page+1)*PAGE_SIZE-1);
    if(result.error||!Array.isArray(result.data)||result.count===null)throw Error("visual_audit_snapshot_unavailable");
    const records=result.data.map(({screenshot_storage_path,...row})=>({...row,has_capture:screenshot_storage_path?1:0}));
    return {records,has_more:(page+1)*PAGE_SIZE<result.count,total_count:result.count};
  }
  if(resource==="vitrine_brands"){
    const result=await (supabaseAdmin as any).rpc("get_migration_vitrine_brands").order("owner_id").range(page*PAGE_SIZE,(page+1)*PAGE_SIZE-1);
    if(result.error||!Array.isArray(result.data))throw Error("vitrine_brand_snapshot_unavailable");
    return {records:result.data,has_more:result.data.length===PAGE_SIZE,total_count:null};
  }
  if (resource === "achievement_snapshot") {
    if(page!==0)throw new Error("achievement_page_invalid");
    const result=await (supabaseAdmin as any).rpc("get_migration_achievement_snapshot");
    if(result.error||!Array.isArray(result.data?.catalog)||!Array.isArray(result.data?.unlocked)||!Array.isArray(result.data?.eligible))throw new Error("achievement_snapshot_unavailable");
    return {records:[result.data],has_more:false,total_count:1};
  }

  if (resource === "ranking_snapshot") {
    if(page!==0)throw new Error("ranking_snapshot_page_invalid");
    const result=await (supabaseAdmin as any).rpc("get_migration_ranking_snapshot");
    if(result.error||!Array.isArray(result.data?.iptv)||!Array.isArray(result.data?.stability))throw new Error("ranking_snapshot_unavailable");
    return {records:[result.data],has_more:false,total_count:1};
  }

  if (resource === "public_reseller_pages") {
    if (page !== 0) throw new Error("public_pages_page_invalid");
    const api = supabaseAdmin as any;
    const membership = () => Promise.all([
      api.from("reseller_pages").select("slug", {count:"exact"}).eq("published",true).order("slug").limit(100),
      api.from("reseller_status_pages").select("slug", {count:"exact"}).eq("is_public",true).order("slug").limit(100),
      api.from("reseller_help_settings").select("slug,owner_id", {count:"exact"}).eq("enabled",true).order("slug").limit(100),
    ]);
    const before = await membership();
    if(before.some(r=>r.error||!Array.isArray(r.data)||r.count!==r.data.length)) throw new Error("public_pages_incomplete");
    const [sites,statuses,helps]=before;
    const entries = [
      ...sites.data.map((r:{slug:string})=>({kind:"site" as const,slug:r.slug,owner:null})),
      ...statuses.data.map((r:{slug:string})=>({kind:"status" as const,slug:r.slug,owner:null})),
      ...helps.data.map((r:{slug:string;owner_id:string})=>({kind:"help" as const,slug:r.slug,owner:r.owner_id})),
    ];
    const records: {kind:"site"|"status"|"help";slug:string;payload:unknown}[] = [];
    const errors=["buffer","black","login","vod","live","audio","other"];
    for(let i=0;i<entries.length;i+=4){
      const part=await Promise.all(entries.slice(i,i+4).map(async (entry)=>{
        if(!/^[a-z0-9][a-z0-9-]{1,79}$/.test(entry.slug))throw new Error("public_slug_invalid");
        const rpc=entry.kind==="site"?"get_reseller_page":entry.kind==="status"?"get_public_reseller_status":"get_public_reseller_help";
        const result=await api.rpc(rpc,{_slug:entry.slug});
        if(result.error||!result.data)throw new Error("public_page_changed");
        if(entry.kind!=="help")return {kind:entry.kind,slug:entry.slug,payload:result.data};
        // Candidate identifiers never leave the source. Public RPC enforces consent,
        // anonymization, membership, resolved outcome and the per-symptom limit.
        const candidates=await api.from("diagnostic_case_memory").select("server_id,error_kind",{count:"exact"})
          .eq("owner_id",entry.owner).eq("consented",true).eq("anonymized",true).eq("outcome","resolved").limit(1000);
        if(candidates.error||!Array.isArray(candidates.data)||candidates.count!==candidates.data.length)throw new Error("help_memory_incomplete");
        if(!Array.isArray(result.data.servers)||result.data.servers.length>80)throw new Error("help_servers_invalid");
        const pairs:{server_id:string;error_kind:string}[]=[];
        for(const server of result.data.servers)for(const error_kind of errors){
          if(candidates.data.some((c:{server_id:string|null;error_kind:string})=>c.error_kind===error_kind&&(c.server_id===null||c.server_id===server.id)))pairs.push({server_id:server.id,error_kind});
        }
        const resolutions=[];
        for(let j=0;j<pairs.length;j+=8){
          const batch=await Promise.all(pairs.slice(j,j+8).map(async pair=>{
            const r=await api.rpc("get_public_help_resolutions",{_slug:entry.slug,_server_id:pair.server_id,_error_kind:pair.error_kind});
            if(r.error||!Array.isArray(r.data)||r.data.length>3)throw new Error("help_memory_unavailable");
            return {...pair,items:r.data};
          }));
          resolutions.push(...batch.filter(r=>r.items.length));
        }
        return {kind:entry.kind,slug:entry.slug,payload:{page:result.data,resolutions}};
      }));
      records.push(...part);
    }
    const after=await membership();
    if(after.some(r=>r.error||!Array.isArray(r.data)||r.count!==r.data.length)||
      before.some((r,i)=>JSON.stringify(r.data)!==JSON.stringify(after[i].data)))throw new Error("public_pages_changed");
    return {records,has_more:false,total_count:records.length};
  }

  if(resource==="public_server_status"){
    const result=await (supabaseAdmin as any).rpc("get_migration_public_server_status",{_offset:page*10});
    if(result.error||!Array.isArray(result.data?.records)||!Number.isSafeInteger(result.data?.total_count))throw Error("public_status_unavailable");
    return {records:result.data.records,has_more:(page+1)*10<result.data.total_count,total_count:result.data.total_count};
  }
  if (resource === "public_dns_directory") {
    if (page !== 0) throw new Error("directory_page_invalid");
    // Explicit publication permission. No owner, DNS address, credentials or private metadata.
    const {data,count,error:directoryError}=await supabaseAdmin.from("servers")
      .select("name,current_status,last_checked_at",{count:"exact"}).eq("is_public",true).order("name").limit(1000);
    if(directoryError||!Array.isArray(data)||count!==data.length)throw new Error("directory_incomplete");
    return {records:data,has_more:false,total_count:count};
  }
  const spec = TABLES[resource];
  const start = page * PAGE_SIZE;
  // Supabase's generic query types do not cover this deliberately narrow multi-table accessor.
  const api = supabaseAdmin as any;
  const { data, count, error: queryError } = await api.from(spec.table)
    .select(spec.columns, { count: "exact" })
    .order(spec.order, { ascending: true })
    .range(start, start + PAGE_SIZE - 1);
  if (queryError || !Array.isArray(data) || !Number.isSafeInteger(count))
    throw new Error("source_unavailable");
  const records = data.map((item: Record<string, unknown>) => sanitize(resource, item));
  return { records, has_more: start + records.length < count, total_count: count };
}

export const Route = createFileRoute("/api/public/migration/shadow-metadata")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const resource = url.searchParams.get("resource");
        const rawPage = url.searchParams.get("page");
        if (url.searchParams.size !== 2 ||
            url.searchParams.getAll("resource").length !== 1 ||
            url.searchParams.getAll("page").length !== 1 ||
            !resource || !RESOURCES.includes(resource as Resource) ||
            rawPage == null || !/^(0|[1-9]\d{0,1})$/.test(rawPage)) {
          return error(400, "invalid_request");
        }
        const page = Number(rawPage);
        if (page > 99) return error(400, "page_limit");
        if (!await authorized(request, resource as Resource, page))
          return error(401, "unauthorized");
        try {
          const data = await readResource(resource as Resource, page);
          return Response.json({
            ok: true, schema_version: 1, resource, page, page_size: PAGE_SIZE,
            ...data, source_time_ms: Date.now(), mode: "SHADOW_ONLY",
          }, { headers: HEADERS });
        } catch {
          return error(503, "source_unavailable");
        }
      },
    },
  },
});
