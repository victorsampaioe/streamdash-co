import {supabase} from "@/integrations/supabase/client";
export const nativeStudio=false;
export type Artwork={recordId:string;image:Blob;path:string;ownerId:string;mediaType:"movie"|"tv";template:"four"|"featured"|"series"|"grid";format:"feed"|"story"|"landscape";title:string;items:{tmdb_id:number;media_type:"movie"|"tv";title:string}[];caption:string};
export async function loadStudioHistory(owner:string){
 const {data,error}=await supabase.from("promo_generations").select("id,title,format,storage_path,created_at").eq("owner_id",owner).order("created_at",{ascending:false}).limit(30);
 if(error)throw error;return (data??[]).map(r=>({...r,legacy_pending:0}));
}
export async function loadStudioQuota(owner:string,day:string){
 const {data,error}=await supabase.from("vitrine_ai_daily_quota" as any).select("used_count").eq("owner_id",owner).eq("quota_day",day).maybeSingle();
 if(error)throw error;return Number((data as {used_count?:number}|null)?.used_count??0);
}
export async function openStudioArtwork(path:string){
 const {data,error}=await supabase.storage.from("promo-arts").createSignedUrl(path,120);
 if(error||!data?.signedUrl)throw Error("Não foi possível abrir a arte.");
 window.open(data.signedUrl,"_blank","noopener,noreferrer");
}
export async function generateStudioArtwork(body:Record<string,unknown>){
 const {data:{session},error}=await supabase.auth.getSession();
 if(error||!session?.access_token)throw Error("Faça login novamente para usar a IA.");
 const response=await fetch("https://streammonitor-vitrine-ai.victorsampaio133.workers.dev/generate",{method:"POST",headers:{"Authorization":"Bearer "+session.access_token,"apikey":import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,"Content-Type":"application/json"},body:JSON.stringify(body)});
 const result=await response.json().catch(()=>({})) as {image?:string;error?:string};
 if(!response.ok||!result.image)throw Error(result.error||"Não foi possível gerar esta arte.");
 return result.image;
}
export async function saveStudioBrand(payload:{owner_id:string;brand_name:string;logo_url:string|null;whatsapp:string|null;primary_color:string;updated_at:string}){
 if(payload.logo_url&&!/^https:\/\//i.test(payload.logo_url))throw Error("A logo precisa usar HTTPS.");
 const {error}=await supabase.from("promo_brand_settings" as any).upsert(payload);if(error)throw error;
}
export async function storeStudioArtwork(art:Artwork){
 const {data:{user},error:authError}=await supabase.auth.getUser();
 if(authError||!user||user.id!==art.ownerId)throw Error("Sua sessão mudou. Faça login novamente antes de salvar.");
 if(art.image.size>12*1024*1024)throw Error("PNG maior que o limite do Cloud (12 MB).");
    const bucket = supabase.storage.from("promo-arts");
    let uploaded = false;
    for (let attempt = 0; attempt < 2 && !uploaded; attempt++) {
      const { error } = await bucket.upload(art.path, art.image, { contentType: "image/png", upsert: false });
      if (!error) {
        uploaded = true;
        break;
      }
      // A dropped response can mean the first upload completed despite an error.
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
