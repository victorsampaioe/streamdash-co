import { createFileRoute } from "@tanstack/react-router";

function isAuthorized(request: Request): boolean {
  const cron = request.headers.get("x-cron-secret");
  if (cron && process.env.CRON_SECRET && cron === process.env.CRON_SECRET) return true;
  
  // Note: CRON_SECRET is required for automated tasks.
  
  return false;
}

/** Garante que a instância tem o banco original do Lovable configurado. */
function missingEnv(): string[] {
  return [
    ...(!process.env.SUPABASE_URL ? ["SUPABASE_URL"] : []),
    ...(!process.env.SUPABASE_SERVICE_ROLE_KEY ? ["SUPABASE_SERVICE_ROLE_KEY"] : []),
  ];
}

async function safe<T>(label: string, fn: () => Promise<T>, fallback: T, errors: string[]): Promise<T> {
  try {
    return await fn();
  } catch (e: any) {
    errors.push(`${label}: ${e?.message ?? "unknown"}`);
    return fallback;
  }
}

async function run() {
  const errors: string[] = [];

  // Arquitetura worker externo: o ciclo roda sempre no Painel (dono do banco).
  // O Core AWS é acionado tarefa a tarefa (sondas stateless) via /api/public/core/task.
  if (process.env.IS_CORE === "true") {
    return { ok: true, skipped: true, reason: "worker mode: ciclo roda no Painel" };
  }


  const missing = missingEnv();
  if (missing.length) {
    return {
      ok: false,
      skipped: true,
      error: `Configuração do banco incompleta nesta instância: ${missing.join(", ")}. Preencha o .env da VPS com o Supabase do projeto Lovable.`,
    };
  }

  const { notifyNewlyExpiredSubscriptions, notifyExpiredAccessUsers } = await import("@/lib/admin-telegram.server");
  const { reconcilePendingPayments, repairApprovedSubscriptionMismatches, getMpToken } = await import("@/lib/mercadopago.server");
  const { migratePlaintextCredentials } = await import("@/lib/iptv-credentials.server");
  const [expired,payments] = await Promise.all([
    safe("expired", notifyNewlyExpiredSubscriptions, { notified: 0 }, errors),
    safe("payments", reconcilePendingPayments, { checked: 0, approved: 0, failed: 0 }, errors),
  ]);
  // Rede de segurança para pagamentos já aprovados mas sem assinatura ativa.
  // Consulta o Mercado Pago antes de reativar e não duplica créditos.
  const paymentRepairs = await safe(
    "paymentRepair",
    () => getMpToken()
      ? repairApprovedSubscriptionMismatches(20)
      : Promise.resolve({ checked: 0, repaired: 0, failed: 0, review: 0 }),
    { checked: 0, repaired: 0, failed: 0, review: 0 },
    errors,
  );
  // Aviso único no Telegram para contas com acesso encerrado.
  const expiryNotice = await safe("expiryNotice", notifyExpiredAccessUsers, { sent: 0, skipped: 0 }, errors);
  // Rede de segurança: criptografa credenciais Xtream legadas em texto puro.
  const encrypted = await safe("encrypt", () => migratePlaintextCredentials(50), { migrated: 0 }, errors);
  return { ok:errors.length===0, expiredNotified:expired.notified, expiryNoticesSent:expiryNotice.sent, paymentsChecked:payments.checked, paymentsApproved:payments.approved, subscriptionsRepaired:paymentRepairs.repaired, subscriptionRepairErrors:paymentRepairs.failed, credentialsEncrypted:encrypted.migrated, monitoringRetired:true, ...(errors.length?{errors}:{}) };
}

/** Fecha logs presos em "running" (tarefas que nunca finalizaram). */
async function reapStaleLogs() {
  if (process.env.IS_CORE === "true") return { reaped: 0 };
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("core_execution_logs")
    .update({ status: "timeout", error_message: "Tarefa não finalizou (log órfão)" })
    .eq("status", "running")
    .lt("created_at", new Date(Date.now() - 5 * 60_000).toISOString())
    .select("id");
  return { reaped: data?.length ?? 0 };
}

/**
 * DNS e verificações gerais têm travas independentes.
 * Mesmo se um ciclo de catálogos/servidores demorar, cada disparo do cron
 * pode iniciar o DNS sem ficar bloqueado pela execução geral anterior.
 */
async function guardedRun() {
  const { withCycleLock } = await import("@/lib/job-lock.server");
  if (process.env.IS_CORE === "true" || missingEnv().length) return run();
  return withCycleLock("cron-check", 300, run);
}

export const Route = createFileRoute("/api/public/cron/check")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!isAuthorized(request)) return new Response("Forbidden", { status: 403 });
        try { const result = await guardedRun(); return Response.json(result, { status: (result as any)?.ok === false ? 503 : 200 }); }
        catch (e: any) { console.error("[cron/check]", e); return Response.json({ ok: false, error: "cron_failed" }, { status: 503 }); }
      },
      GET: async ({ request }) => {
        if (!isAuthorized(request)) return new Response("Forbidden", { status: 403 });
        try {
          const result = await guardedRun();
          return Response.json(result, { status: (result as any)?.ok === false ? 503 : 200 });
        } catch (e) {
          console.error("[cron/check] GET failed", e);
          return Response.json({ ok: false, error: "cron_failed" }, { status: 503 });
        }
      },

    },
  },
});
