import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type Subscription = {
  id: string;
  user_id: string;
  plan: "trial" | "monthly" | "quarterly" | "yearly" | "reseller" | "basic";
  status: "trial" | "active" | "expired" | "cancelled";
  started_at: string;
  expires_at: string;
  cancelled_at: string | null;
};

export type SubscriptionInfo = {
  subscription: Subscription | null;
  daysRemaining: number;
  isActive: boolean;
  isExpired: boolean;
  isTrial: boolean;
  isExpiringSoon: boolean; // <= 7 days
  parentId: string | null;
  ownerId: string | null;
  profile: {
    id: string;
    email: string | null;
    phone: string | null;
    full_name: string | null;
    is_reseller: boolean;
    credits: number;
    role: string | null;
    created_at: string;
    signup_bonus_days: number;
  } | null;
};

const PLAN_LABEL: Record<string, string> = {
  trial: "Teste Gratuito",
  monthly: "Mensal",
  quarterly: "Trimestral",
  yearly: "Anual",
  reseller: "Revendedor",
  basic: "Básico",
};

const STATUS_LABEL: Record<Subscription["status"], string> = {
  trial: "Teste Gratuito",
  active: "Ativa",
  expired: "Expirada",
  cancelled: "Cancelada",
};

export function planLabel(p: string) { return PLAN_LABEL[p] || p; }
export function statusLabel(s: Subscription["status"]) { return STATUS_LABEL[s]; }

export function useSubscription() {
  return useQuery<SubscriptionInfo>({
    queryKey: ["subscription", "me"],
    queryFn: async () => {
      const { data: userData, error: authError } = await supabase.auth.getUser();
      if (authError && authError.name !== "AuthSessionMissingError") {
        throw new Error("Não foi possível validar a sessão. Tente novamente.");
      }
      if (!userData.user) {
        return { 
          subscription: null, 
          daysRemaining: 0, 
          isActive: false, 
          isExpired: false, 
          isTrial: false, 
          isExpiringSoon: false, 
          parentId: null,
          ownerId: null,
          profile: null
        };
      }

      const [
        { data: subData, error: subError }, 
        { data: profile, error: profileError },
        { data: tree, error: treeError },
        { data: wallet, error: walletError },
        { data: roleRows, error: rolesError },
        { data: hasResellerRole, error: resellerRoleError },
        { data: hasSubResellerRole, error: subResellerRoleError }
      ] = await Promise.all([
        supabase
          .from("subscriptions")
          .select("*")
          .eq("user_id", userData.user.id)
          .maybeSingle(),
        supabase
          .from("profiles")
          .select("id, email, phone, full_name, is_reseller, created_at, signup_bonus_days, referred_by")
          .eq("id", userData.user.id)
          .maybeSingle(),
        supabase
          .from("reseller_tree")
          .select("parent_reseller_id, owner_id")
          .eq("user_id", userData.user.id)
          .maybeSingle(),
        supabase
          .from("reseller_wallet")
          .select("credits")
          .eq("reseller_id", userData.user.id)
          .maybeSingle(),
        supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", userData.user.id),
        supabase.rpc("has_role", { _user_id: userData.user.id, _role: "reseller" }),
        supabase.rpc("has_role", { _user_id: userData.user.id, _role: "sub_reseller" })
      ]);

      // A transport or authorization error is not evidence of an unpaid account.
      // Keep the last successful React Query result while retrying.
      if (subError || profileError || rolesError || treeError || walletError || resellerRoleError || subResellerRoleError) {
        throw new Error("Falha temporária ao consultar assinatura. Tente novamente.");
      }
      const now = Date.now();

      const credits = wallet?.credits || 0;
      const roles = roleRows?.map((row) => String(row.role)) ?? [];
      const adminRole = roles.includes("admin");
      const resellerRole = roles.find((role) => role === "reseller" || role === "sub_reseller");
      // Roles are authoritative. The RPC fallback avoids an RLS-filtered role query,
      // while the profile/wallet checks preserve compatibility with legacy accounts.
      const isReseller = !!resellerRole || !!hasResellerRole || !!hasSubResellerRole || !!profile?.is_reseller || !!wallet;

      const prof = profile ? {
        id: profile.id,
        email: profile.email,
        phone: profile.phone,
        full_name: profile.full_name,
        is_reseller: isReseller,
        credits: credits,
        role: resellerRole ?? (hasSubResellerRole ? "sub_reseller" : hasResellerRole ? "reseller" : roles[0] ?? null),
        created_at: profile.created_at,
        signup_bonus_days: profile.signup_bonus_days || 0,
      } : null;

      const parentId = tree?.parent_reseller_id || null;
      const ownerId = tree?.owner_id || null;

      if (!subData) {
        // Sem assinatura, nenhum teste é concedido por tempo de cadastro.
        // A indicação válida cria uma assinatura trial de 2 dias no banco.
        return {
          subscription: null,
          daysRemaining: 0,
          isActive: adminRole || (isReseller && credits > 0),
          isExpired: !adminRole && (!isReseller || credits <= 0),
          isTrial: false,
          isExpiringSoon: false,
          parentId,
          ownerId,
          profile: prof,
        };
      }

      const sub = subData as Subscription;
      const exp = new Date(sub.expires_at).getTime();
      const msPerDay = 24 * 60 * 60 * 1000;
      const daysRemaining = Math.max(0, Math.ceil((exp - now) / msPerDay));
      const durationMs = exp - Date.parse(sub.started_at);
      // Legacy automatic one-hour signup entries are not an entitlement.
      const legacyOneHourTrial = sub.plan === "trial" && sub.status === "trial" &&
        Number.isFinite(durationMs) && durationMs <= 65*60_000;
      const isExpired = exp <= now || sub.status === "expired" || sub.status === "cancelled"
        || legacyOneHourTrial;

      // Somente assinatura paga, revenda com créditos ou indicação promocional
      // já contratada podem liberar acesso operacional.

      const eligibleReferralTrial = sub.plan === "trial" && sub.status === "trial"
        && !!profile?.referred_by
        && durationMs >= 36*60*60_000;
      // Read-only on automatic 1h trials. This is presentation only: the
      // server determines the actual entitlement for every paid operation.
      const isActive = adminRole || (isReseller && credits > 0) ||
        (!isExpired && ((sub.status === "active" && sub.plan !== "trial") ||
          eligibleReferralTrial));
      
      return {
        subscription: sub,
        daysRemaining,
        isActive,
        isExpired,
        isTrial: sub.status === "trial" && !isExpired,
        isExpiringSoon: isActive && daysRemaining <= 7,
        parentId,
        ownerId,
        profile: prof
      };
    },
    staleTime: 30_000,
    retry: 3,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
    refetchOnWindowFocus: true,
  });
}
