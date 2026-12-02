import { supabase } from "@/integrations/supabase/client";
import { getCinematicBannerBrand } from "@/lib/vitrine-cinematic.functions";
import type { VitrineAiInput, VitrineAiResult, VitrineArtwork, VitrineGeneration, VitrineIdentity } from "@/lib/vitrine-studio-contract";

const aiWorkerUrl = "https://streammonitor-vitrine-ai.victorsampaio133.workers.dev/generate";

export async function loadVitrineIdentity(expectedOwner: string): Promise<VitrineIdentity> {
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user || user.id !== expectedOwner) throw new Error("Sessão alterada. Atualize a página para consultar seus próprios dados.");
  const { data: adminAccess, error: adminError } = await supabase.rpc("has_role", { _user_id: user.id, _role: "admin" });
  if (adminError) throw adminError;
  const result = await getCinematicBannerBrand();
  const saved = result.brands[0];
  if (!saved || saved.owner_id !== user.id) throw Error("Identidade indisponível.");
  return {
    ownerId: user.id,
    isAdmin: adminAccess === true,
    brand: { brand_name: saved.name, logo_url: saved.logo_url, whatsapp: saved.whatsapp, primary_color: saved.color },
  };
}

export async function listVitrineGenerations(ownerId: string): Promise<VitrineGeneration[]> {
  const { data, error } = await supabase.from("promo_generations")
    .select("id,title,format,storage_path,created_at").eq("owner_id", ownerId)
    .order("created_at", { ascending: false }).limit(30);
  if (error) throw error;
  return data ?? [];
}

export async function getVitrineAiQuota(ownerId: string, quotaDay: string): Promise<number> {
  const { data, error } = await supabase.from("vitrine_ai_daily_quota" as any)
    .select("used_count").eq("owner_id", ownerId).eq("quota_day", quotaDay).maybeSingle();
  if (error) throw error;
  return Number((data as { used_count?: number } | null)?.used_count ?? 0);
}

export async function saveVitrineBrand(ownerId: string, payload: {
  owner_id: string; brand_name: string; logo_url: string | null;
  whatsapp: string | null; primary_color: string; updated_at: string;
}): Promise<void> {
  if (payload.owner_id !== ownerId) throw new Error("A marca só pode ser salva na própria conta.");
  const { error } = await supabase.from("promo_brand_settings" as any).upsert(payload);
  if (error) throw error;
}

export async function generateVitrineAi(expectedOwner: string, input: VitrineAiInput): Promise<VitrineAiResult> {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error || !session?.access_token || session.user.id !== expectedOwner) throw new Error("Faça login novamente para usar a IA.");
  const response = await fetch(aiWorkerUrl, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + session.access_token,
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });
  const result = await response.json().catch(() => ({})) as VitrineAiResult & { error?: string };
  if (!response.ok || !result.image) throw new Error(result.error || "Não foi possível gerar esta arte.");
  if (!/^data:image\/(png|jpeg);base64,/.test(result.image)) throw new Error("A IA retornou uma imagem inválida.");
  return result;
}

export async function storeVitrineArtwork(art: VitrineArtwork): Promise<void> {
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user || user.id !== art.ownerId) throw new Error("Sua sessão mudou. Faça login novamente antes de salvar.");
  if (art.image.size > 12 * 1024 * 1024) throw new Error("PNG maior que o limite do Cloud (12 MB).");
  const bucket = supabase.storage.from("promo-arts");
  let uploaded = false;
  for (let attempt = 0; attempt < 2 && !uploaded; attempt++) {
    const { error } = await bucket.upload(art.path, art.image, { contentType: "image/png", upsert: false });
    if (!error) { uploaded = true; break; }
    if (/already.exists|already exists|duplicate|resourcealreadyexists/i.test(error.message)) {
      const { data } = await bucket.createSignedUrl(art.path, 30);
      if (data?.signedUrl) { uploaded = true; break; }
    }
    const code = Number(error.statusCode || 0);
    if (attempt === 1 || (code >= 400 && code < 500 && code !== 408 && code !== 429)) throw error;
    await new Promise(resolve => setTimeout(resolve, 650));
  }
  if (!uploaded) throw new Error("O Storage não confirmou o upload.");
  const { error: insertError } = await supabase.from("promo_generations" as any).upsert({
    id: art.recordId, owner_id: art.ownerId, media_type: art.mediaType,
    template: art.template, format: art.format, title: art.title,
    items: art.items, caption: art.caption, storage_path: art.path,
  }, { onConflict: "id", ignoreDuplicates: true });
  if (insertError) throw new Error("Arquivo enviado, mas o histórico recusou o registro: " + insertError.message);
}

export async function getVitrineArtworkUrl(item: Pick<VitrineGeneration, "id" | "storage_path">): Promise<string> {
  if (!item.storage_path) throw new Error("Imagem não armazenada para este registro.");
  const { data, error } = await supabase.storage.from("promo-arts").createSignedUrl(item.storage_path, 120);
  if (error || !data?.signedUrl) throw new Error("Não foi possível abrir a arte.");
  return data.signedUrl;
}
