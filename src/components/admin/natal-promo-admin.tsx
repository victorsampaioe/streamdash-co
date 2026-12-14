import {useEffect,useRef,useState} from "react";
import {Button} from "@/components/ui/button";
import {Card} from "@/components/ui/card";
import {Input} from "@/components/ui/input";
import {paintNatalOverlay,formatNatalWhatsApp,type NatalMovie,type NatalBrand} from "@/lib/natal-promo-overlay";

type Result={tmdb_id:number;media_type:string;title:string;overview:string;poster_path:string|null;release_date?:string|null};
function imageFrom(url:string,cors=false):Promise<HTMLImageElement>{
 return new Promise((resolve,reject)=>{const img=new Image();if(cors)img.crossOrigin="anonymous";const timer=setTimeout(()=>reject(Error("Não foi possível carregar a imagem.")),15000);img.onload=()=>{clearTimeout(timer);resolve(img);};img.onerror=()=>{clearTimeout(timer);reject(Error("Imagem indisponível. Escolha uma capa JPG ou PNG manualmente."));};img.src=url;});
}
async function fileImage(file:File){if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>10*1024*1024)throw Error("Use JPG, PNG ou WebP até 10 MB.");const url=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(Error("Não foi possível ler a imagem."));reader.readAsDataURL(file);});return imageFrom(url);}
function MoviePicker({index,movie,onChange,disabled}:{index:number;movie:NatalMovie|null;onChange:(movie:NatalMovie|null)=>void;disabled:boolean}){
 const [query,setQuery]=useState("");const [rows,setRows]=useState<Result[]>([]);const [busy,setBusy]=useState(false);const [error,setError]=useState("");
 const [title,setTitle]=useState("");const [overview,setOverview]=useState("");const [poster,setPoster]=useState<HTMLImageElement|null>(null);
 async function search(){if(query.trim().length<2)return;setBusy(true);setError("");setRows([]);try{
  const r=await fetch("/api/public/tmdb/catalog?kind=search&query="+encodeURIComponent(query.trim()),{signal:AbortSignal.timeout(15000)});
  const j=await r.json();if(!r.ok||!j.ok||!Array.isArray(j.data))throw Error("Busca de filmes indisponível. Você pode preencher manualmente.");
  setRows(j.data.filter((x:Result)=>x.media_type==="movie"&&x.poster_path&&x.title).slice(0,12));
 }catch(e){setError(e instanceof Error?e.message:"Busca indisponível");}finally{setBusy(false);}}
 async function pick(x:Result){setBusy(true);setError("");try{
  if(!x.poster_path||!/^\/[\w.-]+$/.test(x.poster_path))throw Error("Capa indisponível");
  const img=await imageFrom("https://image.tmdb.org/t/p/w500"+x.poster_path,true);
  const name=x.title.slice(0,90),desc=(x.overview||"").slice(0,240);
  setTitle(name);setOverview(desc);setPoster(img);onChange({title:name,overview:desc,poster:img});setRows([]);
 }catch(e){setError(e instanceof Error?e.message:"Capa indisponível");}finally{setBusy(false);}}
 function update(name:string,desc:string,img:HTMLImageElement|null){setTitle(name);setOverview(desc);setPoster(img);onChange(name.trim()&&img?{title:name.trim(),overview:desc,poster:img}:null);}
 return <Card className="space-y-3 p-4"><h3 className="font-bold">Filme {index}</h3>
 <div className="flex gap-2"><Input value={query} maxLength={80} disabled={disabled||busy} onChange={e=>setQuery(e.target.value)} placeholder="Buscar filme pelo nome"/><Button type="button" variant="outline" disabled={disabled||busy||query.trim().length<2} onClick={()=>void search()}>{busy?"Buscando…":"Buscar"}</Button></div>
 {rows.length>0&&<div className="grid max-h-64 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">{rows.map(x=><button type="button" key={x.tmdb_id} disabled={disabled||busy} className="rounded-lg border p-2 text-left text-xs hover:border-primary" onClick={()=>void pick(x)}><img loading="lazy" alt="" className="mx-auto h-24 rounded object-contain" src={"https://image.tmdb.org/t/p/w185"+x.poster_path}/><span className="mt-1 block">{x.title} {x.release_date?.slice(0,4)}</span></button>)}</div>}
 {poster&&<img src={poster.src} alt="Capa selecionada" className="mx-auto aspect-[180/285] h-36 rounded object-cover"/>}
 <label className="block text-sm">Nome do filme<Input value={title} maxLength={90} disabled={disabled||busy} onChange={e=>update(e.target.value,overview,poster)}/></label>
 <label className="block text-sm">Descrição curta<textarea className="mt-1 w-full rounded-md border bg-background p-2 text-sm" rows={3} maxLength={240} disabled={disabled||busy} value={overview} onChange={e=>update(title,e.target.value,poster)}/></label>
 <label className="block text-xs">Capa manual (opcional)<Input type="file" accept="image/png,image/jpeg,image/webp" disabled={disabled||busy} onChange={async e=>{const f=e.target.files?.[0];if(!f)return;setBusy(true);setError("");try{update(title,overview,await fileImage(f));}catch(err){setError(String(err));}finally{setBusy(false);}}}/></label>
 {movie&&<p className="text-xs text-emerald-500">Filme selecionado</p>}{error&&<p role="alert" className="text-xs text-red-500">{error}</p>}
 </Card>;
}
export function NatalPromoAdmin(){
 const [file,setFile]=useState<File|null>(null),[src,setSrc]=useState(""),[logo,setLogo]=useState<HTMLImageElement|null>(null);
 const [price,setPrice]=useState(""),[phone,setPhone]=useState(""),[movies,setMovies]=useState<[NatalMovie|null,NatalMovie|null]>([null,null]);
 const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[progress,setProgress]=useState(0),[stage,setStage]=useState(""),[error,setError]=useState(""),[output,setOutput]=useState("");
 const video=useRef<HTMLVideoElement>(null),canvas=useRef<HTMLCanvasElement>(null),abort=useRef<AbortController|null>(null);
 const digits=price.replace(/\D/g,"").slice(0,8);
 const formatted=digits?Number(digits)/100:0;
 const priceLabel=digits?formatted.toLocaleString("pt-BR",{style:"currency",currency:"BRL"}):"";
 const formattedPhone=formatNatalWhatsApp(phone);
 const brand:NatalBrand={logo,price:priceLabel,whatsapp:formattedPhone,movies};
 useEffect(()=>{setReady(false);if(!file){setSrc("");return;}const url=URL.createObjectURL(file);setSrc(url);return()=>URL.revokeObjectURL(url);},[file]);
 useEffect(()=>()=>{if(output)URL.revokeObjectURL(output);},[output]);
 useEffect(()=>()=>abort.current?.abort(),[]);
 function draw(){const v=video.current,c=canvas.current;if(!v||!c)return;const ctx=c.getContext("2d");if(!ctx)return;ctx.clearRect(0,0,c.width,c.height);paintNatalOverlay(ctx,c.width,c.height,v.currentTime,brand);}
 useEffect(()=>{draw();},[logo,price,phone,movies,ready]);
 async function generate(){const source=video.current;if(!source||!ready||busy||!logo||formatted<=0||!formattedPhone)return;
  if(!movies[0]||!movies[1]||!movies[0].overview.trim()||!movies[1].overview.trim()){setError("Escolha dois filmes com capa, nome e descrição.");return;}
  const controller=new AbortController();abort.current=controller;setBusy(true);setError("");setOutput("");setProgress(0);
  try{const {renderResellerVideoMp4}=await import("@/lib/vitrine-video-template-render");
   const blob=await renderResellerVideoMp4({source,brand:{name:"Natal",whatsapp:formattedPhone,color:"#a91f18",logo},audio:true,quality:"auto",signal:controller.signal,progress:p=>{setProgress(p.percent);setStage(p.stage);},customOverlay:(ctx,w,h,t)=>paintNatalOverlay(ctx,w,h,t,brand)});
   if(!controller.signal.aborted)setOutput(URL.createObjectURL(blob));
  }catch(e){setError(e instanceof Error?e.message:"Falha na geração do MP4.");}finally{abort.current=null;setBusy(false);}
 }
 return <section className="space-y-5"><header className="rounded-2xl border border-amber-400/35 bg-gradient-to-br from-red-950 via-red-900 to-slate-950 p-5 text-white"><p className="text-xs font-bold uppercase tracking-wider text-amber-300">Admin · Laboratório de promoções</p><h2 className="mt-2 text-2xl font-black">Gerador de promoção de Natal</h2><p className="mt-2 text-sm text-slate-200">Personalize o preço, a logo, o WhatsApp e os destaques de filmes. Exclusivo para testes no Admin.</p></header>
 <Card className="space-y-4 p-4"><h3 className="font-bold">Modelo único · Natal com dois filmes</h3>
 <label className="block text-sm font-medium">Vídeo base MP4<Input type="file" accept="video/mp4,.mp4" disabled={busy} onChange={e=>{const f=e.target.files?.[0];setError("");setOutput("");if(!f)return;setReady(false);setFile(null);setSrc("");if(!/\.mp4$/i.test(f.name)||f.size<1024||f.size>100*1024*1024){setError("Selecione o vídeo de Natal em MP4, com até 100 MB.");return;}setFile(f);e.currentTarget.value="";}}/></label>
 <p className="text-xs text-muted-foreground">Selecione somente o último vídeo, StreamMonitor_Promo_Natal_LIMPO(1).mp4, com os dois espaços vazios. Pode estar renomeado ou recomprimido, desde que mantenha o formato vertical e as cenas originais de 28 segundos. O arquivo fica no navegador, sem upload público.</p>
 <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm">Preço mensal<Input inputMode="numeric" value={priceLabel} disabled={busy} placeholder="R$ 0,00" onChange={e=>setPrice(e.target.value.replace(/\D/g,"").slice(0,8))}/></label><label className="text-sm">WhatsApp<Input value={phone} inputMode="tel" maxLength={22} disabled={busy} placeholder="(85) 99999-9999" onChange={e=>setPhone(e.target.value)} onBlur={()=>{if(formattedPhone)setPhone(formattedPhone);}}/>{phone&&!formattedPhone?<span className="mt-1 block text-xs text-red-500">Informe DDD e 8 ou 9 dígitos, com +55 opcional. Confira se não há dígitos extras.</span>:formattedPhone?<span className="mt-1 block text-xs text-emerald-500">No vídeo: {formattedPhone}</span>:null}</label></div>
 <label className="block text-sm">Logo da revenda (apenas no encerramento)<Input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={async e=>{const f=e.target.files?.[0];if(!f)return;try{setLogo(await fileImage(f));}catch(err){setError(String(err));}}}/></label>
 {logo&&<div className="text-xs text-emerald-500">Logo carregada: {logo.naturalWidth} × {logo.naturalHeight}</div>}</Card>
 <div className="grid gap-3 md:grid-cols-2">{([0,1] as const).map(i=><MoviePicker key={i} index={i+1} movie={movies[i]} disabled={busy} onChange={m=>setMovies(prev=>i===0?[m,prev[1]]:[prev[0],m])}/>)}</div>
 <Card className="space-y-3 p-4"><h3 className="font-bold">Prévia e exportação</h3>
 {src?<><div className="relative mx-auto aspect-[512/910] w-full max-w-[320px] overflow-hidden rounded-xl bg-black"><video ref={video} src={src} playsInline preload="auto" className="absolute inset-0 h-full w-full object-contain" onLoadedData={e=>{const v=e.currentTarget;const ok=Number.isFinite(v.duration)&&Math.abs(v.duration-28)<.6&&v.videoWidth>=256&&v.videoHeight>v.videoWidth&&Math.abs(v.videoWidth/v.videoHeight-512/910)<.025;setReady(ok);setError(ok?"":"O vídeo precisa ser vertical (9:16) e durar aproximadamente 28 segundos. Confira se selecionou o último modelo.");draw();}} onTimeUpdate={draw} onSeeked={draw} onError={()=>{setReady(false);setError("Não foi possível abrir o vídeo base.");}}/><canvas ref={canvas} width={512} height={910} className="pointer-events-none absolute inset-0 h-full w-full"/></div><div className="flex flex-wrap justify-center gap-2"><Button variant="outline" disabled={!ready||busy} onClick={()=>{const v=video.current;if(v)void (v.paused?v.play():Promise.resolve(v.pause())).catch(e=>setError(String(e)));}}>Reproduzir / pausar</Button>{[5,10,14,25].map((t,i)=><Button key={t} variant="outline" size="sm" disabled={!ready||busy} onClick={()=>{if(video.current){video.current.pause();video.current.currentTime=t;}}}>{["Preço","Filme 1","Filme 2","Final"][i]}</Button>)}</div></>:<p className="text-sm text-muted-foreground">Selecione o MP4 base para visualizar a personalização.</p>}
 <p className="text-xs text-muted-foreground">Use somente imagens e conteúdos que você tem autorização para divulgar. O MP4 mantém as frases originais do modelo, inclusive plano mensal e teste grátis.</p>
 {busy&&<div role="status"><progress className="w-full" max={100} value={progress}/><p className="text-xs">{progress}% · {stage}</p><Button variant="outline" onClick={()=>abort.current?.abort()}>Cancelar</Button></div>}
 <Button className="w-full" disabled={busy||!ready||!logo||formatted<=0||!formattedPhone||!movies[0]||!movies[1]} onClick={()=>void generate()}>{busy?"Gerando MP4…":"Gerar vídeo personalizado"}</Button>
 {error&&<p role="alert" className="text-sm text-red-500">{error}</p>}
 {output&&<div className="space-y-2"><video controls playsInline src={output} className="mx-auto max-h-80 rounded-xl"/><a className="block rounded-lg bg-emerald-600 px-4 py-3 text-center font-bold text-white" href={output} download="Promocao-Natal-personalizada.mp4">Baixar MP4</a></div>}
 <p className="text-xs text-muted-foreground">Mantenha a aba aberta durante a exportação. Safari ou Chrome atualizado com gravação MP4 compatível.</p>
 </Card></section>;
}
