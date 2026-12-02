import { supabase } from "@/integrations/supabase/client";
export async function fetchIptvRanking(): Promise<unknown[]> {
  const { data, error } = await supabase.rpc("get_iptv_ranking", { _limit: 100 });
  if (error) throw error;
  return (data ?? []) as unknown[];
}
export async function fetchStabilityRanking(): Promise<unknown[]> {
  const { data, error } = await supabase.rpc("get_stability_ranking", { _limit: 10 });
  if (error) throw error;
  return (data ?? []) as unknown[];
}
