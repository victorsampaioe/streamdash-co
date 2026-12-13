import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { isFirstMonthEligibleFromPayments, isNewSignup, PAID_SUBSCRIPTION_PLANS } from "./first-month-offer";

/**
 * True for accounts created since the offer launch that never had an approved
 * subscription payment. Reads with the service role so a customer cannot hide
 * past payments or change the signup date. Fails closed on any lookup error.
 */
export async function isFirstMonthEligible(userId: string): Promise<boolean> {
  const { data: account, error: accountError } = await supabaseAdmin.auth.admin.getUserById(userId);
  if (accountError || !isNewSignup(account?.user?.created_at) || account?.user?.app_metadata?.month_referral===true || String(account?.user?.user_metadata?.month_referral_code||"").startsWith("MES-")) return false;
  const { data, error } = await supabaseAdmin
    .from("payments")
    .select("status, plan, payment_type")
    .eq("user_id", userId)
    .eq("status", "approved")
    .in("plan", [...PAID_SUBSCRIPTION_PLANS])
    .limit(5);
  if (error) return false;
  return isFirstMonthEligibleFromPayments((data ?? []) as Array<{ status: string; plan: string | null; payment_type: string | null }>);
}
