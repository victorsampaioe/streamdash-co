import { supabase } from "@/integrations/supabase/client";

const PAY = "https://streammonitor-whatsapp-pro.victorsampaio133.workers.dev/v1/pro/checkout/";
const PRO = "https://streammonitor-whatsapp-pro.victorsampaio133.workers.dev/v1/pro/";

async function call<T>(base: string, path: string, body?: unknown): Promise<T> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!session?.access_token || !key) throw Error("Entre na sua conta.");
  const res = await fetch(base + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      Authorization: "Bearer " + session.access_token,
      "x-sm-public-key": key,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    cache: "no-store",
    signal: AbortSignal.timeout(25000),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw Error(data?.error || "Não foi possível concluir agora.");
  return data as T;
}

/** Checkout (Pix Mercado Pago, through the WhatsApp IA PRO worker). */
export const waProPay = <T>(path: string, body?: unknown) => call<T>(PAY, path, body);
/** Channel, assistant and CRM (WhatsApp IA PRO worker). */
export const waPro = <T>(path: string, body?: unknown) => call<T>(PRO, path, body);

export const brl = (cents: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    (Number(cents) || 0) / 100,
  );

export type ProOrder = {
  orderId: string;
  amountCents: number;
  promo: boolean;
  status: string;
  createdAt: number;
  paidAt: number | null;
  expiresAt?: string | null;
  pix?: string | null;
  qrImage?: string | null;
};
export type ProReady = {
  salesEnabled: boolean;
  adminPreview: boolean;
  entitled: boolean;
  priceCents: number;
  promoCents: number;
  promoLeft: number;
  amountCents: number;
  promo: boolean;
};
export type ProProfile = Partial<
  Record<
    | "company"
    | "logo"
    | "assistant"
    | "welcome"
    | "plans"
    | "payments"
    | "hours"
    | "faq"
    | "tutorials"
    | "apps"
    | "support"
    | "rules"
    | "tone"
    | "human_message",
    string
  >
>;
export type ProTenant = {
  status: string;
  connected: boolean;
  conn: string | null;
  phone: string | null;
  paidUntil: number | null;
  aiEnabled: boolean;
  hasChannel: boolean;
  simulated: boolean;
  profile: ProProfile;
};
export type ProMe = {
  tenant: ProTenant | null;
  provisioning: string | null;
  stats: {
    msgsIn: number;
    msgsOut: number;
    aiCalls: number;
    chats: number;
    waiting: number;
    customers: number;
  };
};
export type ProChat = {
  wa_id: string;
  name: string | null;
  mode: "bot" | "human";
  tags: string;
  notes: string | null;
  lead_status: string | null;
  last_in_ms: number | null;
  last_out_ms: number | null;
  unread: number;
  opted_out: number;
  last_text: string | null;
};
export type ProMessage = { dir: "in" | "out" | "agent"; text: string; created_ms: number };
