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
  "alert_channels", "telegram_outbox", "reseller_wallet", "reseller_credit_history", "credit_history", "payment_finance", "telegram_registry", "public_dns_directory", "public_reseller_snapshots", "mcp_activity_snapshot", "page_settings_snapshot", "help_settings_snapshot", "achievement_snapshot",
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

function sanitize(resource: Exclude<Resource, "auth_users" | "public_dns_directory" | "public_reseller_snapshots" | "mcp_activity_snapshot" | "page_settings_snapshot" | "help_settings_snapshot" | "achievement_snapshot">, item: Record<string, unknown>) {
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

  if (resource === "public_dns_directory") {
    if (page !== 0) throw new Error("directory_page_invalid");
    // Explicit publication permission. No owner, DNS address, credentials or private metadata.
    const {data,count,error:directoryError}=await supabaseAdmin.from("servers")
      .select("name,current_status,last_checked_at",{count:"exact"}).eq("is_public",true).order("name").limit(1000);
    if(directoryError||!Array.isArray(data)||count!==data.length)throw new Error("directory_incomplete");
    return {records:data,has_more:false,total_count:count};
  }
  if (resource === "mcp_activity_snapshot") {
    if(page!==0)throw Error("mcp_activity_page_invalid");
    const api=supabaseAdmin as any;
    // Do not transfer arguments, free-form details, client identifiers or OAuth credentials.
    const r=await api.from("mcp_activity_log").select("id,user_id,tool,outcome,created_at",{count:"exact"}).order("created_at",{ascending:false}).order("id").limit(1000);
    if(r.error||!Array.isArray(r.data)||r.count!==r.data.length)throw Error("mcp_activity_export_incomplete");
    return {records:r.data,has_more:false,total_count:r.data.length};
  }
  if (resource === "page_settings_snapshot") {
    if(page!==0)throw Error("page_settings_invalid_page");
    const api=supabaseAdmin as any;
    const [pages,status,servers]=await Promise.all([
      api.from("reseller_pages").select("owner_id,id,slug,display_name,tagline,intro,logo_url,primary_color,accent_color,whatsapp,telegram,show_servers,show_dns,show_novidades,published",{count:"exact"}).order("owner_id").limit(1000),
      api.from("reseller_status_pages").select("owner_id,slug,display_name,description,is_public",{count:"exact"}).order("owner_id").limit(1000),
      api.from("servers").select("owner_id,id,name,public_display_name,public_dns_label,show_on_reseller_page",{count:"exact"}).order("id").limit(1000)
    ]);
    if([pages,status,servers].some(r=>r.error||!Array.isArray(r.data)||r.count!==r.data.length))throw Error("page_settings_incomplete");
    const records=[{pages:pages.data,status:status.data,servers:servers.data}];
    if(JSON.stringify(records).length>1500000)throw Error("page_settings_oversize");
    return {records,has_more:false,total_count:1};
  }
  if (resource === "help_settings_snapshot") {
    if(page!==0)throw Error("help_page_invalid");
    const api=supabaseAdmin as any;
    const [help,legacy,links]=await Promise.all([
      api.from("reseller_help_settings").select("owner_id,slug,display_name,tagline,logo_url,whatsapp,enabled",{count:"exact"}).order("owner_id").limit(1000),
      api.from("reseller_pages").select("owner_id,slug,display_name,tagline,logo_url,whatsapp",{count:"exact"}).order("owner_id").limit(1000),
      api.from("reseller_help_servers").select("owner_id,server_id",{count:"exact"}).order("owner_id").order("server_id").limit(5000)
    ]);
    if([help,legacy,links].some(r=>r.error||!Array.isArray(r.data)||r.count!==r.data.length))throw Error("help_export_incomplete");
    const records=[{help:help.data,legacy:legacy.data,links:links.data}];
    if(JSON.stringify(records).length>1500000)throw Error("help_export_oversize");
    return {records,has_more:false,total_count:1};
  }
  if (resource === "achievement_snapshot") {
    if(page!==0)throw Error("achievement_page_invalid");
    const api=supabaseAdmin as any;
    const [catalog,unlocked]=await Promise.all([
      api.from("achievements").select("code,emoji,title,description",{count:"exact"}).order("code").limit(100),
      api.from("user_achievements").select("id,user_id,achievement_code,unlocked_at,server_id",{count:"exact"}).order("id").limit(5000)
    ]);
    if([catalog,unlocked].some(r=>r.error||!Array.isArray(r.data)||r.count!==r.data.length))throw Error("achievement_export_incomplete");
    const records=[{catalog:catalog.data,unlocked:unlocked.data}];
    if(JSON.stringify(records).length>1500000)throw Error("achievement_export_oversize");
    return {records,has_more:false,total_count:1};
  }
  if (resource === "public_reseller_snapshots") {
    if (page !== 0) throw new Error("snapshot_page_invalid");
    // Only the existing public RPCs decide publication; never export private table rows.
    const api = supabaseAdmin as any;
    const [status, help] = await Promise.all([
      api.from("reseller_status_pages").select("slug",{count:"exact"}).eq("is_public",true).order("slug").limit(40),
      api.from("reseller_help_settings").select("slug",{count:"exact"}).eq("enabled",true).order("slug").limit(40),
    ]);
    if ([status,help].some(r=>r.error||!Array.isArray(r.data)||r.count!==r.data.length)) throw new Error("public_snapshot_incomplete");
    const entries: {kind:string;slug:string}[] = [
      ...status.data.map((r:{slug:string})=>({kind:"status",slug:r.slug})),
      ...help.data.map((r:{slug:string})=>({kind:"help",slug:r.slug})),
    ];
    const text=(v:unknown,max:number)=>typeof v==="string"?v.slice(0,max):null;
    const number=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)?v:null;
    const records: {snapshot_key:string;payload:Record<string,unknown>}[]=[];
    // Bound the concurrency and reject incomplete exports. No private IDs, hosts or credentials.
    for(let offset=0;offset<entries.length;offset+=4){
      const batch=await Promise.all(entries.slice(offset,offset+4).map(async ({kind,slug})=>{
        if(!/^[a-z0-9-]{1,64}$/.test(slug))throw new Error("public_slug_invalid");
        const {data,error}=await api.rpc(kind==="status"?"get_public_reseller_status":"get_public_reseller_help",{_slug:slug});
        if(error)throw new Error("public_rpc_unavailable");
        if(data===null)return null; // unpublished between listing and the RPC
        if(!data||typeof data.name!=="string"||!Array.isArray(data.servers)||data.servers.length>80)throw new Error("public_rpc_invalid");
        const servers=data.servers.map((s:Record<string,unknown>)=>{
          if(typeof s.id!=="string"||typeof s.name!=="string")throw new Error("public_server_invalid");
          const common={id:s.id,name:text(s.name,200)};
          return kind==="status"?{...common,description:text(s.description,500),current_status:text(s.current_status,30),dns_status:text(s.dns_status,30),dns_enabled:s.dns_enabled!==false,last_checked_at:text(s.last_checked_at,40),last_dns_check_at:text(s.last_dns_check_at,40),monitoring_paused:s.monitoring_paused!==false,last_latency_ms:number(s.last_latency_ms)}
          :{...common,status:text(s.status,30),checked_at:text(s.checked_at,40),dns_label:text(s.dns_label,200)};
        });
        const payload=kind==="status"?{name:text(data.name,100),description:text(data.description,240),checked_at:text(data.checked_at,40),servers}
          :{name:text(data.name,100),tagline:text(data.tagline,240),intro:text(data.intro,500),logo_url:text(data.logo_url,2048),primary_color:text(data.primary_color,16),accent_color:text(data.accent_color,16),whatsapp:text(data.whatsapp,40),servers};
        if(JSON.stringify(payload).length>80000)throw new Error("public_snapshot_oversize");
        return {snapshot_key:kind+":"+slug,payload};
      }));
      for(const record of batch)if(record)records.push(record);
    }
    if(JSON.stringify(records).length>500000)throw new Error("public_export_oversize");
    return {records,has_more:false,total_count:records.length};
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
