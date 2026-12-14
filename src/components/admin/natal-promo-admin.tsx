import {paintWeeklyOverlay} from "@/lib/weekly-promo-overlay";
import {useEffect,useRef,useState} from "react";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {getNatalDefaultVideo,saveNatalDefaultVideo,listVideoModels} from "@/lib/vitrine-video-models.functions";
import {uploadAdminVideoTemplate,validateVideoTemplateFile} from "@/lib/vitrine-video-template-upload";
import {useRouteContext} from "@tanstack/react-router";
import {useServerFn} from "@tanstack/react-start";
import {getCinematicBannerBrand} from "@/lib/vitrine-cinematic.functions";
import {normalizeCinematicLogoPng} from "@/lib/vitrine-cinematic-logo";
import {Button} from "@/components/ui/button";
import {Card} from "@/components/ui/card";
import {Input} from "@/components/ui/input";
import {paintNatalOverlay,formatNatalWhatsApp,type NatalMovie,type NatalBrand} from "@/lib/natal-promo-overlay";

type Result={tmdb_id:number;media_type:string;title:string;overview:string;poster_path:string|null;release_date?:string|null};
type PromoFeed="movie_recent"|"movie_popular"|"trending"|"tv_popular";
const promoFeeds:readonly {id:PromoFeed;label:string;seriesOnly?:boolean}[]=[
 {id:"trending",label:"Em alta"},
 {id:"movie_recent",label:"Filmes recentes"},
 {id:"movie_popular",label:"Filmes populares"},
 {id:"tv_popular",label:"Séries populares",seriesOnly:true},
];
function usablePromoTitle(x:Result,weekly:boolean){
 return !!x&&(x.media_type==="movie"||weekly&&x.media_type==="tv")&&Number.isInteger(x.tmdb_id)&&typeof x.title==="string"&&!!x.title.trim()&&typeof x.poster_path==="string"&&/^\/[\w.-]+$/.test(x.poster_path);
}
async function fetchPromoFeed(feed:PromoFeed,signal:AbortSignal):Promise<Result[]>{
 const r=await fetch("/api/public/tmdb/catalog?kind=feed&feed="+feed+"&page=1",{signal});
 const j=await r.json();
 if(!r.ok||!j.ok||!Array.isArray(j.data))throw Error("Sugestões indisponíveis.");
 return j.data;
}
function imageFrom(url:string,cors=false):Promise<HTMLImageElement>{
 return new Promise((resolve,reject)=>{const img=new Image();if(cors)img.crossOrigin="anonymous";const timer=setTimeout(()=>reject(Error("Não foi possível carregar a imagem.")),15000);img.onload=()=>{clearTimeout(timer);resolve(img);};img.onerror=()=>{clearTimeout(timer);reject(Error("Imagem indisponível. Escolha uma capa JPG ou PNG manualmente."));};img.src=url;});
}
async function fileImage(file:File){if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>10*1024*1024)throw Error("Use JPG, PNG ou WebP até 10 MB.");const url=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(Error("Não foi possível ler a imagem."));reader.readAsDataURL(file);});return imageFrom(url);}
function MoviePicker({index,movie,onChange,disabled,weekly=false}:{index:number;movie:NatalMovie|null;onChange:(movie:NatalMovie|null)=>void;disabled:boolean;weekly?:boolean}){
 const [query,setQuery]=useState("");const [rows,setRows]=useState<Result[]>([]);const [busy,setBusy]=useState(false);const [error,setError]=useState("");
 const [title,setTitle]=useState("");const [overview,setOverview]=useState("");const [poster,setPoster]=useState<HTMLImageElement|null>(null);
 const [feed,setFeed]=useState<PromoFeed>(weekly?"trending":"movie_popular");
 const [searched,setSearched]=useState(false),[expanded,setExpanded]=useState(true),[limit,setLimit]=useState(6);
 const suggestions=useQuery({queryKey:["promo-tmdb-feed",feed],queryFn:({signal})=>fetchPromoFeed(feed,signal),enabled:expanded&&!searched,staleTime:15*60*1000,retry:1,refetchOnWindowFocus:false});
 const available=(suggestions.data??[]).filter(x=>usablePromoTitle(x,weekly));
 const visible=(searched?rows:available).slice(0,limit);
 function selectFeed(next:PromoFeed){setFeed(next);setSearched(false);setExpanded(true);setLimit(6);setError("");}
 async function search(){if(query.trim().length<2)return;setBusy(true);setError("");setRows([]);setSearched(true);setExpanded(true);setLimit(12);try{
  const r=await fetch("/api/public/tmdb/catalog?kind=search&query="+encodeURIComponent(query.trim()),{signal:AbortSignal.timeout(15000)});
  const j=await r.json();if(!r.ok||!j.ok||!Array.isArray(j.data))throw Error("Busca de filmes indisponível. Você pode preencher manualmente.");
  setRows(j.data.filter((x:Result)=>usablePromoTitle(x,weekly)).slice(0,20));
 }catch(e){setError(e instanceof Error?e.message:"Busca indisponível");}finally{setBusy(false);}}
 async function pick(x:Result){setBusy(true);setError("");try{
  if(!x.poster_path||!/^\/[\w.-]+$/.test(x.poster_path))throw Error("Capa indisponível");
  const img=await imageFrom("https://image.tmdb.org/t/p/w500"+x.poster_path,true);
  const name=x.title.slice(0,90),desc=(typeof x.overview==="string"?x.overview:"").slice(0,240);
  setTitle(name);setOverview(desc);setPoster(img);onChange({title:name,overview:desc,poster:img});setExpanded(false);
 }catch(e){setError(e instanceof Error?e.message:"Capa indisponível");}finally{setBusy(false);}}
 function update(name:string,desc:string,img:HTMLImageElement|null){setTitle(name);setOverview(desc);setPoster(img);onChange(name.trim()&&img?{title:name.trim(),overview:desc,poster:img}:null);}
 return <Card className="space-y-3 p-4"><h3 className="font-bold">{weekly?"Destaque":"Filme"} {index}</h3>
 <div className="flex gap-2"><Input value={query} maxLength={80} disabled={disabled||busy} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();if(!busy&&!disabled)void search();}}} placeholder={weekly?"Buscar filme ou série":"Buscar filme pelo nome"}/><Button type="button" variant="outline" disabled={disabled||busy||query.trim().length<2} onClick={()=>void search()}>{busy?"Buscando…":"Buscar"}</Button></div>
 <div className="space-y-3 rounded-xl border border-border/70 bg-background/30 p-3">
 <div className="flex flex-wrap items-center justify-between gap-2"><div><h4 className="text-sm font-bold">Escolha rápida</h4><p className="text-xs text-muted-foreground">Toque em uma capa para preencher os dados automaticamente.</p></div>{poster&&<Button type="button" variant="outline" size="sm" disabled={busy||disabled} onClick={()=>{setExpanded(v=>!v);setSearched(false);setLimit(6);}}>{expanded?"Ocultar opções":"Trocar título"}</Button>}</div>
 {expanded&&<>
 <div className="flex flex-wrap gap-1.5">{promoFeeds.filter(x=>weekly||!x.seriesOnly).map(x=><Button key={x.id} type="button" size="sm" variant={!searched&&feed===x.id?"default":"outline"} disabled={busy||disabled} onClick={()=>selectFeed(x.id)}>{x.label}</Button>)}</div>
 {searched&&<div className="flex items-center justify-between text-xs"><span>Resultados da busca</span><Button type="button" size="sm" variant="ghost" disabled={busy||disabled} onClick={()=>selectFeed(feed)}>Voltar às sugestões</Button></div>}
 {!searched&&suggestions.isPending?<p role="status" className="py-3 text-xs text-muted-foreground">Carregando sugestões…</p>:!searched&&suggestions.isError?<div role="alert" className="text-xs text-muted-foreground">Não foi possível carregar as sugestões. <Button type="button" variant="outline" size="sm" onClick={()=>void suggestions.refetch()} disabled={busy||disabled}>Tentar novamente</Button></div>:visible.length===0?<p className="py-2 text-xs text-muted-foreground">{busy?"Carregando…":"Nenhum título encontrado. Escolha outra categoria ou pesquise pelo nome."}</p>:<div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{visible.map(x=><button type="button" key={x.media_type+":"+x.tmdb_id} disabled={disabled||busy} title={x.title} className="group min-w-0 overflow-hidden rounded-lg border bg-card text-left transition-colors hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60" onClick={()=>void pick(x)}><img loading="lazy" decoding="async" alt="" width={185} height={278} className="aspect-[2/3] w-full bg-muted object-cover" src={"https://image.tmdb.org/t/p/w185"+x.poster_path}/><div className="space-y-1 p-2"><span className="line-clamp-2 min-h-8 text-xs font-semibold">{x.title}</span><span className="block text-[10px] text-muted-foreground">{x.media_type==="tv"?"Série":"Filme"}{x.release_date?" · "+x.release_date.slice(0,4):""}</span></div></button>)}</div>}
 {(searched?rows:available).length>limit&&<Button type="button" className="w-full" size="sm" variant="outline" disabled={busy||disabled} onClick={()=>setLimit(v=>v+6)}>Ver mais opções</Button>}
 </>}
 </div>
 {poster&&<img src={poster.src} alt="Capa selecionada" className="mx-auto aspect-[180/285] h-36 rounded object-cover"/>}
 <label className="block text-sm">Nome do filme<Input value={title} maxLength={90} disabled={disabled||busy} onChange={e=>update(e.target.value,overview,poster)}/></label>
 <label className="block text-sm">Descrição curta<textarea className="mt-1 w-full rounded-md border bg-background p-2 text-sm" rows={3} maxLength={240} disabled={disabled||busy} value={overview} onChange={e=>update(title,e.target.value,poster)}/></label>
 <label className="block text-xs">Capa manual (opcional)<Input type="file" accept="image/png,image/jpeg,image/webp" disabled={disabled||busy} onChange={async e=>{const f=e.target.files?.[0];if(!f)return;setBusy(true);setError("");try{update(title,overview,await fileImage(f));}catch(err){setError(String(err));}finally{setBusy(false);}}}/></label>
 {movie&&<p className="text-xs text-emerald-500">Filme selecionado</p>}{error&&<p role="alert" className="text-xs text-red-500">{error}</p>}
 </Card>;
}
export function NatalPromoAdmin(){
 const [model,setModel]=useState<"natal"|"weekly">("natal");
 return <section className="space-y-4"><h2 className="text-2xl font-black">Gerador de promoções</h2><div className="grid gap-3 sm:grid-cols-2"><Button variant={model==="natal"?"default":"outline"} onClick={()=>setModel("natal")}>Promoção de Natal · 2 filmes</Button><Button variant={model==="weekly"?"default":"outline"} onClick={()=>setModel("weekly")}>Destaques da Semana · 3 filmes ou séries</Button></div><PromoEditor key={model} model={model} manageTemplates/></section>;
}
export function PromoEditor({model,manageTemplates=false}:{model:"natal"|"weekly";manageTemplates?:boolean}){
 const weekly=model==="weekly";
 const duration=weekly?32:28; // integer metadata in the existing storage schema
 const expectedDuration=weekly?31.6:28;
 const durationLabel=weekly?"31,6":"28";
 const {user}=useRouteContext({from:"/_authenticated"});
 const brandFn=useServerFn(getCinematicBannerBrand);
 const brandQ=useQuery({queryKey:["video-template-my-brand",user.id],queryFn:()=>brandFn(),staleTime:0,refetchOnMount:"always",refetchOnWindowFocus:true});
 const ownBrand=brandQ.data?.brands?.find(b=>b.owner_id===user.id);
 const registeredLogo=ownBrand?.logo_url?.trim()||"";
 const logoSrc=/^\/?favicon\.ico$/i.test(registeredLogo)?"":registeredLogo;
 const [logoRetry,setLogoRetry]=useState(0);
 const defaultKey=user.id+"|"+logoSrc+"|"+logoRetry;
 const [defaultLogo,setDefaultLogo]=useState<{key:string;image:HTMLImageElement}|null>(null);
 const [defaultError,setDefaultError]=useState("");
 const [override,setOverride]=useState<{owner:string;image:HTMLImageElement}|null>(null);
 const [logoBusy,setLogoBusy]=useState(false);
 const manual=override?.owner===user.id?override.image:null;
 const logo=manual||(defaultLogo?.key===defaultKey?defaultLogo.image:null);
 const qc=useQueryClient();
 const getDefault=useServerFn(getNatalDefaultVideo),saveDefault=useServerFn(saveNatalDefaultVideo),listModels=useServerFn(listVideoModels);
 const defaultVideoKey=["promo-default-video",user.id,model] as const;
 const savedVideo=useQuery({queryKey:defaultVideoKey,queryFn:()=>getDefault({data:{model}}),staleTime:0,refetchOnWindowFocus:false,retry:false});
 const canManage=manageTemplates&&savedVideo.data?.is_admin===true;
 const [showLibrary,setShowLibrary]=useState(false),[libraryId,setLibraryId]=useState("");
 const library=useQuery({queryKey:["natal-private-library",user.id],queryFn:()=>listModels(),enabled:canManage&&showLibrary,retry:false});
 const candidates=(library.data?.models||[]).filter(m=>m.duration_seconds===duration&&m.width>=256&&Math.abs(m.width/m.height-512/910)<.025);
 const [file,setFile]=useState<File|null>(null),[src,setSrc]=useState("");
 const [savingVideo,setSavingVideo]=useState(false),[videoProgress,setVideoProgress]=useState(0),[videoMessage,setVideoMessage]=useState("");
 const savedModel=savedVideo.data?.model;
 const [loadedModelId,setLoadedModelId]=useState("");
 const [videoRetry,setVideoRetry]=useState(0);
 const [loadingVideo,setLoadingVideo]=useState(false),[videoLoadError,setVideoLoadError]=useState("");
 useEffect(()=>{
  if(!savedModel||loadedModelId===savedModel.id)return;
  const ac=new AbortController();setLoadingVideo(true);setVideoLoadError("");setFile(null);setReady(false);setOutput("");
  fetch(savedModel.video_url,{signal:ac.signal}).then(async r=>{
   if(!r.ok)throw Error("Não foi possível baixar o modelo padrão.");
   const blob=await r.blob();
   if(blob.size!==savedModel.size_bytes)throw Error("O vídeo armazenado está incompleto.");
   if(!ac.signal.aborted){setFile(new File([blob],model+"-padrao.mp4",{type:"video/mp4"}));setLoadedModelId(savedModel.id);setLoadingVideo(false);}
  }).catch(e=>{if(!ac.signal.aborted)setVideoLoadError(e instanceof Error?e.message:"Falha ao carregar o vídeo.");}).finally(()=>{if(!ac.signal.aborted)setLoadingVideo(false);});
  return()=>ac.abort();
 },[savedModel?.id,savedModel?.video_url,loadedModelId,videoRetry]);
 async function inspectNatalFile(f:File){
  validateVideoTemplateFile(f);
  const url=URL.createObjectURL(f),v=document.createElement("video");v.preload="metadata";
  try{return await new Promise<{seconds:32|28;width:number;height:number}>((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error("Não foi possível ler o vídeo.")),12000);
   v.onloadedmetadata=()=>{clearTimeout(timer);if(!Number.isFinite(v.duration)||Math.abs(v.duration-expectedDuration)>=.6||v.videoWidth<256||Math.abs(v.videoWidth/v.videoHeight-512/910)>=.025){reject(Error("Use o vídeo vertical correspondente ao modelo selecionado."));return;}resolve({seconds:duration,width:v.videoWidth,height:v.videoHeight});};
   v.onerror=()=>{clearTimeout(timer);reject(Error("MP4 inválido."));};v.src=url;
  });}finally{v.removeAttribute("src");v.load();URL.revokeObjectURL(url);}
 }
 async function registerDefault(f?:File){
  if(!canManage||savingVideo||busy||loadingVideo||(!f&&!libraryId))return;
  setSavingVideo(true);setVideoProgress(0);setVideoMessage("");setError("");
  try{
   let result;
   if(f){const info=await inspectNatalFile(f);const path=await uploadAdminVideoTemplate(f,setVideoProgress);result=await saveDefault({data:{kind:"upload",model,path,...info,bytes:f.size}});}
   else result=await saveDefault({data:{kind:"library",model,id:libraryId}});
   if(f){setFile(f);setLoadedModelId(result.model.id);}
   qc.setQueryData(defaultVideoKey,result);setShowLibrary(false);setLibraryId("");setOutput("");setVideoMessage("Vídeo padrão salvo. Não será necessário enviá-lo novamente.");
  }catch(e){setError(e instanceof Error?e.message:"Não foi possível salvar o vídeo padrão.");}finally{setSavingVideo(false);}
 }
 useEffect(()=>{
  let active=true;setDefaultLogo(null);setDefaultError("");
  if(logoSrc)imageFrom(logoSrc,!/^(data:|blob:)/i.test(logoSrc)).then(normalizeCinematicLogoPng).then(image=>{if(active)setDefaultLogo({key:defaultKey,image});}).catch(e=>{if(active)setDefaultError(e instanceof Error?e.message:"Não foi possível carregar a logo padrão.");});
  return()=>{active=false;};
 },[logoSrc,defaultKey]);
 const [price,setPrice]=useState(""),[phone,setPhone]=useState(""),[movies,setMovies]=useState<[NatalMovie|null,NatalMovie|null,NatalMovie|null]>([null,null,null]);
 const phoneTouched=useRef(false);
 useEffect(()=>{if(!phoneTouched.current&&ownBrand?.whatsapp)setPhone(formatNatalWhatsApp(ownBrand.whatsapp)||ownBrand.whatsapp);},[ownBrand?.whatsapp]);
 const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[progress,setProgress]=useState(0),[stage,setStage]=useState(""),[error,setError]=useState(""),[output,setOutput]=useState("");
 const video=useRef<HTMLVideoElement>(null),canvas=useRef<HTMLCanvasElement>(null),abort=useRef<AbortController|null>(null);
 const digits=price.replace(/\D/g,"").slice(0,8);
 const formatted=digits?Number(digits)/100:0;
 const priceLabel=digits?formatted.toLocaleString("pt-BR",{style:"currency",currency:"BRL"}):"";
 const formattedPhone=formatNatalWhatsApp(phone);
 const brand:NatalBrand={logo,price:priceLabel,whatsapp:formattedPhone,movies:[movies[0],movies[1]]};
 const paint=(ctx:CanvasRenderingContext2D,w:number,h:number,time:number)=>weekly?paintWeeklyOverlay(ctx,w,h,time,{logo,whatsapp:formattedPhone,movies}):paintNatalOverlay(ctx,w,h,time,brand);
 useEffect(()=>{setReady(false);if(!file){setSrc("");return;}const url=URL.createObjectURL(file);setSrc(url);return()=>URL.revokeObjectURL(url);},[file]);
 useEffect(()=>()=>{if(output)URL.revokeObjectURL(output);},[output]);
 useEffect(()=>()=>abort.current?.abort(),[]);
 function draw(){const v=video.current,c=canvas.current;if(!v||!c)return;const ctx=c.getContext("2d");if(!ctx)return;ctx.clearRect(0,0,c.width,c.height);paint(ctx,c.width,c.height,v.currentTime);}
 useEffect(()=>{draw();},[logo,price,phone,movies,ready]);
 useEffect(()=>{setOutput("");},[logo,price,phone,movies]);
 async function generate(){const source=video.current;if(!source||!ready||busy||savingVideo||loadingVideo||loadedModelId!==savedModel?.id||logoBusy||!logo||(!weekly&&formatted<=0)||!formattedPhone)return;
  if(movies.slice(0,weekly?3:2).some(m=>!m||!m.overview.trim())){setError("Escolha todos os destaques com capa, nome e descrição.");return;}
  const controller=new AbortController();abort.current=controller;setBusy(true);setError("");setOutput("");setProgress(0);
  try{const {renderResellerVideoMp4}=await import("@/lib/vitrine-video-template-render");
   const blob=await renderResellerVideoMp4({source,brand:{name:"Natal",whatsapp:formattedPhone,color:"#a91f18",logo},audio:true,quality:"auto",signal:controller.signal,progress:p=>{setProgress(p.percent);setStage(p.stage);},customOverlay:paint});
   if(!controller.signal.aborted)setOutput(URL.createObjectURL(blob));
  }catch(e){setError(e instanceof Error?e.message:"Falha na geração do MP4.");}finally{abort.current=null;setBusy(false);}
 }
 return <section className="space-y-5"><header className="rounded-2xl border border-amber-400/35 bg-gradient-to-br from-red-950 via-red-900 to-slate-950 p-5 text-white"><p className="text-xs font-bold uppercase tracking-wider text-amber-300">{manageTemplates?"Admin · Modelos de promoções":"Stream Monitor · Gerador de promoções"}</p><h2 className="mt-2 text-2xl font-black">{weekly?"Destaques da Semana":"Promoção de Natal"}</h2><p className="mt-2 text-sm text-slate-200">{weekly?"Escolha três destaques, personalize a logo e o WhatsApp.":"Personalize o preço, a logo, o WhatsApp e dois filmes."} Personalize e baixe seu vídeo em MP4.</p></header>
 <Card className="space-y-4 p-4"><h3 className="font-bold">{weekly?"Modelo semanal · três destaques":"Modelo Natal · dois filmes"}</h3>
 <div className="space-y-3 rounded-xl border p-4">
 <h4 className="font-semibold">Vídeo padrão · {weekly?"Destaques da Semana":"Natal"}</h4>
 <p className="text-sm text-muted-foreground">{savedVideo.isPending?"Consultando modelo…":loadingVideo?"Carregando o vídeo cadastrado…":savedModel?"Modelo salvo no armazenamento. Será carregado automaticamente sempre que abrir o gerador.":canManage?"Cadastre o último vídeo apenas uma vez. Ele ficará salvo para todas as próximas gerações.":"Este modelo ainda não foi cadastrado pela administração."}</p>
 {savedModel&&<p className="text-xs text-emerald-500">Modelo cadastrado · {(savedModel.size_bytes/1048576).toFixed(1)} MB · {durationLabel} segundos</p>}
 {(savedVideo.isError||videoLoadError)&&<div role="alert" className="text-xs text-amber-400">{videoLoadError||"Não foi possível consultar o modelo."} <Button size="sm" variant="outline" disabled={busy||savingVideo||loadingVideo} onClick={()=>{setLoadedModelId("");setVideoRetry(v=>v+1);void savedVideo.refetch();}}>Tentar novamente</Button></div>}
 {canManage&&<><label className="block text-sm">{savedModel?"Substituir vídeo padrão":"Cadastrar vídeo padrão MP4"}<Input type="file" accept="video/mp4,.mp4" disabled={busy||savingVideo||loadingVideo||savedVideo.isPending} onChange={e=>{const f=e.target.files?.[0];e.currentTarget.value="";if(f)void registerDefault(f);}}/></label>
 <Button variant="outline" size="sm" disabled={busy||savingVideo||loadingVideo} onClick={()=>setShowLibrary(v=>!v)}>{showLibrary?"Fechar biblioteca":"Usar vídeo já cadastrado na biblioteca"}</Button>
 {showLibrary&&<div className="space-y-2">{library.isPending?<p className="text-xs">Consultando vídeos...</p>:library.isError?<p className="text-xs text-red-500">Biblioteca indisponível.</p>:<><select className="w-full rounded-lg border bg-background p-2 text-sm" value={libraryId} disabled={savingVideo} onChange={e=>setLibraryId(e.target.value)}><option value="">Selecione o vídeo original deste modelo</option>{candidates.map(m=><option key={m.id} value={m.id}>{m.title} · {(m.size_bytes/1048576).toFixed(1)} MB</option>)}</select>{libraryId&&<video controls playsInline preload="metadata" className="mx-auto max-h-48 rounded-lg" src={candidates.find(m=>m.id===libraryId)?.video_url}/>}<Button disabled={!libraryId||savingVideo||busy} onClick={()=>void registerDefault()}>Salvar como padrão</Button></>}</div>}
 {savingVideo&&<div role="status"><progress value={videoProgress} max={1} className="w-full"/><p className="text-xs">Salvando modelo… {Math.round(videoProgress*100)}%</p></div>}
 {videoMessage&&<p className="text-xs text-emerald-500" role="status">{videoMessage}</p>}
 <p className="text-xs text-muted-foreground">Use somente {weekly?"StreamMonitor_Destaques_com_Sinopse_MODELO.mp4":"StreamMonitor_Promo_Natal_LIMPO(1).mp4"}, vertical de {durationLabel} segundos. Somente o administrador pode substituir o modelo.</p></>}
 </div>
 <div className="grid gap-3 sm:grid-cols-2">{!weekly&&<label className="text-sm">Preço mensal<Input inputMode="numeric" value={priceLabel} disabled={busy} placeholder="R$ 0,00" onChange={e=>setPrice(e.target.value.replace(/\D/g,"").slice(0,8))}/></label>}<label className="text-sm">WhatsApp<Input value={phone} inputMode="tel" maxLength={22} disabled={busy} placeholder="(85) 99999-9999" onChange={e=>{phoneTouched.current=true;setPhone(e.target.value);}} onBlur={()=>{if(formattedPhone)setPhone(formattedPhone);}}/>{phone&&!formattedPhone?<span className="mt-1 block text-xs text-red-500">Informe DDD e 8 ou 9 dígitos, com +55 opcional. Confira se não há dígitos extras.</span>:formattedPhone?<span className="mt-1 block text-xs text-emerald-500">No vídeo: {formattedPhone}</span>:null}</label></div>
 <div className="space-y-3 rounded-xl border p-4">
 <h4 className="font-semibold">Logo padrão da revenda</h4>
 <p className="text-xs text-muted-foreground">Usamos automaticamente a mesma logo cadastrada nas outras vitrines. Ela aparece no espaço central do encerramento, abaixo do título e acima do WhatsApp.</p>
 <div className="flex items-center gap-3"><div className="flex h-20 w-32 shrink-0 items-center justify-center rounded-lg bg-white p-2">{logo?<img src={logo.src} alt="Logo que será usada no vídeo" className="h-full w-full object-contain"/>:<span className="text-center text-xs text-slate-500">Sem logo</span>}</div><div className="min-w-0"><p className="break-words text-sm font-semibold">{ownBrand?.name||"Minha revenda"}</p><p className="text-xs text-muted-foreground">{manual?"Logo manual deste vídeo":logo?"Logo padrão carregada automaticamente":brandQ.isPending||logoSrc&&!defaultError?"Carregando logo padrão…":"Cadastre sua logo nas configurações das vitrines ou envie uma imagem."}</p></div></div>
 {!manual&&(brandQ.isError||defaultError)&&<div className="text-xs text-amber-400" role="alert">{defaultError||"Não foi possível consultar a logo padrão."} <Button size="sm" variant="outline" disabled={busy||logoBusy} onClick={()=>{setLogoRetry(v=>v+1);void brandQ.refetch();}}>Consultar novamente</Button></div>}
 <label className="block text-sm">Trocar logo apenas neste vídeo (opcional)<Input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy||logoBusy} onChange={async e=>{const f=e.target.files?.[0];e.currentTarget.value="";if(!f)return;setLogoBusy(true);setError("");try{const image=await normalizeCinematicLogoPng(await fileImage(f));setOverride({owner:user.id,image});}catch(err){setError(err instanceof Error?err.message:"Não foi possível preparar a logo.");}finally{setLogoBusy(false);}}}/></label>
 {manual&&<Button variant="outline" size="sm" disabled={busy||logoBusy} onClick={()=>setOverride(null)}>Voltar à logo padrão</Button>}
 <p className="text-xs text-muted-foreground">A troca manual não altera a logo salva no cadastro da revenda.</p>
 </div></Card>
 <div className={weekly?"grid gap-3 md:grid-cols-2 xl:grid-cols-3":"grid gap-3 md:grid-cols-2"}>{(weekly?[0,1,2] as const:[0,1] as const).map(i=><MoviePicker key={i} weekly={weekly} index={i+1} movie={movies[i]} disabled={busy} onChange={m=>setMovies(prev=>{const next:[NatalMovie|null,NatalMovie|null,NatalMovie|null]=[...prev];next[i]=m;return next;})}/>)}</div>
 <Card className="space-y-3 p-4"><h3 className="font-bold">Prévia e exportação</h3>
 {src?<><div className="relative mx-auto aspect-[512/910] w-full max-w-[320px] overflow-hidden rounded-xl bg-black"><video ref={video} src={src} playsInline preload="auto" className="absolute inset-0 h-full w-full object-contain" onLoadedData={e=>{const v=e.currentTarget;const ok=Number.isFinite(v.duration)&&Math.abs(v.duration-expectedDuration)<.6&&v.videoWidth>=256&&v.videoHeight>v.videoWidth&&Math.abs(v.videoWidth/v.videoHeight-512/910)<.025;setReady(ok);setError(ok?"":"O vídeo precisa ser vertical e ter a duração do modelo selecionado (31,6 s para Destaques com Sinopse; 28 s para Natal).");draw();}} onTimeUpdate={draw} onSeeked={draw} onError={()=>{setReady(false);setError("Não foi possível abrir o vídeo base.");}}/><canvas ref={canvas} width={512} height={910} className="pointer-events-none absolute inset-0 h-full w-full"/></div><div className="flex flex-wrap justify-center gap-2"><Button variant="outline" disabled={!ready||busy} onClick={()=>{const v=video.current;if(v)void (v.paused?v.play():Promise.resolve(v.pause())).catch(e=>setError(String(e)));}}>Reproduzir / pausar</Button>{(weekly?[6,12,19,25,29]:[5,10,14,25]).map((t,i)=><Button key={t} variant="outline" size="sm" disabled={!ready||busy} onClick={()=>{if(video.current){video.current.pause();video.current.currentTime=t;}}}>{(weekly?["Destaque 1","Destaque 2","Destaque 3","Montagem","Final"]:["Preço","Filme 1","Filme 2","Final"])[i]}</Button>)}</div></>:<p className="text-sm text-muted-foreground">O vídeo padrão aparecerá aqui assim que for carregado.</p>}
 <p className="text-xs text-muted-foreground">Use somente imagens e conteúdos que você tem autorização para divulgar. O MP4 mantém as frases e o áudio originais do modelo.</p>
 {busy&&<div role="status"><progress className="w-full" max={100} value={progress}/><p className="text-xs">{progress}% · {stage}</p><Button variant="outline" onClick={()=>abort.current?.abort()}>Cancelar</Button></div>}
 <Button className="w-full" disabled={busy||savingVideo||loadingVideo||loadedModelId!==savedModel?.id||logoBusy||!ready||!logo||(!weekly&&formatted<=0)||!formattedPhone||movies.slice(0,weekly?3:2).some(m=>!m||!m.overview.trim())} onClick={()=>void generate()}>{busy?"Gerando MP4…":"Gerar vídeo personalizado"}</Button>
 {error&&<p role="alert" className="text-sm text-red-500">{error}</p>}
 {output&&<div className="space-y-2"><video controls playsInline src={output} className="mx-auto max-h-80 rounded-xl"/><a className="block rounded-lg bg-emerald-600 px-4 py-3 text-center font-bold text-white" href={output} download={weekly?"Destaques-da-semana.mp4":"Promocao-Natal-personalizada.mp4"}>Baixar MP4</a></div>}
 <p className="text-xs text-muted-foreground">Mantenha a aba aberta durante a exportação. Safari ou Chrome atualizado com gravação MP4 compatível.</p>
 </Card></section>;
}
