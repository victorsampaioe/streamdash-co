import { supabase } from "@/integrations/supabase/client";

/**
 * One inventory fetch shared by dashboard and server list.
 * A stable cache key + identical projection avoids redundant requests and
 * prevents fields disappearing when navigating between these two pages.
 * PostgreSQL RLS remains authoritative for tenant membership.
 */
export const SERVER_LIST_QUERY_KEY = ["servers"] as const;
export const SERVER_LIST_STALE_MS = 20_000;
export const SERVER_LIST_REFRESH_MS = 30_000;

export async function fetchServerList() {
  const { data, error } = await supabase
    .from("servers")
    .select(
      "id, name, description, category, current_status, last_latency_ms, last_checked_at, ssl_days_remaining, health_score, dns_health_score, dns_status, dns_enabled, last_dns_check_at, iptv_mode, iptv_detected, iptv_interval_minutes, last_iptv_sync_at, is_public, public_slug, created_at, monitoring_paused, paused_reason",
    )
    .is("auto_excluded_at", null)
    .order("created_at", { ascending: false });

  if (error) throw error; // Do not replace a cached inventory with [] on network failure.
  return data ?? [];
}
