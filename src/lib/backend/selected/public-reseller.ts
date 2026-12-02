import { supabase } from "@/integrations/supabase/client";
// Legacy (default) data source for public reseller status/help pages.
export async function fetchResellerStatus(slug: string): Promise<unknown> {
  const { data, error } = await (supabase as any).rpc("get_public_reseller_status", { _slug: slug });
  if (error) throw error;
  return data ?? null;
}
export async function fetchResellerHelp(slug: string): Promise<unknown> {
  const { data, error } = await (supabase as any).rpc("get_public_reseller_help", { _slug: slug });
  if (error) throw error;
  return data ?? null;
}
export async function fetchHelpResolutions(slug: string, serverId: string, kind: string): Promise<unknown[]> {
  const { data, error } = await (supabase as any).rpc("get_public_help_resolutions", { _slug: slug, _server_id: serverId, _error_kind: kind });
  if (error) throw error;
  return Array.isArray(data) ? data : [];
}
