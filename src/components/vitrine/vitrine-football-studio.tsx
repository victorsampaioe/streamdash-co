import { useEffect, useMemo, useRef, useState } from "react";
import {useRouteContext} from "@tanstack/react-router";
import {getCinematicBannerBrand} from "@/lib/vitrine-cinematic.functions";
import {saveGlobalVitrineLogo,refreshGlobalVitrineBrand} from "@/lib/vitrine-global-brand";
import { useQuery,useQueryClient } from "@tanstack/react-query";
import {readArenaBackground,saveArenaBackground} from "@/lib/vitrine-basketball-background-client";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { prepareTransparentLogo } from "@/lib/vitrine-image";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {FootballPlayerSpotlightLab} from "@/components/vitrine/football-player-spotlight-lab";
import { Download, RefreshCw, Trophy, Send } from "lucide-react";
import { FOOTBALL_POSTER_PALETTES } from "@/components/vitrine/football-schedule-poster";
import { getVitrineFootballMatches, type FootballMatch } from "@/lib/vitrine-football.functions";
import { getVitrineFootballExportImages } from "@/lib/vitrine-football-export.functions";
import { drawFootballPngFallback, drawBasketballPng, drawUfcPng, drawFootballArenaPng } from "@/lib/vitrine-football-canvas-fallback";
import { nationalTeamFlagFallback } from "@/lib/vitrine-football-ptbr";
import { offlineFootballFlag } from "@/lib/vitrine-football-offline-flags";
import { resolveMatchesWithAvailableBadges } from "@/lib/vitrine-football-verified-badges";
import { isVerifiedFinishedFootballMatch,parseFootballFinalScore } from "@/lib/vitrine-football-results";
import { footballTeamNamePtBR } from "@/lib/vitrine-football-ptbr";
import { footballBroadcastFixtureKey,cleanVerifiedBroadcasts } from "@/lib/vitrine-football-broadcast-cache";
import { sendVitrineFootballToRegisteredTelegram } from "@/lib/vitrine-football-telegram.functions";

const today = () => new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Fortaleza", year: "numeric", month: "2-digit", day: "2-digit",
}).format(new Date());
const tomorrow = () => new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Fortaleza", year: "numeric", month: "2-digit", day: "2-digit",
}).format(new Date(Date.now()+24*60*60*1000));
type Branding = { name: string; logo: string; contact: string; accent: string };
const fallbackBrand: Branding = {name:"Stream Monitor",logo:"/favicon.ico",contact:"",accent:"#146df2"};
/** Keep crest data URLs small, to avoid Safari's large SVG/foreignObject memory limit. */
async function compactCrest(input:string):Promise<string>{
  return new Promise(resolve=>{
    const image=new Image();
    image.onload=()=>{
      try{
        const scale=Math.min(1,192/Math.max(image.naturalWidth,image.naturalHeight));
        const canvas=document.createElement("canvas");
        canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
        canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
        const context=canvas.getContext("2d");
        if(!context)return resolve(input);
        context.drawImage(image,0,0,canvas.width,canvas.height);
        const compact=canvas.toDataURL("image/png");
        canvas.width=canvas.height=0;
        resolve(compact.length>30?compact:input);
      }catch{resolve(input)}
    };
    image.onerror=()=>resolve(input);
    image.src=input;
  });
}

const safeColor = (input: string | undefined) => /^#[0-9a-f]{6}$/i.test(input||"") ? input! : "#146df2";

/** Remove legacy browser cache; retain brand, color and other preferences. */
function preserveFootballChannels<T extends {matches:FootballMatch[]}>(data:T,_day:string):T {
  if(typeof window!=="undefined"){
    try{
      for(let i=window.localStorage.length-1;i>=0;i--){
        const key=window.localStorage.key(i);
        if(key?.startsWith("streammonitor:verified-football-channels:"))
          window.localStorage.removeItem(key);
      }
    }catch{/* Private browsing must not block the Vitrine. */}
  }
  return data;
}

/** Automated posters: four fixtures (eight clubs) per artwork, with automatic pagination. */
export function VitrineFootballStudio({initialSport="football"}:{initialSport?:"football"|"basketball"|"ufc"}={}) {
  const {user:authenticatedUser}=useRouteContext({from:"/_authenticated"});
  const qc=useQueryClient();
  const loadBrand=useServerFn(getCinematicBannerBrand);
  const globalBrand=useQuery({queryKey:["vitrine-global-brand",authenticatedUser.id],queryFn:()=>loadBrand(),staleTime:0,refetchOnWindowFocus:true,refetchOnMount:"always"});
  const [savingLogo,setSavingLogo]=useState(false);
  const load = useServerFn(getVitrineFootballMatches);
  const inlineAssets = useServerFn(getVitrineFootballExportImages);
  const sendRegisteredTelegram = useServerFn(sendVitrineFootballToRegisteredTelegram);
  const [brand, setBrand] = useState<Branding>(fallbackBrand);

  const [selectedColor, setSelectedColor] = useState<string | null>(null);
  const [colorStorageKey, setColorStorageKey] = useState<string | null>(null);
  // Render PNGs before tapping: iOS Web Share needs an active user gesture.
  const [preparedExports,setPreparedExports]=useState<Record<number,{signature:string;file:File;previewUrl:string}>>({});
  const [prepareErrors,setPrepareErrors]=useState<Record<number,string>>({});
  const [retrying,setRetrying]=useState<number|null>(null);
  const [telegramSending,setTelegramSending]=useState(false);
  const previewUrls=useRef<string[]>([]);
  useEffect(()=>()=>{for(const url of previewUrls.current)URL.revokeObjectURL(url);},[]);
  const [sport,setSport]=useState<"football"|"basketball"|"ufc">(initialSport);
  const [savingBackground,setSavingBackground]=useState(false);
  const ufc=sport==="ufc";
  const basketball=sport!=="football"; // shared fixed-background arena workflow
  const [todayLayout,setTodayLayout]=useState<"classic"|"grid"|"arena"|"arena-purple"|"arena-red"|"spotlight">("classic");
  const [posterMode,setPosterMode]=useState<"today"|"finished">("today");
  const footballArena=sport==="football"&&posterMode==="today"&&(todayLayout==="arena"||todayLayout==="arena-purple"||todayLayout==="arena-red");
  const spotlight=sport==="football"&&posterMode==="today"&&todayLayout==="spotlight";
  const arenaTheme=todayLayout==="arena-purple"?"purple":todayLayout==="arena-red"?"red":"blue";
  const arenaLabel=arenaTheme==="purple"?"Modelo 4 · Arena Roxa":arenaTheme==="red"?"Modelo 5 · Arena Vermelha":"Modelo 3 · Arena Premium";
  const squareArt=basketball||footballArena;
  const arenaSport=footballArena?"football-arena":ufc?"ufc":"basketball";
  const basketballTemplate=useQuery({queryKey:["arena-official-background-v3",arenaSport],queryFn:()=>readArenaBackground(arenaSport),enabled:squareArt,staleTime:60_000,retry:1});
  const [basketballBackground,setBasketballBackground]=useState("");
  useEffect(()=>{const blob=basketballTemplate.data?.background;if(!squareArt||!blob){setBasketballBackground("");return;}const url=URL.createObjectURL(blob);setBasketballBackground(url);return ()=>URL.revokeObjectURL(url);},[squareArt,arenaSport,basketballTemplate.data?.background]);
  const [day, setDay] = useState(today);

  // Only a presentation filter: no fixture or cached channel is deleted.
  const [onlyWithBroadcast,setOnlyWithBroadcast]=useState(false);
  const [selectedFinalId,setSelectedFinalId]=useState("");

  useEffect(() => {
    let active = true;
    async function fetchBrand() {
      const {data:{user}} = await supabase.auth.getUser();
      if (!user) return;
      const storageKey="streammonitor-football-color:"+user.id;
      setColorStorageKey(storageKey);
      try {
        const stored=window.localStorage.getItem(storageKey);
        setSelectedColor(stored && /^#[0-9a-f]{6}$/i.test(stored) ? stored : null);
      } catch { setSelectedColor(null); }

    }
    void fetchBrand();
    return () => {active=false;};
  }, []);

  useEffect(()=>{const p=globalBrand.data?.brands?.[0];if(p?.owner_id===authenticatedUser.id)setBrand({name:p.name,logo:p.logo_url,contact:p.whatsapp,accent:safeColor(p.color)});},[globalBrand.data,authenticatedUser.id]);
  const adminAccess=useQuery({queryKey:["vitrine-sports-admin",authenticatedUser.id],queryFn:async()=>{
    const {data,error}=await supabase.rpc("has_role",{_user_id:authenticatedUser.id,_role:"admin"});
    if(error)throw error;return data===true;
  },staleTime:30000,retry:1});
  // Decode once, as origin-clean pixels. An img tag may display a remote logo
  // even when that host prevents Canvas export. Use the bounded image proxy
  // before falling back to the direct CORS path.
  const logoSource=brand.logo;
  const logoResult=useQuery({
    queryKey:["vitrine-sports-logo-v2",authenticatedUser.id,logoSource,ufc],
    enabled:globalBrand.isSuccess&&!savingLogo,
    staleTime:300000,retry:false,
    queryFn:async()=>{
      async function toPng(src:string):Promise<string>{
        if(!src)throw Error("Logo vazia.");
        const img=new Image();
        if(/^https?:\/\//i.test(src))img.crossOrigin="anonymous";
        let timer:ReturnType<typeof setTimeout>|undefined;
        try{
          await new Promise<void>((resolve,reject)=>{timer=setTimeout(()=>reject(Error("Tempo limite da logo.")),8000);img.onload=()=>resolve();img.onerror=()=>reject(Error("Logo indisponível."));img.src=src;});
          if(!img.naturalWidth||!img.naturalHeight)throw Error("Logo inválida.");
          const canvas=document.createElement("canvas");
          const scale=Math.min(1,1200/Math.max(img.naturalWidth,img.naturalHeight));
          canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
          const ctx=canvas.getContext("2d");if(!ctx)throw Error("Canvas indisponível.");
          try{ctx.drawImage(img,0,0,canvas.width,canvas.height);return canvas.toDataURL("image/png");}
          finally{canvas.width=canvas.height=0;}
        }finally{if(timer)clearTimeout(timer);}
      }
      if(!logoSource)return {logo:"",warning:""};
      const direct=await toPng(logoSource).catch(()=>null);
      if(direct)return {logo:await prepareTransparentLogo(direct,true,ufc),warning:""};
      if(/^https:\/\//i.test(logoSource)){
        try{
          const result=await inlineAssets({data:{urls:[logoSource]}});
          const src=result.images?.[logoSource];
          if(src){const png=await toPng(src);return {logo:await prepareTransparentLogo(png,true,ufc),warning:""};}
        }catch{/* preserve fixtures if the external logo host is unavailable */}
      }
      return {logo:"",warning:"A logo cadastrada não pôde ser carregada. Envie o arquivo original em Trocar logo padrão para aplicar a marca nas artes; os jogos continuam disponíveis."};
    },
  });
  const transparentLogo=logoResult.data?.logo||"";
  const logoReady=logoResult.isSuccess&&!logoResult.isFetching;
  const canManageBackground=adminAccess.data===true||basketballTemplate.data?.isAdmin===true;

  const accent=basketball?"#ff8500":footballArena&&arenaTheme!=="blue"?(arenaTheme==="purple"?"#d65bff":"#ff404c"):selectedColor||brand.accent;
  const chooseColor=(value:string)=>{
    const color=safeColor(value);
    if(basketball)return;
    setSelectedColor(color);
    if(colorStorageKey){
      try{window.localStorage.setItem(colorStorageKey,color)}catch{/* Private browsing can block local storage. */}
    }
  };

  // Preserve loaded games while navigating; confirmed channels persist on the server.
  const manualTransmissionRefresh=useRef(false);
  const games = useQuery({
    queryKey:["vitrine-sports-v7",sport,day],
    queryFn:async()=>{
      const refreshTransmissions=manualTransmissionRefresh.current;
      manualTransmissionRefresh.current=false;
      const response=await load({data:{date:day,refreshTransmissions,sport}});
      if(response.source!==(sport==="basketball"?"FTWB":"TROPA")||(response.sport??"football")!==sport)throw new Error("Não foi possível confirmar os eventos. Atualize novamente.");
      return sport!=="football"?response:preserveFootballChannels(response,day);
    },
    // Keep searching automatically; artwork/model switches must not reset the results.
    staleTime:posterMode==="finished"?20_000:60_000,
    refetchOnMount:true,
    refetchOnWindowFocus:true,
    refetchInterval:posterMode==="finished"?60_000:120_000,
    refetchIntervalInBackground:true,
    retry:1,
  });
  const finishedMatches=useMemo(()=>(games.data?.matches??[])
    .filter(isVerifiedFinishedFootballMatch),[games.data]);
  const selectedFinal=useMemo(()=>finishedMatches.find(match=>
    [match.home,match.away,match.day].join("|")===selectedFinalId
  )||null,[finishedMatches,selectedFinalId]);
  // Preserve all verified FTWB fixtures, even if an image host cannot
  // serve the real crest. The PNG renders a neutral initials badge instead.
  const sourceMatches=useMemo(()=>posterMode==="finished"
    ?(selectedFinal?[selectedFinal]:[])
    :(games.data?.matches??[]),[games.data,posterMode,selectedFinal]);
  const [validatedPhotos,setValidatedPhotos]=useState<Record<string,boolean>>({});
  useEffect(()=>{
    let mounted=true;
    const urls=[...new Set(sourceMatches.map(match=>match.playerPhoto).filter((url):url is string=>!!url))].slice(0,32);
    for(const url of urls){
      const image=new Image();
      image.crossOrigin="anonymous";
      image.onload=()=>{if(mounted)setValidatedPhotos(prev=>({...prev,[url]:true}))};
      image.onerror=()=>{if(mounted)setValidatedPhotos(prev=>({...prev,[url]:false}))};
      image.src=url;
    }
    return ()=>{mounted=false};
  },[sourceMatches]);
  // Preload the same vetted crest bytes for the on-screen preview AND PNG.
  // Previously, only the hidden export copy was inlined, so browser/CORS errors
  // could silently hide shields from the visible cards or exported image.
  // Local circular flags cover national fixtures without making slow,
  // failure-prone network requests (particularly on Safari). Proxy only the
  // emblems which are not already bundled for the selected match.
  const crestUrls=useMemo(()=>ufc?[]:[...new Set(sourceMatches.flatMap(match=>{
    const choices=[
      [match.homeBadge,nationalTeamFlagFallback(match.home,match.league)],
      [match.awayBadge,nationalTeamFlagFallback(match.away,match.league)],
    ];
    return choices.flatMap(([source,flag])=>{
      const code=flag?.match(/\/([\w-]+)\.png$/)?.[1]||"";
      if(offlineFootballFlag(code))return [] as string[];
      return [source,flag];
    });
  }).filter((url):url is string=>!!url&&/^https:\/\//i.test(url)))],[sourceMatches,ufc]);
  // Server authorizes the official crest URLs returned for THIS fixture date.
  // There is no fixed team list or overall badge limit, only per-call batches.
  const crestProofs:Record<string,string>=games.data?.crestProofs||{};
  const crestKey=JSON.stringify({crestUrls,day,crestProofs});
  const [crestMedia,setCrestMedia]=useState<{
    key:string;ready:boolean;images:Record<string,string>;unavailable:string[]
  }>({key:"[]",ready:true,images:{},unavailable:[]});
  const inlineAssetsRef=useRef(inlineAssets);
  inlineAssetsRef.current=inlineAssets;
  useEffect(()=>{
    let cancelled=false;
    if(!crestUrls.length){
      setCrestMedia({key:crestKey,ready:true,images:{},unavailable:[]});
      return ()=>{cancelled=true};
    }
    setCrestMedia({key:crestKey,ready:false,images:{},unavailable:[]});
    void (async()=>{
      const chunks:string[][]=[];
      for(let i=0;i<crestUrls.length;i+=16)chunks.push(crestUrls.slice(i,i+16));
      // Load ONLY today's teams, three small 16-image requests at a time.
      // Never truncate the league list and never run an unbounded burst of
      // CDN downloads that can overwhelm iPhones or the fixture provider.
      const received:Record<string,string>={};
      for(let i=0;i<chunks.length&&!cancelled;i+=3){
        const results=await Promise.allSettled(chunks.slice(i,i+3).map(urls=>
          inlineAssetsRef.current({data:{
            urls,date:day,
            crestProofs:Object.fromEntries(urls.filter(url=>crestProofs[url])
              .map(url=>[url,crestProofs[url]])),
          }})
        ));
        for(const result of results){
          if(result.status==="fulfilled")Object.assign(received,result.value.images||{});
        }
      }
      if(cancelled)return;
      // Rasterise on the client only after the authenticated server has vetted
      // the URL and inlined its image. No cross-origin drawing or unknown hosts.
      const images:Record<string,string>={};
      await Promise.all(Object.entries(received).map(async([url,data])=>{
        images[url]=await compactCrest(data);
      }));
      if(cancelled)return;
      setCrestMedia({key:crestKey,ready:true,images,
        unavailable:crestUrls.filter(url=>!images[url])});
    })();
    return ()=>{cancelled=true};
  },[crestKey]);
  const crestsReady=crestMedia.key===crestKey&&crestMedia.ready;
  const matchesToShow=useMemo(()=>posterMode==="today"&&onlyWithBroadcast
    ?sourceMatches.filter(match=>cleanVerifiedBroadcasts(match.broadcasts).length>0)
    :sourceMatches,[sourceMatches,onlyWithBroadcast,posterMode]);
  const selectedBadges=useMemo(()=>ufc?{visible:sourceMatches,missingImages:0,matchesWithMissingImages:0}:crestsReady
    ?resolveMatchesWithAvailableBadges(matchesToShow,crestMedia.images)
    :{visible:[] as FootballMatch[],missingImages:0,matchesWithMissingImages:0},
    [matchesToShow,crestsReady,crestMedia.images,ufc,sourceMatches]);
  const groups=useMemo(()=>{
    if(spotlight||footballArena)return [];
    if(posterMode==="finished")return selectedFinal&&selectedBadges.visible.length?[selectedBadges.visible]:[];
    if(squareArt&&(!basketballBackground||!games.isSuccess||games.isFetching))return [];
    if(squareArt&&games.isSuccess&&sourceMatches.length===0)return [[]] as FootballMatch[][];
    const chunkSize=footballArena?8:basketball?3:todayLayout==="grid"?10:4;
    const chunks:FootballMatch[][]=[];
    for(let i=0;i<selectedBadges.visible.length;i+=chunkSize)
      chunks.push(selectedBadges.visible.slice(i,i+chunkSize));
    return chunks;
  },[spotlight,squareArt,footballArena,basketball,basketballBackground,games.isSuccess,games.isFetching,sourceMatches.length,posterMode,selectedFinal,todayLayout,selectedBadges.visible]);
  const exportSignature=useMemo(()=>JSON.stringify({
    owner:authenticatedUser.id,brandReady:globalBrand.isSuccess,logoReady,savingLogo,day,sport,basketballBackground,posterMode,todayLayout,accent,brand,transparentLogo,groups,validatedPhotos,
    crestKey,crestsReady,crestImages:crestMedia.images
  }),[authenticatedUser.id,globalBrand.isSuccess,logoReady,savingLogo,day,sport,basketballBackground,posterMode,accent,brand,transparentLogo,groups,validatedPhotos,
    crestKey,crestsReady,crestMedia.images,todayLayout]);
  // A single native 2160×2700 render produces the preview AND the exact same
  // PNG used for downloads and the registered Telegram. No DOM screenshots.
  const savePreviewFile=(index:number,file:File,signature:string)=>{
    const previewUrl=URL.createObjectURL(file);
    previewUrls.current.push(previewUrl);
    setPreparedExports(prev=>({...prev,[index]:{signature,file,previewUrl}}));
  };
  async function createPngFile(index:number):Promise<{file:File}>{
    if(!globalBrand.isSuccess||!logoReady||savingLogo)throw Error("Aguarde a identidade padrão da revenda.");
    const group=groups[index];
    if(!group||(!squareArt&&!group.length))throw new Error("Nenhum jogo disponível para esta arte.");
    if(!crestsReady)throw new Error("Ainda carregando escudos das equipes.");
    // Group already contains only resolved real emblems; do not replace them
    // with arbitrary country flags or initials at PNG time.
    const matches=group;
    const featured=group.find(match=>!!match.playerPhoto&&validatedPhotos[match.playerPhoto]===true);
    const trustedAsset=async(src:string,label:string)=>{
      if(!/^https:\/\//i.test(src))return src;
      const result=await inlineAssetsRef.current({data:{urls:[src]}});
      if(result.images?.[src])return result.images[src];
      // Canvas can still load image if the origin permits CORS; otherwise
      // the renderer raises an error instead of returning an incomplete PNG.
      console.warn("[vitrine-futebol] Própria fonte não autorizou proxy:",label);
      return src;
    };
    const [logo,playerPhoto]=await Promise.all([
      Promise.resolve(transparentLogo),
      featured?.playerPhoto?trustedAsset(featured.playerPhoto,"jogador"):Promise.resolve("")
    ]);
    const filename=footballArena?"stream-monitor-futebol-arena-"+(arenaTheme==="purple"?"roxa":arenaTheme==="red"?"vermelha":"premium")+"-"+day+"-arte-"+(index+1)+"-3240x3546.png":basketball?"stream-monitor-"+(ufc?"ufc":"basquete")+"-"+day+"-arte-"+(index+1)+"-3240x3240.png":posterMode==="finished"
      ?"stream-monitor-fim-de-jogo-"+day+"-"+(index+1)+"-2160x2700.png"
      :todayLayout==="grid"
      ?"stream-monitor-jogos-em-grade-"+day+"-arte-"+(index+1)+"-2160x2700.png"
      :"stream-monitor-futebol-"+day+"-arte-"+(index+1)+"-2160x2700.png";
    try{
      const file=await (ufc?drawUfcPng:footballArena?drawFootballArenaPng:basketball?drawBasketballPng:drawFootballPngFallback)({
        matches,day,accent,logo,contact:brand.contact,arenaTheme,
        name:logoResult.data?.warning?"":brand.name,filename,playerPhoto:squareArt?"":playerPhoto,basketballBackground:squareArt?basketballBackground:undefined,
        kind:posterMode==="today"&&todayLayout==="grid"?"grid":posterMode,
      });
      return {file};
    }catch(error){
      console.error("[vitrine-futebol] export arte "+(index+1),error);
      throw new Error("Arte "+(index+1)+": "+
        (error instanceof Error?error.message:"Não foi possível gerar o PNG."));
    }
  }
  function downloadBlob(file:File){
    const url=URL.createObjectURL(file);
    const anchor=document.createElement("a");
    anchor.href=url;
    anchor.download=file.name;
    anchor.rel="noopener";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  // Prepare full-size artifacts before the click: iOS needs an active user gesture.
  useEffect(()=>{
    let cancelled=false;
    // Revoke previous previews before preparing a new day, color or reseller.
    for(const url of previewUrls.current)URL.revokeObjectURL(url);
    previewUrls.current=[];
    setPreparedExports({});
    setPrepareErrors({});
    if(!crestsReady||!globalBrand.isSuccess||!logoReady||savingLogo)return ()=>{cancelled=true};
    const handle=window.setTimeout(()=>{
      void (async()=>{
        for(let i=0;i<groups.length&&!cancelled;i++){
          try{
            const {file}=await createPngFile(i);
            if(!cancelled)savePreviewFile(i,file,exportSignature);
          }catch(error){
            if(!cancelled)setPrepareErrors(prev=>({...prev,[i]:
              error instanceof Error?error.message:"Não foi possível gerar o PNG."}));
          }
        }
      })();
    },160);
    return ()=>{cancelled=true;window.clearTimeout(handle)};
  },[exportSignature]);

  const readyFile=(index:number)=>{
    const cached=preparedExports[index];
    return globalBrand.isSuccess&&logoReady&&!savingLogo&&cached?.signature===exportSignature?cached.file:null;
  };
  async function retryExport(index:number){
    if(!crestsReady){toast.info("Preparando escudos dos times para a arte.");return;}
    if(retrying!==null)return;
    setRetrying(index);
    setPrepareErrors(prev=>{const next={...prev};delete next[index];return next});
    try{
      const {file}=await createPngFile(index);
      savePreviewFile(index,file,exportSignature);
      toast.success("Arte pronta. Agora você pode baixar ou enviar ao Telegram.");
    }catch(error){
      const message=error instanceof Error?error.message:"Falha na geração do PNG.";
      setPrepareErrors(prev=>({...prev,[index]:message}));
      toast.error(message);
    }finally{
      setRetrying(null);
    }
  }

  async function sendImageToMyTelegram(file:File){
    if(telegramSending)return;
    setTelegramSending(true);
    try{
      if(file.size>18*1024*1024){
        throw new Error("Este PNG excede o limite de 18 MB para envio pelo bot.");
      }
      // Bot credentials and the recipient chat are resolved on the server,
      // using only Telegram channels active for the signed-in reseller.
      const pngDataUrl=await new Promise<string>((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>{
          const result=reader.result;
          if(typeof result==="string")resolve(result);
          else reject(new Error("Não foi possível abrir o PNG para envio."));
        };
        reader.onerror=()=>reject(new Error("Falha ao ler o arquivo PNG."));
        reader.readAsDataURL(file);
      });
      const result=await sendRegisteredTelegram({data:{pngDataUrl,date:day,posterKind:posterMode,sport,footballArena}});
      if(!result?.ok)throw new Error("Telegram não confirmou o recebimento.");
      toast.success("Banner enviado ao Telegram cadastrado da sua revenda!");
    }catch(error){
      toast.error(error instanceof Error?error.message:
        "Não foi possível enviar ao Telegram cadastrado.");
    }finally{setTelegramSending(false);}
  }
  function exportPoster(index:number,mode:"download"|"telegram"){
    if(!crestsReady){toast.info("Carregando escudos dos times. A exportação ficará pronta automaticamente.");return;}
    const file=readyFile(index);
    if(!file){
      if(prepareErrors[index]){void retryExport(index);return;}
      toast.info("Preparando a arte completa em PNG. O botão ficará pronto automaticamente.");
      return;
    }
    if(mode==="telegram"){
      void sendImageToMyTelegram(file);
      return;
    }
    // Same file-download flow as Vitrine Banner on all devices.
    // Don't open a separate full-screen browser preview on iPhone.
    downloadBlob(file);
    toast.success("Banner completo salvo em PNG.");
  }

  return <main className="mx-auto max-w-7xl min-w-0 space-y-5 px-3 py-5 sm:space-y-6 sm:px-5 sm:py-8">
    <section className="relative overflow-hidden rounded-3xl border border-sky-500/25 bg-gradient-to-br from-[#10305a] via-[#08182f] to-card p-4 shadow-[0_18px_60px_-45px_rgba(37,99,235,.65)] sm:p-7">
      <div className="pointer-events-none absolute -right-10 -top-12 h-48 w-48 rounded-full bg-sky-400/10 blur-3xl" aria-hidden="true"/>
      <div className="relative space-y-4">
        <span className="inline-flex items-center gap-2 rounded-full border border-sky-400/25 bg-sky-400/10 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-sky-300">
          <Trophy className="h-4 w-4"/> Artes para revendedores
        </span>
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">Vitrine <span className="text-sky-400">{ufc?"UFC":basketball?"Basquete":"Futebol"}</span></h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">Escolha os jogos, personalize sua arte e compartilhe com seus clientes.</p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1"><p className="text-xs text-slate-300">{ufc?(day===tomorrow()?"Eventos de amanhã":"Eventos de hoje"):posterMode==="finished"?"Resultados finais confirmados":day===tomorrow()?"Jogos de amanhã":"Jogos de hoje"}</p>{games.isSuccess&&<p className="text-xs font-semibold text-sky-300">{games.data.fixtureCount} {games.data.fixtureCount===1?(ufc?"evento":"jogo"):(ufc?"eventos":"jogos")}</p>}{games.isSuccess&&<p className="text-xs text-slate-300">Atualizado: {new Date(games.data.checkedAt).toLocaleString("pt-BR")}</p>}</div>
          <Button type="button" variant="outline" disabled={games.isFetching}
            className="h-10 rounded-xl border-sky-400/30 bg-sky-400/10 text-sky-100 hover:bg-sky-400/20"
            onClick={()=>{ manualTransmissionRefresh.current=true; void games.refetch(); }}>
            <RefreshCw size={16} className={games.isFetching?"mr-2 animate-spin":"mr-2"}/>
            {games.isFetching?"Atualizando...":posterMode==="finished"?"Atualizar resultados":"Atualizar eventos"}
          </Button>
        </div>
        <details className="group rounded-xl border border-sky-400/15 bg-slate-950/20 px-3 py-2 text-xs text-slate-300">
          <summary className="cursor-pointer font-semibold text-sky-200">Detalhes da ferramenta</summary>
          <p className="mt-2 leading-relaxed">
            {spotlight?"Artes individuais dos principais confrontos. PNG em 2160 × 2880 pixels.":footballArena?"Até 8 jogos por arte. PNG em 3240 × 3546 pixels.":basketball?"Até 3 eventos por arte. PNG em 3240 × 3240 pixels.":posterMode==="finished"
              ?"A arte usa um placar final confirmado e identifica os dois times."
              :todayLayout==="grid"
                ?"Modelo Grade: até 10 jogos em duas colunas. A arte PNG tem 2160 × 2700 pixels."
                :"Modelo Clássico: até 4 jogos por arte. O PNG tem 2160 × 2700 pixels."}
            {" "}{sport==="basketball"?"Principais competições e até 12 partidas por dia. Os canais ausentes são pesquisados em fontes de programação; só aparecem quando confirmados.":"Jogos e canais são recebidos diretamente da API. Atualizar eventos consulta a fonte novamente, sem dados antigos."}
          </p>
        </details>
        {!ufc&&!crestsReady&&sourceMatches.length>0&&<p className="text-xs text-sky-200" role="status">Preparando escudos reais para as artes…</p>}
        {crestsReady&&selectedBadges.matchesWithMissingImages>0&&
          <p role="status" className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-3 text-xs text-amber-300">
            Alguns escudos não carregaram. Os jogos permanecem disponíveis com a sigla do time no lugar da imagem.
          </p>}
      </div>
    </section>
    <div className="grid grid-cols-3 gap-2" aria-label="Modalidade esportiva">
      <Button variant={!basketball?"default":"outline"} onClick={()=>{setSport("football");setDay(today());setPosterMode("today");setSelectedFinalId("");}}>⚽ Futebol</Button>
      <Button variant={sport==="basketball"?"default":"outline"} onClick={()=>{setSport("basketball");setDay(today());setPosterMode("today");setSelectedFinalId("");}}>🏀 Basquete</Button>
      <Button variant={ufc?"default":"outline"} onClick={()=>{setSport("ufc");setDay(today());setPosterMode("today");setSelectedFinalId("");}}>🥊 UFC</Button>
    </div>
    <Card className="space-y-2 p-4">
      <h2 className="font-bold">Identidade padrão da revenda</h2>
      <div className="flex items-center gap-3"><img src={brand.logo} alt="Logo padrão" className="h-12 w-20 object-contain"/><div className="min-w-0 text-xs text-muted-foreground"><p className="font-semibold">{brand.name}</p><p>{brand.contact||"WhatsApp não cadastrado"}</p></div></div>
      <label className="block text-sm font-semibold">Trocar logo padrão
        <input type="file" accept="image/png,image/jpeg,image/webp" disabled={savingLogo||!globalBrand.isSuccess} className="mt-1 block w-full text-xs" onChange={async e=>{const file=e.target.files?.[0];if(!file||savingLogo)return;setSavingLogo(true);try{const logo=await saveGlobalVitrineLogo(file,authenticatedUser.id);setBrand(b=>({...b,logo}));refreshGlobalVitrineBrand(qc);toast.success("Logo salva para todas as vitrines.");}catch(error){toast.error(error instanceof Error?error.message:"Falha ao salvar logo.");}finally{setSavingLogo(false);}}}/>
      </label>
      <p className="text-xs text-muted-foreground">PNG, JPG ou WebP até 3 MB. O arquivo será usado em todas as suas artes, banners e vídeos.</p>
      {logoResult.isFetching&&<p role="status" className="text-xs text-muted-foreground">Preparando a logo para exportação…</p>}
      {logoResult.data?.warning&&<p role="alert" className="text-xs text-amber-400">{logoResult.data.warning}</p>}
    </Card>
    {ufc&&<div className="grid grid-cols-2 gap-2"><Button variant={day===today()?"default":"outline"} onClick={()=>setDay(today())}>Hoje</Button><Button variant={day===tomorrow()?"default":"outline"} onClick={()=>setDay(tomorrow())}>Amanhã</Button></div>}
    {!basketball&&<div className="grid grid-cols-3 gap-2" role="tablist" aria-label="Tipo de arte de futebol">
      <Button type="button" role="tab" aria-selected={posterMode==="today"&&day===today()}
        className="h-auto min-h-12 min-w-0 whitespace-normal rounded-xl px-2 py-2 text-center text-xs leading-tight sm:text-sm"
        variant={posterMode==="today"&&day===today()?"default":"outline"}
        onClick={()=>{setPosterMode("today");setDay(today());setSelectedFinalId("");}}>
        ⚽ Jogos de hoje
      </Button>
      <Button type="button" role="tab" aria-selected={posterMode==="today"&&day===tomorrow()}
        className="h-auto min-h-12 min-w-0 whitespace-normal rounded-xl px-2 py-2 text-center text-xs leading-tight sm:text-sm"
        variant={posterMode==="today"&&day===tomorrow()?"default":"outline"}
        onClick={()=>{setPosterMode("today");setDay(tomorrow());setSelectedFinalId("");}}>
        📅 Jogos de amanhã
      </Button>
      <Button type="button" role="tab" aria-selected={posterMode==="finished"}
        className="h-auto min-h-12 min-w-0 whitespace-normal rounded-xl px-2 py-2 text-center text-xs leading-tight sm:text-sm"
        variant={posterMode==="finished"?"default":"outline"}
        onClick={()=>{setPosterMode("finished");setDay(today());setSelectedFinalId("");}}>
        🏆 Fim de jogo
      </Button>
    </div>}
    {!basketball&&posterMode==="today"&&
      <Card className="space-y-4 rounded-2xl border-sky-500/20 bg-card/80 p-4 sm:p-5" aria-label="Modelo do banner de jogos do dia">
        <div>
          <h2 className="text-base font-bold">Escolha o modelo da arte</h2>
          <p className="mt-1 text-xs text-muted-foreground">Toque em um modelo para ver a prévia. A escolha não altera os jogos.</p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" role="group" aria-label="Modelos disponíveis">
          <button type="button" aria-pressed={todayLayout==="classic"}
            onClick={()=>setTodayLayout("classic")}
            className={"min-w-0 rounded-2xl border p-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 "+
              (todayLayout==="classic"?"border-sky-400 bg-sky-500/15":"border-border bg-background/50 hover:border-sky-400/50")}>
            <span aria-hidden="true" className="mb-3 flex aspect-[4/3] flex-col gap-1 rounded-xl border border-sky-400/20 bg-gradient-to-br from-blue-900/70 to-slate-950 p-2">
              {[0,1,2,3].map(i=><span key={i} className="flex h-1/4 items-center justify-around rounded bg-white/10 px-1"><span className="h-1.5 w-1.5 rounded-full bg-sky-400"/><span className="h-1 w-7 rounded bg-white/30"/><span className="h-1.5 w-1.5 rounded-full bg-sky-400"/></span>)}
            </span>
            <span className="block text-sm font-bold">Modelo 1 · Clássico</span>
            <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">Até 4 jogos por arte.</span>
          </button>
          <button type="button" aria-pressed={todayLayout==="grid"}
            onClick={()=>setTodayLayout("grid")}
            className={"min-w-0 rounded-2xl border p-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 "+
              (todayLayout==="grid"?"border-sky-400 bg-sky-500/15":"border-border bg-background/50 hover:border-sky-400/50")}>
            <span aria-hidden="true" className="mb-3 grid aspect-[4/3] grid-cols-2 gap-1 rounded-xl border border-sky-400/20 bg-gradient-to-br from-blue-900/70 to-slate-950 p-2">
              {Array.from({length:10},(_,i)=><span key={i} className="flex items-center justify-center rounded bg-white/10"><span className="h-1 w-6 rounded bg-sky-400/70"/></span>)}
            </span>
            <span className="block text-sm font-bold">Modelo 2 · Grade</span>
            <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">Até 10 jogos em 2 colunas.</span>
          </button>
          <button type="button" aria-pressed={todayLayout==="arena"} onClick={()=>setTodayLayout("arena")} className={"min-w-0 rounded-2xl border p-3 text-left transition-colors "+(todayLayout==="arena"?"border-amber-400 bg-amber-500/15":"border-border bg-background/50 hover:border-amber-400/50")}>
            <span aria-hidden="true" className="mb-3 flex aspect-[4/3] flex-col gap-1 rounded-xl border border-sky-400/60 bg-gradient-to-b from-blue-950 via-blue-900 to-emerald-800 p-2 text-center"><span className="text-xs font-extrabold text-amber-300">⚽ ARENA PREMIUM</span><span className="grid flex-1 grid-cols-2 gap-1">{Array.from({length:8},(_,i)=><span key={i} className="rounded border border-sky-400/60 bg-slate-950/80"/>)}</span></span>
            <span className="block text-sm font-bold">Modelo 3 · Arena Premium</span><span className="mt-1 block text-xs text-muted-foreground">8 jogos por arte · 2 colunas.</span>
          </button>
          {([{id:"arena-purple",label:"Modelo 4 · Arena Roxa",name:"ARENA ROXA",border:"#d65bff",fill:"#421759",bg:"#170625"},{id:"arena-red",label:"Modelo 5 · Arena Vermelha",name:"ARENA VERMELHA",border:"#ff404c",fill:"#591920",bg:"#190507"}] as const).map(theme=>
            <button key={theme.id} type="button" aria-pressed={todayLayout===theme.id} onClick={()=>setTodayLayout(theme.id)} className="min-w-0 rounded-2xl border p-3 text-left transition-colors" style={{borderColor:todayLayout===theme.id?theme.border:undefined,backgroundColor:todayLayout===theme.id?theme.fill:undefined}}>
              <span aria-hidden="true" className="mb-3 flex aspect-[4/3] flex-col gap-1 rounded-xl border p-2 text-center" style={{borderColor:theme.border,background:"linear-gradient("+theme.fill+","+theme.bg+")"}}><span className="text-xs font-extrabold text-white">⚽ {theme.name}</span><span className="grid flex-1 grid-cols-2 gap-1">{Array.from({length:8},(_,i)=><span key={i} className="rounded border" style={{borderColor:theme.border,background:theme.bg}}/>)}</span></span>
              <span className="block text-sm font-bold">{theme.label}</span><span className="mt-1 block text-xs text-muted-foreground">8 jogos por arte · 2 colunas.</span>
            </button>)}
          <button type="button" aria-pressed={spotlight} onClick={()=>setTodayLayout("spotlight")} className={"min-w-0 rounded-2xl border p-3 text-left transition-colors "+(spotlight?"border-violet-400 bg-violet-500/15":"border-border bg-background/50 hover:border-violet-400/50")}>
            <span aria-hidden="true" className="mb-3 flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-xl border border-violet-400/60 bg-gradient-to-br from-blue-950 via-violet-950 to-slate-950 p-2 text-center"><span className="text-xs font-extrabold text-white">DESTAQUE DA RODADA</span><span className="flex items-center gap-3"><span className="h-8 w-7 rounded-md border-2 border-sky-300/80 bg-sky-500/20"/><span className="text-xs font-bold text-white">VS</span><span className="h-8 w-7 rounded-md border-2 border-violet-300/80 bg-violet-500/20"/></span><span className="h-1 w-20 rounded bg-white/40"/></span>
            <span className="block text-sm font-bold">Modelo 6 · Destaque da Rodada</span><span className="mt-1 block text-xs text-muted-foreground">Artes individuais automáticas · 4 cores.</span>
          </button>
        </div>
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-sky-500/20 bg-sky-500/5 p-3 text-sm">
          <input type="checkbox" checked={onlyWithBroadcast} onChange={event=>setOnlyWithBroadcast(event.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-blue-500" aria-label="Mostrar somente jogos com transmissão informada"/>
          <span><strong className="block text-sm">Só jogos com transmissão identificada</strong>
            <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">Ative para ocultar partidas sem canais informados.</span>
          </span>
        </label>
        <p className="text-xs leading-relaxed text-muted-foreground">Os seis modelos utilizam os jogos reais e a marca da revenda. As arenas Roxa e Vermelha têm cores próprias. A prévia e o PNG serão atualizados após a mudança.</p>
      </Card>}
    {spotlight&&games.isSuccess&&crestsReady&&globalBrand.isSuccess&&logoReady&&!savingLogo&&<FootballPlayerSpotlightLab key={authenticatedUser.id} matches={matchesToShow} day={day} logo={transparentLogo} contact={brand.contact} brandName={brand.name} accent={accent} crestImages={crestMedia.images}/>}
    {spotlight&&games.isSuccess&&(!crestsReady||!globalBrand.isSuccess||!logoReady||savingLogo)&&<Card className="p-4 text-sm text-muted-foreground">Preparando escudos e identidade da revenda…</Card>}
    {footballArena&&<Card role="status" className="relative overflow-hidden rounded-3xl border border-amber-400/40 bg-gradient-to-br from-slate-950 via-blue-950 to-slate-950 p-8 text-center shadow-2xl sm:p-12">
      <div aria-hidden="true" className="pointer-events-none absolute -top-24 left-1/2 h-48 w-48 -translate-x-1/2 rounded-full bg-amber-400/20 blur-3xl"/>
      <div className="relative mx-auto max-w-xl space-y-4">
        <div aria-hidden="true" className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-400/50 bg-amber-500/10 text-3xl">🛠️</div>
        <span className="inline-block rounded-full border border-sky-400/40 bg-sky-500/10 px-4 py-1 text-xs font-semibold text-sky-300">Modelo em manutenção: {arenaTheme==="purple"?"Arena Roxa":arenaTheme==="red"?"Arena Vermelha":"Arena Premium"}</span>
        <h2 className="text-2xl font-extrabold text-foreground sm:text-3xl">Temporariamente em manutenção</h2>
        <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">Estamos ajustando o layout da Arena para entregar artes mais bonitas, organizadas e estáveis.</p>
        <p className="text-sm font-semibold text-amber-300">Em breve este modelo estará disponível novamente.</p>
        <p className="pt-4 text-xs text-muted-foreground/70">Stream Monitor • Sempre inovando</p>
      </div>
    </Card>}
    {squareArt&&!footballArena&&<Card className="space-y-3 border-orange-500/40 p-4">
      <h2 className="font-bold text-orange-400">{footballArena?arenaLabel:ufc?"Modelo Octógono":"Modelo Arena"} · Fundo oficial</h2>
      <p className="text-sm text-muted-foreground">{footballArena?"8 confrontos em duas colunas · PNG 3240 × 3546 pixels · logo da revenda. Os temas Roxa e Vermelha usam a base oficial com paleta própria.":"Fundo original preservado, sem moldura extra. PNG quadrado de 3240 × 3240 pixels, com logo e WhatsApp integrados. Sem eventos confirmados: SEM EVENTOS HOJE."}</p>
      {basketballTemplate.isPending&&<p className="text-sm">Carregando modelo oficial…</p>}
      {basketballTemplate.isError&&<p className="text-sm text-red-400">Não foi possível consultar o fundo oficial. <button type="button" className="underline" onClick={()=>void basketballTemplate.refetch()}>Tentar novamente</button></p>}
      {!basketballBackground&&basketballTemplate.isSuccess&&<p className="text-sm text-amber-400">Fundo oficial ainda não cadastrado pelo administrador.</p>}
      {sport==="basketball"&&basketballTemplate.data?.isAdmin&&games.isSuccess&&<p className="text-xs text-muted-foreground">Diagnóstico da consulta: {games.data.providerRecords} registros recebidos · {games.data.excludedRecords??0} descartados · {games.data.fixtureCount} partidas principais selecionadas.</p>}
      {canManageBackground&&(!footballArena||arenaTheme==="blue")&&<label className="block text-sm font-semibold">Administrador · Cadastrar fundo original (JPG, PNG ou WebP — até 15 MB)
        <input type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" disabled={savingBackground} className="mt-2 block w-full text-xs" onChange={async e=>{
          const file=e.target.files?.[0];if(!file)return;
          if(file.size>15*1024*1024){toast.error("Selecione uma imagem de até 15 MB.");return;}
          setSavingBackground(true);
          try{
            await saveArenaBackground(file,arenaSport);
            const refreshed=await basketballTemplate.refetch();
            if(!refreshed.data?.available||refreshed.isError)throw Error("Fundo enviado, mas a leitura ainda não foi confirmada. Tente atualizar.");
            toast.success("Fundo oficial salvo para todos os revendedores.");
          }catch(error){toast.error(error instanceof Error?error.message:"Falha ao salvar.");}
          finally{setSavingBackground(false);}
        }}/>
        {savingBackground&&<span>Salvando fundo…</span>}
      </label>}
      {basketballBackground&&(!footballArena||arenaTheme==="blue")&&<details><summary className="cursor-pointer text-sm">Ver fundo oficial</summary><img src={basketballBackground} alt={footballArena?"Fundo oficial da Arena Premium":ufc?"Fundo oficial da Vitrine UFC":"Fundo oficial da Vitrine Basquete"} className="mt-2 mx-auto max-w-xs w-full rounded-lg"/></details>}
    </Card>}
    {posterMode==="finished"&&<Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="text-base">Escolha uma partida finalizada</strong>
        <span className="text-xs text-muted-foreground">
          Jogos de hoje são atualizados automaticamente a cada minuto enquanto esta página estiver aberta
        </span>
      </div>
      <label className="block max-w-xs text-xs font-semibold text-muted-foreground">
        Data da partida
        <input type="date" value={day} min={today()} max={today()}
          onChange={event=>{setSelectedFinalId("");setDay(event.target.value||today());}}
          className="mt-1 block w-full rounded-lg border border-border bg-background p-2 text-sm text-foreground"/>
      </label>
      <label className="block text-xs font-semibold text-muted-foreground">
        Jogos com resultado oficial
        <select value={selectedFinalId} disabled={!finishedMatches.length}
          onChange={event=>setSelectedFinalId(event.target.value)}
          className="mt-1 block w-full rounded-lg border border-border bg-background p-3 text-sm text-foreground">
          <option value="">Selecione o jogo encerrado…</option>
          {finishedMatches.map(match=>{
            const value=[match.home,match.away,match.day].join("|");
            return <option key={value} value={value}>
              {footballTeamNamePtBR(match.home)} {match.scoreLabel} {footballTeamNamePtBR(match.away)} — {match.league}
            </option>;
          })}
        </select>
      </label>
      {!finishedMatches.length&&games.isSuccess&&<p className="text-sm text-amber-400">
        Ainda não há partidas encerradas com placar confirmado nesta data. Os resultados ficam disponíveis
        quando a nova API confirmar o fim do jogo e informar os dois placares.
      </p>}
      {selectedFinal&&<p className="text-sm text-emerald-400">
        Resultado confirmado: <strong>{footballTeamNamePtBR(selectedFinal.home)} {parseFootballFinalScore(selectedFinal.scoreLabel)?.label} {footballTeamNamePtBR(selectedFinal.away)}</strong>.
        A arte usará este placar sem alterações.
      </p>}
    </Card>}
    {!basketball&&!spotlight&&!footballArena&&<div className="flex flex-wrap items-center gap-3 rounded-2xl border border-sky-500/20 bg-card/80 px-4 py-4 sm:px-5" aria-label="Personalizar cor da arte">
      <span className="w-full text-sm font-bold sm:w-auto">Personalizar cor da arte</span>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Cores disponíveis">
        {FOOTBALL_POSTER_PALETTES.map(option=><button
          key={option.id} type="button" title={option.label} aria-label={option.label}
          aria-pressed={accent.toLowerCase()===option.hex.toLowerCase()}
          onClick={()=>chooseColor(option.hex)}
          className={"h-8 w-8 rounded-full border-2 transition-transform hover:scale-110 "+
            (accent.toLowerCase()===option.hex.toLowerCase()?"border-white ring-2 ring-blue-400":"border-white/30")}
          style={{backgroundColor:option.hex}}
        />)}
      </div>
      <label className="flex items-center gap-2 text-xs text-muted-foreground">
        Personalizada
        <input type="color" className="h-8 w-9 cursor-pointer rounded border border-border bg-transparent p-0"
          aria-label="Escolher cor personalizada" value={accent} onChange={event=>chooseColor(event.target.value)}/>
      </label>
      <span className="text-xs text-muted-foreground">A cor também será usada no PNG.</span>
    </div>}
    {games.isPending&&<Card className="p-8 text-center">Consultando eventos de hoje…</Card>}
    {games.isError&&<Card className="p-8 text-center text-destructive" role="alert">
      {games.error instanceof Error?games.error.message:"Não foi possível consultar os jogos de hoje."}
    </Card>}
    {!spotlight&&!footballArena&&!squareArt&&games.isSuccess&&crestsReady&&posterMode==="today"&&groups.length===0&&<Card className="p-8 text-center">
      {onlyWithBroadcast && sourceMatches.length>0
        ?"Não há partidas com canal identificado para este filtro. Desmarque a opção para mostrar todos os confrontos ou toque em Atualizar eventos."
        :"A fonte de jogos não retornou partidas das competições selecionadas para esta data. Toque em Atualizar eventos para consultar novamente."}
    </Card>}
    {games.isSuccess&&posterMode==="finished"&&finishedMatches.length>0&&!selectedFinal&&
      <Card className="p-8 text-center text-muted-foreground">
        Escolha um dos jogos finalizados acima para gerar o novo banner Fim de Jogo.
      </Card>}
    {!spotlight&&games.isSuccess&&groups.length>0&&<div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      {groups.map((group,index)=><Card className="min-w-0 overflow-hidden p-3 sm:p-4"
        key={group.map(m=>m.id).join("|")}>
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
          <strong className="text-base">{squareArt?`${footballArena?arenaLabel:ufc?"Modelo Octógono":"Modelo Arena"} · Arte ${index+1} de ${groups.length}`:posterMode==="finished"?"🏆 Fim de Jogo · Resultado final":todayLayout==="grid"?`Modelo 2 · Grade de Jogos · Arte ${index+1} de ${groups.length}`:`Modelo 1 · Clássico · Arte ${index+1} de ${groups.length}`}</strong>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" disabled={retrying!==null} onClick={()=>exportPoster(index,"download")}>
              <Download size={16} className="mr-2"/>{readyFile(index)?"Baixar PNG":prepareErrors[index]?"Tentar gerar PNG":"Preparando PNG…"}
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={retrying!==null||telegramSending}
              onClick={()=>exportPoster(index,"telegram")}>
              <Send size={16} className="mr-2"/>{telegramSending?"Enviando ao Telegram…":readyFile(index)?"Enviar ao meu Telegram":prepareErrors[index]?"Tentar gerar PNG":"Preparando PNG…"}
            </Button>
          </div>
        </div>
        {prepareErrors[index]&&<p role="alert" className="mb-2 text-sm text-amber-400">
          Não foi possível preparar o PNG: {prepareErrors[index]} Toque em “Tentar gerar PNG”.
        </p>}
        {readyFile(index)&&preparedExports[index]?.previewUrl?
          <img src={preparedExports[index].previewUrl}
            alt={"Prévia exata da Arte "+(index+1)+(footballArena?" — PNG 3240 × 3546":basketball?" — PNG 3240 × 3240":" — PNG 2160 × 2700")}
            data-testid="football-png-preview"
            className="mx-auto block h-auto w-full max-w-[550px] rounded-xl"
            style={{aspectRatio:footballArena?"1080 / 1182":basketball?"1 / 1":"4 / 5",objectFit:"contain"}}/>
          :<div className="mx-auto flex w-full max-w-[550px] items-center justify-center rounded-xl bg-slate-950/80 px-5 text-center text-sm text-slate-300"
              style={{aspectRatio:footballArena?"1080 / 1182":basketball?"1 / 1":"4 / 5"}}>
              {prepareErrors[index]?"Não foi possível preparar a prévia. Verifique o erro acima e tente novamente.":"Gerando a mesma imagem de alta resolução usada no download e no Telegram…"}
            </div>}
      </Card>)}
    </div>}
  </main>;
}
