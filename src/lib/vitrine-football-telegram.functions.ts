import {currentUfcSaturday} from "./vitrine-ufc-weekly";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requirePaidFeature } from "@/lib/premium-feature-access";


const PNG_WIDTH=2160;
const PNG_HEIGHT=2700;
const MAX_PNG_BYTES=18*1024*1024; // Send as a document without Telegram photo recompression.
const MAX_DATA_URL_CHARS=25_200_000;
const sentRecently=new Map<string,number>();

/** Telegram targets belong to the reseller's enabled alert_channels only.
 * Never accept arbitrary chat IDs, bot tokens or destinations from the browser.
 */
export function parseRegisteredTelegramTarget(raw:string,defaultToken:string){
  const target=String(raw||"").trim();
  const botOverride=/^([0-9]{5,12}:[A-Za-z0-9_-]{25,}):(-?[0-9]{5,20}|@[A-Za-z0-9_]{5,32})$/.exec(target);
  const token=botOverride?.[1]||defaultToken;
  const chat=botOverride?.[2]||target;
  if(!/^[0-9]{5,12}:[A-Za-z0-9_-]{25,}$/.test(token))return null;
  if(!/^-?[0-9]{5,20}$/.test(chat) &&
    !/^@[A-Za-z0-9_]{5,32}$/.test(chat))return null;
  if(chat.startsWith("-") && !/^-100[0-9]{7,17}$/.test(chat) && !/^-[0-9]{5,20}$/.test(chat))return null;
  return {token,chat};
}

export function validateFootballPosterDataUrl(dataUrl:string,sport:"football"|"basketball"|"ufc"="football",footballArena=false):Buffer{
  const width=sport==="ufc"?2160:sport==="basketball"||footballArena?3240:PNG_WIDTH;
  const height=sport==="ufc"?2880:sport==="basketball"?3240:footballArena?3546:PNG_HEIGHT;
  if(!dataUrl.startsWith("data:image/png;base64,"))throw new Error("Envie uma imagem PNG.");
  const encoded=dataUrl.slice("data:image/png;base64,".length);
  if(encoded.length>MAX_DATA_URL_CHARS || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)){
    throw new Error("O PNG é grande demais ou inválido.");
  }
  const png=Buffer.from(encoded,"base64");
  if(png.length<1000 || png.length>MAX_PNG_BYTES ||
     png.subarray(0,8).toString("hex")!=="89504e470d0a1a0a" ||
     png.toString("ascii",12,16)!=="IHDR" ||
     png.readUInt32BE(16)!==width || png.readUInt32BE(20)!==height){
    throw new Error("Não foi possível validar a arte completa em "+width+" × "+height+".");
  }
  return png;
}

export const sendVitrineFootballToRegisteredTelegram=createServerFn({method:"POST"})
  .middleware([requireSupabaseAuth])
  .inputValidator((raw:unknown)=>z.object({
    pngDataUrl:z.string().min(1000).max(MAX_DATA_URL_CHARS),
    date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    posterKind:z.enum(["today","finished"]).optional().default("today"),
    sport:z.enum(["football","basketball","ufc"]).optional().default("football"),
    footballArena:z.boolean().optional().default(false),
    personalOnly:z.boolean().optional().default(false),
  }).parse(raw))
  .handler(async({data,context})=>{
    await requirePaidFeature(context);
    if(data.sport==="ufc"&&data.date!==currentUfcSaturday())throw Error("A agenda UFC desta semana não está disponível.");
    // Keep service-role credentials exclusively in the server runtime.
    const {supabaseAdmin}=await import("@/integrations/supabase/client.server");

    const {data:channels,error}=await supabaseAdmin.from("alert_channels")
      .select("id,owner_id,target,enabled")
      .eq("owner_id",context.userId)
      .eq("kind","telegram")
      .eq("enabled",true)
      .order("id",{ascending:true})
      .limit(20);
    if(error)throw new Error("Não foi possível consultar seu Telegram cadastrado.");
    const valid=(channels||[])
      .map(channel=>({channel,recipient:parseRegisteredTelegramTarget(
        String(channel.target||""),process.env.TELEGRAM_BOT_TOKEN||""
      )}))
      .filter(item=>item.recipient!==null);
    if(!valid.length){
      throw new Error("Nenhum Telegram ativo foi encontrado. Cadastre e ative seu Telegram em Alertas.");
    }
    // Prefer a personal Telegram when registered, otherwise use the first
    // configured group/channel. Never broadcast to unrelated customers.
    const personal=valid.find(item=>/^[0-9]+$/.test(item.recipient!.chat));
    if(data.personalOnly&&!personal)throw new Error("Cadastre seu Telegram pessoal em Alertas para receber este teste. Nenhum grupo será utilizado.");
    const chosen=personal||valid[0];
    const destination=chosen.recipient!;
    const isArena=data.sport==="football"&&data.posterKind==="today"&&data.footballArena;
    const image=validateFootballPosterDataUrl(data.pngDataUrl,data.sport,isArena);

    // Best-effort protection against double taps / repeated identical requests.
    // Cross-instance throttling is enforced separately by application protections.
    const now=Date.now();
    const {createHash}=await import("node:crypto");
    // One duplicate per image is blocked; different posters from the same
    // day's four-fixture batches can all be sent to the owner's Telegram.
    const key=context.userId+":"+createHash("sha256").update(image).digest("hex");
    if(sentRecently.get(key) && now-(sentRecently.get(key)||0)<9000){
      throw new Error("A arte já foi enviada recentemente. Evite envios repetidos.");
    }
    if(sentRecently.size>600){
      for(const [id,last] of sentRecently)if(now-last>60_000)sentRecently.delete(id);
    }
    sentRecently.set(key,now);
    const body=new FormData();
    body.append("chat_id",destination.chat);
    body.append("caption",data.sport==="ufc"?"🥊 Eventos UFC • Stream Monitor\n📅 "+data.date.split("-").reverse().join("/"):data.sport==="basketball"?"🏀 Jogos de basquete • Stream Monitor\nConfira os jogos, horários e transmissões.\n📅 "+data.date.split("-").reverse().join("/"):data.posterKind==="finished"
      ?"🏆 FIM DE JOGO • Stream Monitor\nResultado final confirmado.\n📅 "+data.date.split("-").reverse().join("/")
      :"⚽ Eventos de hoje • Stream Monitor\nConfira os jogos, horários e transmissões.\n📅 "+data.date.split("-").reverse().join("/"));
    body.append("document",new Blob([new Uint8Array(image)],{type:"image/png"}),
      (data.sport==="ufc"?"stream-monitor-ufc-":data.sport==="basketball"?"stream-monitor-basquete-":data.posterKind==="finished"?"stream-monitor-fim-de-jogo-":"stream-monitor-futebol-")+
        data.date+(data.sport==="ufc"?"-2160x2880.png":data.sport==="basketball"?"-3240x3240.png":isArena?"-arena-premium-3240x3546.png":"-2160x2700.png"));

    try{
      const response=await fetch("https://api.telegram.org/bot"+destination.token+"/sendDocument",{
        method:"POST",body,signal:AbortSignal.timeout(25000)
      });
      const result=await response.json().catch(()=>null);
      if(!response.ok || result?.ok!==true){
        if(response.status===403 || response.status===400){
          throw new Error("O bot não conseguiu enviar a foto. Inicie o bot no Telegram ou libere o envio de arquivos no grupo/canal cadastrado.");
        }
        if(response.status===429)throw new Error("Telegram limitou os envios. Tente novamente mais tarde.");
        throw new Error("Telegram recusou o envio. Confira o Telegram cadastrado e tente novamente.");
      }
      return {ok:true,delivered:1};
    }catch(error){
      sentRecently.delete(key);
      if(error instanceof Error && (
        error.message.startsWith("O bot")||error.message.startsWith("Telegram ")
      ))throw error;
      throw new Error("Não foi possível entregar a imagem ao Telegram cadastrado. Tente novamente.");
    }
  });
