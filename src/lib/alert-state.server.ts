// Agrupamento e deduplicação de alertas IPTV por servidor.
// - Um único envio consolidado por execução (todos os problemas na mesma mensagem).
// - Confirmação antes de avisar (ex.: Player API lenta e Streams de amostra).
// - Enquanto o incidente continuar ativo, nenhuma mensagem repetida é enviada.
//   Só volta a avisar depois que o incidente for resolvido e ocorrer novamente.
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type AlertCandidate = {
  kind: string;
  severity: "info" | "warning" | "critical";
  title: string;
  detail?: string | null;
  /** Quantas detecções seguidas são necessárias antes de avisar (padrão 1). */
  confirmations?: number;
  /** Eventos pontuais (catálogo, mudança de IP): sempre notificam, sem estado. */
  transient?: boolean;
};

type StateRow = {
  kind: string;
  active: boolean;
  pending_count: number;
  first_seen_at: string | null;
  last_seen_at: string | null;
  recovery_since_at: string | null;
  updated_at: string;
};

// Minimum spacing prevents simultaneous workers from counting one check twice.
const CONFIRM_GAP_MS = 60_000;
const RECOVERY_MS = 5 * 60_000;

/** Only the worker that wins the versioned write may announce a transition. */
export async function dispatchAlerts(
  serverId: string,
  candidates: AlertCandidate[],
  manages?: string[],
) {
  const {isServerMonitoringAllowed}=await import("./service-status.server");
  if(!await isServerMonitoringAllowed(serverId))return {notified:0,resolved:0};
  const now = Date.now(), nowIso = new Date(now).toISOString();
  const unique = new Map<string,AlertCandidate>();
  for(const c of candidates)if(!unique.has(c.kind))unique.set(c.kind,c);
  const stateful = [...unique.values()].filter(c=>!c.transient);
  const transient = candidates.filter(c=>c.transient);
  const table=()=>supabaseAdmin.from("iptv_alert_state" as any);
  const {data,error}=await table().select("kind,active,pending_count,first_seen_at,last_seen_at,recovery_since_at,updated_at").eq("server_id",serverId);
  if(error)throw new Error("iptv_alert_state_read_failed");
  const rows=(data??[]) as unknown as StateRow[];
  const byKind=new Map(rows.map(r=>[r.kind,r]));
  const toNotify:AlertCandidate[]=[...transient];
  const detectedKinds=new Set(stateful.map(c=>c.kind));

  for(const c of stateful){
    const prev=byKind.get(c.kind);
    const alreadyActive=prev?.active===true;
    const last=prev?.last_seen_at?Date.parse(prev.last_seen_at):0;
    const spaced=!Number.isFinite(last)||now-last>=CONFIRM_GAP_MS;
    const pending=Math.min(1000,Math.max(0,prev?.pending_count??0)+(spaced?1:0));
    const confirmed=pending>=Math.max(1,c.confirmations??1);
    const transition=!alreadyActive&&confirmed;
    const patch={
      active:alreadyActive||confirmed,pending_count:pending,
      first_seen_at:(prev?.active||prev?.pending_count)?prev.first_seen_at??nowIso:nowIso,
      last_seen_at:spaced?nowIso:prev?.last_seen_at??nowIso,
      resolved_at:null,recovery_since_at:null,
      ...(transition?{notified_at:nowIso}:{}),
    };
    const result=prev
      ?await table().update(patch).eq("server_id",serverId).eq("kind",c.kind).eq("updated_at",prev.updated_at).select("kind")
      :await table().upsert({server_id:serverId,kind:c.kind,...patch},{onConflict:"server_id,kind",ignoreDuplicates:true}).select("kind");
    if(result.error)throw new Error("iptv_alert_state_write_failed");
    if(result.data?.length&&transition)toNotify.push(c);
  }

  const scope=manages?new Set(manages):null;
  const resolvedKinds:string[]=[];
  for(const prev of rows){
    if((!prev.active&&prev.pending_count===0)||detectedKinds.has(prev.kind)||(scope&&!scope.has(prev.kind)))continue;
    const firstHealthy=prev.recovery_since_at?Date.parse(prev.recovery_since_at):NaN;
    // An active incident needs two healthy observations spanning >=5 min.
    const resolved=!prev.active||(Number.isFinite(firstHealthy)&&now-firstHealthy>=RECOVERY_MS);
    const patch=resolved
      ?{active:false,pending_count:0,resolved_at:nowIso,recovery_since_at:null}
      :{recovery_since_at:prev.recovery_since_at??nowIso};
    const result=await table().update(patch).eq("server_id",serverId).eq("kind",prev.kind).eq("updated_at",prev.updated_at).select("kind");
    if(result.error)throw new Error("iptv_alert_recovery_write_failed");
    if(resolved&&result.data?.length)resolvedKinds.push(prev.kind);
  }

  if (!toNotify.length) return { notified: 0, resolved: resolvedKinds.length };

  // Histórico continua individual (usado no painel).
  const { data: recorded, error: recordError } = await supabaseAdmin.from("iptv_alerts").insert(
    toNotify.map((c) => ({
      server_id: serverId,
      kind: c.kind,
      severity: c.severity,
      title: c.title,
      detail: c.detail ?? null,
    })),
  ).select("id");
  if (recordError || !recorded?.length) {
    throw new Error("iptv_alert_history_write_failed");
  }

  // Uma única mensagem consolidada por servidor.
  try {
    const { notifyServerIptvAlerts } = await import("./iptv-notify.server");
    await notifyServerIptvAlerts(
      serverId,
      toNotify.map((c) => ({ kind: c.kind, title: c.title, detail: c.detail ?? "", severity: c.severity })),
      recorded.map(r => r.id).sort().join(":"),
    );
  } catch (error) {
    // The incident is still in the dashboard; never claim Telegram delivery
    // when a transport or queue write failed.
    console.warn("[iptv-alert] failed to enqueue delivery",
      error instanceof Error ? error.message.slice(0, 100) : "unknown");
  }

  return { notified: toNotify.length, resolved: resolvedKinds.length };
}
