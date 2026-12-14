import {createServerFn} from "@tanstack/react-start";
import {requireSupabaseAuth} from "@/integrations/supabase/auth-middleware";
import {requirePaidFeature} from "@/lib/premium-feature-access";
import {z} from "zod";

export type VideoModel={
  id:string;title:string;description:string;storage_path:string;
  duration_seconds:number;width:number;height:number;size_bytes:number;
  active:boolean;sort_order:number;created_at:string;video_url:string;
};
const BUCKET="vitrine-video-modelos";
const NATAL_TITLE="__streammonitor_natal_private_v1__";
const WEEKLY_TITLE="__streammonitor_weekly_private_v1__";
const promoKind=z.enum(["natal","weekly"]);
const privateTitle=(kind:"natal"|"weekly")=>kind==="weekly"?WEEKLY_TITLE:NATAL_TITLE;
const pathPattern=/^templates\/[0-9a-f-]{36}\.mp4$/;
async function requireVideoAdmin(context:any){
  const {data,error}=await context.supabase.rpc("has_role",{
    _user_id:context.userId,_role:"admin"
  });
  if(error||data!==true)throw new Error("Acesso exclusivo do administrador.");
}
async function adminClient(){
  const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
  return supabaseAdmin as any;
}
/** A private storage bucket. Only signed-in, paid revendas (or admins)
 * obtain time-limited links; original videos do not become public assets.
 */
export const listVideoModels=createServerFn({method:"GET"})
  .middleware([requireSupabaseAuth])
  .handler(async({context})=>{
    await requirePaidFeature(context);
    const db=await adminClient();
    const {data:role}=await context.supabase.rpc("has_role",{
      _user_id:context.userId,_role:"admin"
    });
    const isAdmin=role===true;
    const query=db.from("vitrine_video_templates")
      .select("id,title,description,storage_path,duration_seconds,width,height,size_bytes,active,sort_order,created_at")
      .neq("title",NATAL_TITLE).neq("title",WEEKLY_TITLE)
      .order("sort_order",{ascending:true})
      .order("created_at",{ascending:false})
      .limit(150);
    if(!isAdmin)query.eq("active",true);
    const {data,error}=await query;
    if(error)throw new Error("Não foi possível consultar os vídeos.");
    const models=await Promise.all((data||[]).map(async(row:any)=>{
      const {data:signed,error:signError}=await db.storage.from(BUCKET)
        .createSignedUrl(row.storage_path,3600);
      if(signError||!signed?.signedUrl)return null;
      return {...row,video_url:signed.signedUrl} as VideoModel;
    }));
    return {models:models.filter((model):model is VideoModel=>!!model),
      is_admin:isAdmin};
  });

const createInput=z.object({
  title:z.string().trim().min(2).max(100),
  description:z.string().trim().max(350).default(""),
  path:z.string().regex(pathPattern),
  seconds:z.number().int().min(1).max(120),
  width:z.number().int().min(128).max(2160),
  height:z.number().int().min(128).max(3840),
  bytes:z.number().int().min(1024).max(104857600)
});
export const registerVideoModel=createServerFn({method:"POST"})
  .middleware([requireSupabaseAuth])
  .inputValidator((raw:unknown)=>createInput.parse(raw))
  .handler(async({context,data})=>{
    await requireVideoAdmin(context);
    if(data.title===NATAL_TITLE||data.title===WEEKLY_TITLE)throw new Error("Título reservado.");
    const db=await adminClient();
    // Confirm an object of the exact requested name exists before listing.
    const fileName=data.path.split("/")[1];
    const {data:existing,error:storageError}=await db.storage
      .from(BUCKET).list("templates",{limit:100,search:fileName});
    if(storageError||!existing?.some((object:any)=>
      object.name===fileName && (object.metadata?.mimetype==="video/mp4"||
        object.metadata?.mimetype==="video/quicktime"||
        object.metadata?.mimetype===undefined)))
      throw new Error("Arquivo não encontrado no armazenamento. Reenvie o MP4.");
    const {data:created,error}=await db.from("vitrine_video_templates")
      .insert({
        title:data.title,description:data.description,storage_path:data.path,
        duration_seconds:data.seconds,width:data.width,height:data.height,
        size_bytes:data.bytes,active:true,created_by:context.userId,
      }).select("id").single();
    if(error)throw new Error("Não foi possível salvar o modelo de vídeo.");
    return {id:created.id,created:true};
  });

export const updateVideoModel=createServerFn({method:"POST"})
  .middleware([requireSupabaseAuth])
  .inputValidator((raw:unknown)=>z.object({
    id:z.string().uuid(),active:z.boolean()
  }).parse(raw))
  .handler(async({context,data})=>{
    await requireVideoAdmin(context);
    const db=await adminClient();
    const {error}=await db.from("vitrine_video_templates")
      .update({active:data.active}).eq("id",data.id).neq("title",NATAL_TITLE).neq("title",WEEKLY_TITLE);
    if(error)throw new Error("Não foi possível atualizar o vídeo.");
    return {updated:true};
  });

export const removeVideoModel=createServerFn({method:"POST"})
  .middleware([requireSupabaseAuth])
  .inputValidator((raw:unknown)=>z.object({id:z.string().uuid()}).parse(raw))
  .handler(async({context,data})=>{
    await requireVideoAdmin(context);
    const db=await adminClient();
    const {data:row,error:lookupError}=await db.from("vitrine_video_templates")
      .select("storage_path").eq("id",data.id).neq("title",NATAL_TITLE).neq("title",WEEKLY_TITLE).maybeSingle();
    if(lookupError||!row)throw new Error("Vídeo não encontrado.");
    // Disable before removing storage. Keeping an inactive row after a
    // transient storage failure permits a safe retry without leaking links.
    const {error:disableError}=await db.from("vitrine_video_templates")
      .update({active:false}).eq("id",data.id);
    if(disableError)throw new Error("Não foi possível desativar este modelo.");
    const {error:deleteStorageError}=await db.storage.from(BUCKET).remove([row.storage_path]);
    if(deleteStorageError)throw new Error("Não foi possível apagar o MP4. O modelo ficou desativado.");
    const {error}=await db.from("vitrine_video_templates").delete().eq("id",data.id);
    if(error)throw new Error("Arquivo removido, mas o registro exige limpeza.");
    return {deleted:true};
  });

const natalFields="id,title,description,storage_path,duration_seconds,width,height,size_bytes,active,sort_order,created_at";
function validNatalDimensions(row:{duration_seconds:number;width:number;height:number;size_bytes:number},kind:"natal"|"weekly"){
 return row.duration_seconds===(kind==="weekly"?32:28)&&row.width>=256&&row.height>row.width&&Math.abs(row.width/row.height-512/910)<.025&&row.size_bytes>=1024&&row.size_bytes<=104857600;
}
async function signedNatal(db:any,row:any):Promise<VideoModel>{
 const {data,error}=await db.storage.from(BUCKET).createSignedUrl(row.storage_path,3600);
 if(error||!data?.signedUrl)throw new Error("Não foi possível abrir o vídeo padrão. Consulte novamente.");
 return {...row,video_url:data.signedUrl} as VideoModel;
}
export const getNatalDefaultVideo=createServerFn({method:"GET"})
 .middleware([requireSupabaseAuth]).inputValidator((raw:unknown)=>z.object({model:promoKind}).parse(raw)).handler(async({context,data:input})=>{
  await requirePaidFeature(context);
  const {data:role,error:roleError}=await context.supabase.rpc("has_role",{_user_id:context.userId,_role:"admin"});
  if(roleError)throw new Error("Não foi possível conferir a permissão.");
  const db=await adminClient();
  const {data,error}=await db.from("vitrine_video_templates").select(natalFields)
   .eq("title",privateTitle(input.model)).eq("duration_seconds",input.model==="weekly"?32:28).eq("active",false).order("created_at",{ascending:false}).order("id",{ascending:false}).limit(1).maybeSingle();
  if(error)throw new Error("Não foi possível consultar o vídeo padrão.");
  return {model:data?await signedNatal(db,data):null,is_admin:role===true};
 });
const natalSaveInput=z.discriminatedUnion("kind",[
 z.object({kind:z.literal("upload"),model:promoKind,path:z.string().regex(pathPattern),seconds:z.union([z.literal(32),z.literal(28)]),width:z.number().int().min(256).max(2160),height:z.number().int().min(256).max(3840),bytes:z.number().int().min(1024).max(104857600)}),
 z.object({kind:z.literal("library"),model:promoKind,id:z.string().uuid()})
]);
export const saveNatalDefaultVideo=createServerFn({method:"POST"})
 .middleware([requireSupabaseAuth]).inputValidator((raw:unknown)=>natalSaveInput.parse(raw))
 .handler(async({context,data})=>{
  await requireVideoAdmin(context);const db=await adminClient();let row:{storage_path:string;duration_seconds:number;width:number;height:number;size_bytes:number};
  if(data.kind==="library"){
   const {data:existing,error}=await db.from("vitrine_video_templates").select(natalFields).eq("id",data.id).neq("title",NATAL_TITLE).neq("title",WEEKLY_TITLE).maybeSingle();
   if(error||!existing||!validNatalDimensions(existing,data.model)||!pathPattern.test(existing.storage_path))throw new Error("Escolha o vídeo vertical com a duração do modelo selecionado.");
   const path="templates/"+crypto.randomUUID()+".mp4";
   const {error:copyError}=await db.storage.from(BUCKET).copy(existing.storage_path,path);
   if(copyError)throw new Error("Não foi possível copiar o modelo cadastrado.");
   row={storage_path:path,duration_seconds:existing.duration_seconds,width:existing.width,height:existing.height,size_bytes:existing.size_bytes};
  }else{
   const fileName=data.path.split("/")[1];
   const {data:objects,error}=await db.storage.from(BUCKET).list("templates",{limit:100,search:fileName});
   const object=objects?.find((v:any)=>v.name===fileName);
   if(error||!object||Number(object.metadata?.size)!==data.bytes)throw new Error("O armazenamento não confirmou o arquivo completo.");
   const {data:registered,error:lookupError}=await db.from("vitrine_video_templates").select("id").eq("storage_path",data.path).limit(1);
   if(lookupError||registered?.length)throw new Error("O arquivo já foi registrado. Consulte o modelo ou use a biblioteca.");
   row={storage_path:data.path,duration_seconds:data.seconds,width:data.width,height:data.height,size_bytes:data.bytes};
  }
  if(!validNatalDimensions(row,data.model))throw new Error("Use o vídeo original do modelo selecionado.");
  const {data:created,error}=await db.from("vitrine_video_templates").insert({...row,title:privateTitle(data.model),description:"Modelo privado do Gerador de promoções",active:false,created_by:context.userId}).select(natalFields).single();
  if(error||!created)throw new Error("Não foi possível salvar o vídeo padrão.");
  return {model:await signedNatal(db,created),is_admin:true};
 });
