import {useEffect,useMemo,useRef,useState,useSyncExternalStore} from "react";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {saveGlobalVitrineLogo,refreshGlobalVitrineBrand} from "@/lib/vitrine-global-brand";
import {useServerFn} from "@tanstack/react-start";
import {useRouteContext} from "@tanstack/react-router";
import {toast} from "sonner";
import {Check,CheckCircle2,Clapperboard,Clock3,Download,ImagePlus,Play,RefreshCw,Search,ShieldCheck,Smartphone,Sparkles,Volume2} from "lucide-react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Card} from "@/components/ui/card";
import {listVideoModels} from "@/lib/vitrine-video-models.functions";
import {getCinematicBannerBrand} from "@/lib/vitrine-cinematic.functions";
import {normalizeCinematicLogoPng} from "@/lib/vitrine-cinematic-logo";
import {videoOverlayGeometry,VIDEO_WHATSAPP_MONO,type VideoOverlayBrand} from "@/lib/vitrine-video-template-render";
import {
  getVideoJobSnapshot,subscribeToVideoJob,prepareVideoJobSource,
  startVideoExportInDocument,downloadVideoJob,restoreCompletedVideo,
} from "@/lib/vitrine-video-background-job";
import {formatCinematicWhatsApp} from "@/lib/vitrine-cinematic-canvas";
import type {ResellerVideoQuality} from "@/lib/vitrine-video-quality";

const area="rounded-[24px] border border-white/10 bg-[#0b1729]/95 shadow-[0_18px_45px_-30px_rgba(0,0,0,.9)]";
function loadLogoImage(src:string):Promise<HTMLImageElement>{
  return new Promise((resolve,reject)=>{
    const img=new Image();
    if(!src.startsWith("data:")&&!src.startsWith("blob:"))img.crossOrigin="anonymous";
    img.onload=()=>img.naturalWidth?resolve(img):reject(new Error("Logo sem imagem."));
    img.onerror=()=>reject(new Error("Falha ao carregar a logo da revenda."));
    img.src=src;
  });
}
function filename(title:string){
  return title.normalize("NFD").replace(/[\u0300-\u036f]/g,"")
    .toLowerCase().replace(/[^a-z0-9]+/g,"-").slice(0,40)||"video";
}
export function VideoTemplateLibrary(){
  const {user}=useRouteContext({from:"/_authenticated"});
  const qc=useQueryClient();
  const [savingLogo,setSavingLogo]=useState(false);
  const list=useServerFn(listVideoModels);
  const brandFn=useServerFn(getCinematicBannerBrand);
  const templates=useQuery({
    queryKey:["video-template-catalog"],queryFn:()=>list(),
    staleTime:60_000,refetchOnWindowFocus:true
  });
  const brandQ=useQuery({
    queryKey:["video-template-my-brand",user.id],queryFn:()=>brandFn(),staleTime:0,refetchOnMount:"always",refetchOnWindowFocus:true
  });
  const models=templates.data?.models||[];
  const activeModels=useMemo(()=>models.filter(m=>m.active),[models]);
  const [selectedId,setSelectedId]=useState("");
  const [search,setSearch]=useState("");
  const visibleModels=useMemo(()=>activeModels.filter(item=>
    (item.title+" "+item.description).toLocaleLowerCase("pt-BR").includes(search.trim().toLocaleLowerCase("pt-BR"))
  ),[activeModels,search]);
  const model=useMemo(()=>activeModels.find(m=>m.id===selectedId)||activeModels[0]||null,
    [activeModels,selectedId]);
  // Same fixed proportions as the exported MP4, never responsive to the
  // source's opening animation or to the phone's screen size.
  const overlay=useMemo(()=>videoOverlayGeometry(model?.width||512,model?.height||910),
    [model?.width,model?.height]);
  const overlayStyle=(rect:{x:number;y:number;w:number;h:number})=>({
    left:(rect.x/(model?.width||512)*100)+"%",
    top:(rect.y/(model?.height||910)*100)+"%",
    width:(rect.w/(model?.width||512)*100)+"%",
    height:(rect.h/(model?.height||910)*100)+"%"
  });
  const currentBrand=brandQ.data?.brands?.find(b=>b.owner_id===user.id);
  const [overrideLogo,setOverrideLogo]=useState("");
  const [overrideWhatsapp,setOverrideWhatsapp]=useState("");
  const [logo,setLogo]=useState<HTMLImageElement|null>(null);
  const [logoError,setLogoError]=useState("");
  const [videoError,setVideoError]=useState("");
  const [audio,setAudio]=useState(true);
  const [quality,setQuality]=useState<ResellerVideoQuality>("auto");
  const originalVideo=useRef<HTMLVideoElement>(null);
  const job=useSyncExternalStore(subscribeToVideoJob,getVideoJobSnapshot,getVideoJobSnapshot);
  const working=job.status==="preparing"||job.status==="rendering";
  const progress={percent:job.percent,stage:job.stage};
  const result=job.status==="ready"&&job.ownerId===currentBrand?.owner_id;
  const phone=overrideWhatsapp||currentBrand?.whatsapp||"";
  const logoSrc=overrideLogo||currentBrand?.logo_url||"";
  const effectiveBrand:VideoOverlayBrand|null=logo&&currentBrand?{
    name:currentBrand.name,whatsapp:phone,color:currentBrand.color,logo
  }:null;
  useEffect(()=>{
    setLogo(null);setLogoError("");
    if(!logoSrc)return;
    let active=true;
    loadLogoImage(logoSrc).then(normalizeCinematicLogoPng).then(image=>{
      if(active)setLogo(image);
    }).catch(err=>{
      if(active)setLogoError(err instanceof Error?err.message:"Logo não carregou");
    });
    return()=>{active=false};
  },[logoSrc]);
  // Preload a separate, persistent video element owned by the document (not
  // this React route). This remains alive when navigating elsewhere in the
  // Stream Monitor app and drives the full MP4 export.
  useEffect(()=>{
    if(model?.id&&model?.video_url)prepareVideoJobSource(model.id,model.video_url);
  },[model?.id,model?.video_url]);
  useEffect(()=>{
    if(currentBrand?.owner_id)void restoreCompletedVideo(currentBrand.owner_id).catch(()=>{});
  },[currentBrand?.owner_id]);
  useEffect(()=>{
    setVideoError("");
  },[model?.id,model?.video_url]);
  useEffect(()=>()=>{
    if(overrideLogo.startsWith("blob:"))URL.revokeObjectURL(overrideLogo);
  },[overrideLogo]);
  function download(){
    if(!downloadVideoJob())toast.error("Ainda não há um MP4 pronto para baixar.");
  }
  function generate(){
    if(!model||!effectiveBrand||working||savingLogo)return;
    if(!phone.trim()){toast.error("Cadastre o WhatsApp da revenda.");return;}
    const video=originalVideo.current;
    if(videoError){toast.error(videoError);return;}
    if(!video||video.readyState<1){
      toast.error("Abra o vídeo e aguarde carregar antes de gerar.");return;
    }
    try{
      startVideoExportInDocument({
        ownerId:currentBrand?.owner_id||"",modelId:model.id,url:model.video_url,
        title:model.title,
        filename:"stream-monitor-"+filename(model.title)+".mp4",
        brand:effectiveBrand,audio,quality,
      });
      toast.success("Geração iniciada! Você pode navegar pelo Stream Monitor e acompanhar o progresso.");
    }catch(err){
      toast.error(err instanceof Error?err.message:"Não foi possível iniciar o MP4.");
    }
  }
  return <main className="mx-auto w-full max-w-6xl space-y-5 px-3 pb-14 pt-3 text-white sm:space-y-6 sm:px-6 sm:pt-6">
    <header className="relative isolate overflow-hidden rounded-[26px] border border-blue-400/25 bg-gradient-to-br from-[#102e60] via-[#0b2042] to-[#081425] px-5 py-6 shadow-[0_20px_70px_-32px_rgba(37,99,235,.6)] sm:px-8 sm:py-8">
      <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-28 h-72 w-72 rounded-full bg-blue-400/15 blur-3xl"/>
      <div className="relative z-10">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-300/25 bg-blue-400/15 text-blue-200"><Clapperboard className="h-5 w-5"/></span>
          <span className="text-[11px] font-extrabold uppercase tracking-[.17em] text-blue-200">Stream Monitor <span className="text-blue-300/50">/</span> Vitrine Vídeos</span>
        </div>
        <h1 className="mt-5 max-w-2xl text-[clamp(1.65rem,5vw,2.65rem)] font-black leading-[1.12] tracking-tight">Seu vídeo. <span className="text-[#8dc0ff]">Sua marca.</span></h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300 sm:text-base sm:leading-7">
          Escolha um modelo. A logo e o WhatsApp cadastrados entram automaticamente na prévia e no MP4.
        </p>
        <div className="mt-5 flex flex-wrap gap-2 text-[11px] font-semibold text-blue-100 sm:text-xs">
          <span className="rounded-full border border-blue-300/20 bg-white/[.07] px-3 py-2">01 <span className="ml-1 text-slate-200">Escolher</span></span>
          <span className="rounded-full border border-blue-300/20 bg-white/[.07] px-3 py-2">02 <span className="ml-1 text-slate-200">Visualizar</span></span>
          <span className="rounded-full border border-blue-300/20 bg-white/[.07] px-3 py-2">03 <span className="ml-1 text-slate-200">Personalizar e baixar</span></span>
        </div>
      </div>
    </header>
    {templates.isPending||brandQ.isPending?<Card className="p-7 text-center">
      Carregando vídeos e sua identidade visual...
    </Card>:templates.isError||brandQ.isError?<Card className="p-7 text-center text-red-400">
      Não foi possível abrir a biblioteca. Verifique sua assinatura e a conexão.
      <Button variant="outline" onClick={()=>{void templates.refetch();void brandQ.refetch();}}
        className="mt-4">Tentar novamente</Button>
    </Card>:activeModels.length===0?<div className={area+" p-6"}>
      <p className="text-lg font-bold">Biblioteca de vídeos aguardando modelos</p>
      <p className="mt-2 text-sm text-slate-300">
        O administrador ainda não publicou vídeos MP4 nesta categoria.
      </p>
    </div>:<>
      <section className={area+" p-4 sm:p-6"} aria-label="Biblioteca de modelos">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-black uppercase tracking-[.2em] text-blue-400">Etapa 01 · Biblioteca</p>
            <h2 className="mt-1 text-xl font-extrabold tracking-tight sm:text-2xl">Escolha seu vídeo</h2>
            <p className="mt-1 text-xs text-slate-400">{activeModels.length} {activeModels.length===1?"modelo disponível":"modelos disponíveis"} para personalizar</p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={()=>void templates.refetch()}
            className="h-10 shrink-0 rounded-xl border-white/15 bg-white/5 px-3 text-slate-100 hover:bg-white/10 hover:text-white">
            <RefreshCw className={"mr-2 h-4 w-4 "+(templates.isFetching?"animate-spin":"")}/> Atualizar
          </Button>
        </div>
        {activeModels.length>5&&<div className="relative mt-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/>
          <Input aria-label="Buscar vídeo" value={search} onChange={e=>setSearch(e.target.value)}
            placeholder="Buscar pelo nome do vídeo..." className="h-11 rounded-xl border-white/15 bg-[#060e1c] pl-10 text-white placeholder:text-slate-500"/>
        </div>}
        {activeModels.length>1&&<p className="mt-3 text-[11px] text-slate-400 sm:hidden">Deslize para o lado e escolha o modelo →</p>}
        <div className="mt-3 flex snap-x snap-mandatory gap-2.5 overflow-x-auto pb-2 sm:mt-4 sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0">
          {visibleModels.map(item=>{
            const selected=model?.id===item.id;
            return <button key={item.id} type="button"
              onClick={()=>setSelectedId(item.id)}
              aria-pressed={selected}
              aria-label={"Selecionar vídeo: "+item.title}
              className={"group relative flex min-h-[110px] w-[min(78vw,300px)] shrink-0 snap-start items-start gap-3 overflow-hidden rounded-2xl border p-3.5 text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 sm:w-full "+
                (selected?"border-blue-400/80 bg-gradient-to-br from-blue-500/20 to-[#102446] shadow-[inset_0_0_0_1px_rgba(96,165,250,.2)]":"border-white/10 bg-[#0b1526] hover:border-blue-400/50 hover:bg-[#12223b]")}>
              <span className={"flex h-14 w-12 shrink-0 flex-col items-center justify-center gap-1 rounded-xl border "+(selected?"border-blue-400/35 bg-blue-400/15 text-blue-200":"border-white/10 bg-[#152743] text-slate-300")}>
                <Clapperboard className="h-5 w-5"/>
                <span className="text-[9px] font-bold">{item.width<item.height?"9:16":"MP4"}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block pr-3 text-[13px] font-bold leading-5 text-slate-100 sm:text-sm">{item.title}</span>
                <span className="mt-1 block line-clamp-2 text-[11px] leading-4 text-slate-400">{item.description||"Modelo pronto para sua revenda"}</span>
                <span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-semibold text-blue-200/90">
                  <span className="inline-flex items-center gap-1"><Clock3 className="h-3 w-3"/>{item.duration_seconds}s</span>
                  <span className="text-slate-600">•</span><span>{item.width}×{item.height}</span>
                </span>
              </span>
              <span className={"absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full border "+(selected?"border-blue-400 bg-blue-500 text-white":"border-white/20 text-transparent group-hover:border-blue-300/40")}>
                <Check className="h-3.5 w-3.5"/>
              </span>
              {selected&&<span className="absolute bottom-2.5 right-3 text-[9px] font-bold text-blue-300">Selecionado</span>}
            </button>;
          })}
          {visibleModels.length===0&&<p className="col-span-full rounded-xl border border-white/10 bg-slate-950/40 p-5 text-center text-sm text-slate-400">Nenhum vídeo encontrado. Tente outro nome.</p>}
        </div>
      </section>
      <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
        <section className={area+" p-4 sm:p-6"}>
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-[.2em] text-blue-400">Etapa 02 · Visualização</p>
              <h2 className="mt-1 text-lg font-extrabold sm:text-xl">Prévia do vídeo</h2>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400"/> Prévia ao vivo
            </span>
          </div>
          <p className="mb-4 line-clamp-2 text-sm font-semibold text-slate-200">{model?.title}</p>
          <div className="mx-auto max-w-[370px] overflow-hidden rounded-2xl border border-blue-500/30 bg-black">
            <div className="relative" style={{aspectRatio:(model?.width||512)+" / "+(model?.height||910)}}>
              <video key={(model?.id||"")+":"+(model?.video_url||"")}
                ref={originalVideo} src={model?.video_url}
                controls playsInline preload="auto" crossOrigin="anonymous"
                onLoadedData={()=>setVideoError("")}
                onLoadedMetadata={(event)=>{
                  // iOS Safari may display a black paused video unless its first
                  // frame has been decoded. Seek slightly into the clip.
                  const v=event.currentTarget;
                  if(v.duration>.3&&v.currentTime<.01){
                    try{v.currentTime=.15;}catch{/* browser may disallow preseek */}
                  }
                }}
                onError={()=>setVideoError("Não foi possível carregar este vídeo. Atualize a biblioteca ou tente outra conexão.")}
                className="absolute inset-0 h-full w-full object-contain bg-black"/>
              <div className="pointer-events-none absolute flex items-center justify-center"
                style={overlayStyle(overlay.logo)}>
                {logo&&<img alt="Logo da revenda sem fundo" src={logo.src}
                  className="h-full w-full object-contain drop-shadow-md"/>}
              </div>
              <div className="pointer-events-none absolute flex items-center gap-1.5 overflow-hidden rounded-lg border px-2 shadow-sm"
                style={{...overlayStyle(overlay.whatsapp),
                  backgroundColor:VIDEO_WHATSAPP_MONO.background,
                  borderColor:VIDEO_WHATSAPP_MONO.border}}>
                <span className="flex h-[23px] w-[23px] shrink-0 items-center justify-center rounded-md text-xs"
                  style={{backgroundColor:VIDEO_WHATSAPP_MONO.iconBackground,
                    color:VIDEO_WHATSAPP_MONO.iconText}}>☎</span>
                <div className="min-w-0 leading-tight">
                  <p className="truncate text-[7px] font-bold"
                    style={{color:VIDEO_WHATSAPP_MONO.caption}}>FALE PELO WHATSAPP</p>
                  <p className="truncate text-[12px] font-bold"
                    style={{color:VIDEO_WHATSAPP_MONO.phone}}>{formatCinematicWhatsApp(phone)||phone||"Configure seu telefone"}</p>
                </div>
              </div>
              {videoError&&<div className="absolute inset-x-3 top-1/3 rounded-lg border border-amber-500/60 bg-black/90 p-3 text-center text-xs text-amber-200">
                {videoError}
                <Button type="button" size="sm" variant="outline" className="mt-2 w-full"
                  onClick={()=>void templates.refetch()}>Atualizar link do vídeo</Button>
              </div>}
            </div>
          </div>
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-blue-400/15 bg-blue-400/[.06] p-3 text-[11px] leading-5 text-slate-300">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-300"/>
            A prévia mostra sua marca. Logo e WhatsApp acompanham o vídeo no MP4 final.
          </div>
          {!logo&&!logoError&&<p className="mt-2 text-xs text-amber-300">
            Não encontrei uma logo da revenda nesta conta. Cadastre nas configurações
            ou envie um PNG abaixo para que apareça na prévia e no MP4.
          </p>}
        </section>
        <section className={area+" p-4 sm:p-6"}>
          <div className="mb-5 flex items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-black uppercase tracking-[.2em] text-blue-400">Etapa 03 · Personalização</p>
              <h2 className="mt-1 text-lg font-extrabold sm:text-xl">Sua marca no vídeo</h2>
            </div>
            <span className="rounded-full border border-blue-400/25 bg-blue-400/10 p-2 text-blue-300"><Sparkles className="h-5 w-5"/></span>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#07101f] p-3.5">
            <div className="flex items-center gap-3">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-blue-400/15 bg-blue-400/10">
                {logo?<img src={logo.src} alt="Sua logo" className="h-full w-full object-contain p-1.5"/>:<ImagePlus className="h-6 w-6 text-blue-300"/>}
              </span>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Sua identidade visual</p>
                <p className="mt-1 truncate text-sm font-bold">{currentBrand?.name||"Minha revenda"}</p>
                <p className={"mt-1 text-[11px] "+(logo?"text-emerald-300":"text-amber-300")}>{logo?"Logo pronta para o vídeo":"Adicione sua logo para continuar"}</p>
              </div>
            </div>
          </div>
          <div className="mt-4 space-y-4"><p className="text-xs text-emerald-300">Identidade automática · {formatCinematicWhatsApp(phone)||"WhatsApp não cadastrado"}</p>
            <details className="space-y-3 rounded-xl border border-white/10 p-3"><summary className="cursor-pointer text-xs font-semibold text-slate-200">Personalizar identidade (opcional)</summary>
            <label className="block text-xs font-semibold text-slate-200">
              WhatsApp de contato
              <div className="relative mt-2">
                <Smartphone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-blue-300"/>
                <Input inputMode="tel" value={phone} onChange={e=>setOverrideWhatsapp(e.target.value)}
                  className="h-11 rounded-xl border-white/15 bg-[#07101f] pl-10 text-sm text-white" placeholder="(85) 99854-5009"/>
              </div>
            </label>
            <label className="block text-xs font-semibold text-slate-200">
              Trocar logo padrão (todas as vitrines)
              <Input disabled={savingLogo||working} type="file" accept="image/png,image/webp,image/jpeg"
                className="mt-2 h-auto min-h-11 rounded-xl border border-dashed border-blue-400/35 bg-blue-400/[.06] p-2 text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-500/20 file:px-3 file:py-2 file:font-semibold file:text-blue-200"
                onChange={async e=>{
                  const f=e.target.files?.[0];if(!f||savingLogo)return;
                  setSavingLogo(true);
                  try{const url=await saveGlobalVitrineLogo(f,user.id);qc.setQueryData<typeof brandQ.data>(["video-template-my-brand",user.id],old=>old?{...old,brands:old.brands.map(b=>b.owner_id===user.id?{...b,logo_url:url}:b) as typeof old.brands}:old);setOverrideLogo("");refreshGlobalVitrineBrand(qc);toast.success("Logo padrão salva para todas as vitrines.");}
                  catch(error){toast.error(error instanceof Error?error.message:"Falha ao salvar logo.");}
                  finally{setSavingLogo(false);}
                }}/>
              <span className="mt-1 block text-[11px] font-normal text-slate-500">PNG transparente recomendado · até 3 MB · salva na conta</span>
            </label>
            </details>
            {logoError&&<p role="alert" className="text-xs text-amber-300">{logoError}</p>}
            <label className="flex min-h-11 items-center gap-3 rounded-xl border border-white/10 bg-[#07101f] px-3 py-2 text-xs font-semibold text-slate-200">
              <input type="checkbox" checked={audio} onChange={e=>setAudio(e.target.checked)}
                className="h-4 w-4 accent-blue-500"/>
              <Volume2 className="h-4 w-4 shrink-0 text-blue-300"/>
              Manter a narração e o áudio original
            </label>
            <label className="block text-xs font-semibold text-slate-200">
              Qualidade da exportação
              <select value={quality} disabled={working}
                onChange={e=>setQuality(e.target.value as ResellerVideoQuality)}
                className="mt-2 min-h-11 w-full rounded-xl border border-white/15 bg-[#07101f] px-3 py-2 text-xs text-white sm:text-sm">
                <option value="auto">Automática · recomendada</option>
                <option value="compatible">Compatível · celulares antigos (480p / 24 fps)</option>
                <option value="high">Alta definição · até 1080p / 30 fps</option>
              </select>
              <span className="mt-1.5 block text-[11px] font-normal leading-5 text-slate-500">
                Automática adapta a resolução ao aparelho. Sua logo, contato e áudio permanecem no MP4.
              </span>
            </label>
          </div>
          <Button className="mt-5 min-h-12 w-full rounded-xl bg-blue-500 px-3 text-sm font-bold text-white shadow-lg shadow-blue-900/30 hover:bg-blue-400" disabled={working||!logo||!model||!phone.trim()}
            onClick={()=>void generate()}>
            {working?<RefreshCw className="mr-2 h-4 w-4 animate-spin"/>:<Play className="mr-2 h-4 w-4"/>}
            {working?"Gerando seu MP4...":"Gerar meu vídeo personalizado"}
          </Button>
          {working&&<p className="mt-2 text-xs text-blue-300">
            A geração agora funciona fora desta tela e continua durante a navegação.
            O progresso fica disponível no rodapé do Stream Monitor.
          </p>}
          {working&&<div className="mt-3">
            <div className="h-2 overflow-hidden rounded-full bg-slate-800">
              <div className="h-full bg-blue-500 transition-all" style={{width:progress.percent+"%"}}/>
            </div>
            <p className="mt-2 text-xs text-slate-300">{progress.percent}% · {progress.stage}</p>
          </div>}
          {result&&<div className="mt-4 rounded-xl border border-green-500/30 bg-green-950/30 p-3">
            <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-green-300">
              <CheckCircle2 className="h-4 w-4"/> MP4 personalizado pronto
            </p>
            <Button className="w-full" onClick={download}>
              <Download className="mr-2 h-4 w-4"/> Baixar MP4 personalizado
            </Button>
            <p className="mt-2 text-xs text-slate-400">
              Pronto para compartilhar nos seus canais. O arquivo contém o vídeo, sua logo e WhatsApp.
            </p>
          </div>}
        </section>
      </div>
    </>}
    <div className="flex items-start gap-2 rounded-2xl border border-white/10 bg-[#091322] p-3.5 text-xs leading-5 text-slate-400 sm:px-5">
      <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-blue-300"/>
      <p><strong className="text-slate-200">Dica para iPhone:</strong> você pode navegar pelas páginas do Stream Monitor enquanto o MP4 é gerado. Mantenha o Safari aberto, pois o iOS pode suspender a gravação ao fechar o aplicativo.</p>
    </div>
  </main>;
}
