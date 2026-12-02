import { backendConfig } from "@/lib/backend/mode";
import { CloudflareApiError, cloudflareApi, cloudflareForm } from "@/lib/backend/cloudflare-client";
import type { VitrineAiInput, VitrineAiResult, VitrineArtwork, VitrineGeneration, VitrineIdentity } from "@/lib/vitrine-studio-contract";

function base(): string {
  if (!backendConfig.apiBase) throw new CloudflareApiError(503, "backend_unavailable");
  return backendConfig.apiBase;
}
function text(value: unknown, max = 2048): string {
  if (typeof value !== "string" || value.length > max) throw new CloudflareApiError(502, "invalid_vitrine_payload");
  return value;
}

export async function loadVitrineIdentity(expectedOwner: string): Promise<VitrineIdentity> {
  const result = await cloudflareApi<{ ownerId?: unknown; isAdmin?: unknown; brand?: Record<string, unknown> }>(base(), "/v1/vitrine/identity");
  if (result.ownerId !== expectedOwner || typeof result.isAdmin !== "boolean" || !result.brand)
    throw new CloudflareApiError(502, "vitrine_identity_mismatch");
  return {
    ownerId: expectedOwner,
    isAdmin: result.isAdmin,
    brand: {
      brand_name: text(result.brand.brand_name, 100),
      logo_url: text(result.brand.logo_url),
      whatsapp: text(result.brand.whatsapp, 30),
      primary_color: text(result.brand.primary_color, 7),
    },
  };
}

export async function listVitrineGenerations(ownerId: string): Promise<VitrineGeneration[]> {
  const identity = await cloudflareApi<{ ownerId?: unknown }>(base(), "/v1/vitrine/identity");
  if (identity.ownerId !== ownerId) throw new CloudflareApiError(403, "vitrine_identity_mismatch");
  const result = await cloudflareApi<{ items?: unknown }>(base(), "/v1/vitrine/generations");
  if (!Array.isArray(result.items) || result.items.length > 30) throw new CloudflareApiError(502, "invalid_vitrine_history");
  return result.items.map((item: Record<string, unknown>) => ({
    id: text(item.id, 36), title: text(item.title, 140), format: text(item.format, 20),
    storage_path: typeof item.storage_path === "string" ? item.storage_path : null,
    created_at: text(item.created_at, 40),
  }));
}

export async function getVitrineAiQuota(ownerId: string, _quotaDay: string): Promise<number> {
  const result = await cloudflareApi<{ ownerId?: unknown; used?: unknown }>(base(), "/v1/vitrine/quota");
  if (result.ownerId !== ownerId || !Number.isSafeInteger(result.used) || Number(result.used) < 0 || Number(result.used) > 5)
    throw new CloudflareApiError(502, "invalid_vitrine_quota");
  return Number(result.used);
}

export async function saveVitrineBrand(ownerId: string, payload: {
  owner_id: string; brand_name: string; logo_url: string | null;
  whatsapp: string | null; primary_color: string; updated_at: string;
}): Promise<void> {
  if (payload.owner_id !== ownerId) throw new CloudflareApiError(403, "vitrine_identity_mismatch");
  await cloudflareApi(base(), "/v1/vitrine/brand", { method: "POST", body: {
    brand_name: payload.brand_name, logo_url: payload.logo_url,
    whatsapp: payload.whatsapp, primary_color: payload.primary_color,
  } });
}

export async function generateVitrineAi(expectedOwner: string, input: VitrineAiInput): Promise<VitrineAiResult> {
  const result = await cloudflareApi<VitrineAiResult & { ownerId?: unknown }>(base(), "/v1/vitrine/ai/generate", { method: "POST", body: { ...input } });
  if (result.ownerId !== expectedOwner) throw new CloudflareApiError(403, "vitrine_identity_mismatch");
  if (!result.image || !/^data:image\/(png|jpeg);base64,/.test(result.image)) throw new CloudflareApiError(502, "invalid_ai_image");
  return result;
}

export async function storeVitrineArtwork(art: VitrineArtwork): Promise<void> {
  if (art.image.size > 12 * 1024 * 1024) throw new Error("PNG maior que o limite do Cloud (12 MB).");
  const form = new FormData();
  form.set("id", art.recordId);
  form.set("mediaType", art.mediaType);
  form.set("template", art.template);
  form.set("format", art.format);
  form.set("title", art.title);
  form.set("items", JSON.stringify(art.items));
  form.set("caption", art.caption);
  form.set("image", art.image, art.recordId + ".png");
  await cloudflareForm(base(), "/v1/vitrine/generations", form);
}

export async function getVitrineArtworkUrl(item: Pick<VitrineGeneration, "id" | "storage_path">): Promise<string> {
  if (!/^[0-9a-f-]{36}$/i.test(item.id)) throw new CloudflareApiError(400, "invalid_generation_id");
  return `${base()}/v1/vitrine/generations/${item.id}/file`;
}
