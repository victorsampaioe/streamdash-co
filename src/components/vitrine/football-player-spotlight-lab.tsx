import {useEffect,useState,useMemo} from "react";
import {formatBrazilianWhatsApp} from "@/lib/vitrine-football-phone";
import {footballTeamNamePtBR} from "@/lib/vitrine-football-ptbr";
import {Button} from "@/components/ui/button";
import {Card} from "@/components/ui/card";
import {vitrineSession} from "@/lib/backend/selected/vitrine-session";
import type {FootballMatch} from "@/lib/vitrine-football.functions";

type Props={matches:FootballMatch[];day:string;logo:string;contact:string;brandName:string;accent:string;crestImages:Record<string,string>};
type Theme="blue"|"red"|"black"|"purple";
const THEMES={blue:{label:"Azul",color:"#37adff"},red:{label:"Vermelho",color:"#ff4242"},black:{label:"Preto",color:"#e7e8eb"},purple:{label:"Roxo",color:"#dc67ff"}} as const;
type GalleryArt={id:string;title:string;url:string;notice:string};
function teamKey(t:string){return t.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");}
const TEMPLATE_ENDPOINT="https://streammonitor-spotlight-backgrounds-lab.victorsampaio133.workers.dev/";
function priority(m:FootballMatch){
 const league=m.league.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 return (/libertadores|champions league|copa do mundo|intercontinental|mundial de clubes/.test(league)?100:/brasileirao serie a|copa do brasil|premier league|la liga/.test(league)?80:/sul-americana|bundesliga|serie a italiana|ligue 1/.test(league)?60:20)+(m.broadcasts?.length?5:0)+(/final|classico/.test(league)?20:0);
}
/** Same selection as the studio gallery: most important games first, no duplicates or cancelled games, 4–6 arts. */
export function pickSpotlightMatches(matches:FootballMatch[]):FootballMatch[]{
 const ordered=[...matches].sort((a,b)=>priority(b)-priority(a)||a.time.localeCompare(b.time));
 const seen=new Set<string>();
 const valid=ordered.filter(m=>{const key=[teamKey(m.home),teamKey(m.away)].sort().join(":");if(seen.has(key)||/cancel|postpon|adiad/i.test(m.status||""))return false;seen.add(key);return true;});
 return valid.slice(0,Math.min(valid.length,Math.max(4,Math.min(6,valid.filter(m=>priority(m)>=80).length))));
}
export const SPOTLIGHT_BACKGROUND_ENDPOINT="https://streammonitor-spotlight-backgrounds-lab.victorsampaio133.workers.dev/";
async function headers(){return (await vitrineSession()).headers;}
function dataUrl(blob:Blob):Promise<string>{return new Promise((res,rej)=>{const reader=new FileReader();reader.onload=()=>res(String(reader.result));reader.onerror=()=>rej(Error("Imagem inválida."));reader.readAsDataURL(blob);});}
function decode(src:string):Promise<HTMLImageElement>{
 return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error("Imagem inválida ou indisponível."));img.src=src;});
}
// The official asset is the same image registered by the project; favicon is the last-resort brand mark.
const OFFICIAL_SPOTLIGHT_LOGO="/__l5e/assets-v1/6c2c6658-faca-42c7-9e11-89b20a23a3dd/logo-official.png";
let officialSpotlightLogo:Promise<HTMLImageElement|null>|undefined;
let spotlightIcon:Promise<HTMLImageElement|null>|undefined;
async function loadLocalBrand(path:string):Promise<HTMLImageElement|null>{
 try{
  const r=await fetch(path,{signal:AbortSignal.timeout(6000)});
  if(!r.ok||!r.headers.get("content-type")?.startsWith("image/"))return null;
  return await decode(await dataUrl(await r.blob()));
 }catch{return null;}
}
function getOfficialSpotlightLogo(){return officialSpotlightLogo??=(loadLocalBrand(OFFICIAL_SPOTLIGHT_LOGO));}
function getSpotlightIcon(){return spotlightIcon??=(loadLocalBrand("/favicon.ico"));}
// Normalize only the image used by Spotlight, never overwrite the saved reseller logo.
const spotlightLogoCache=new Map<string,Promise<HTMLImageElement|null>>();
async function transparentSpotlightLogo(img:HTMLImageElement):Promise<HTMLImageElement>{
 const c=document.createElement("canvas"),scale=Math.min(1,1200/Math.max(img.naturalWidth,img.naturalHeight));
 c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));
 const ctx=c.getContext("2d",{willReadFrequently:true});if(!ctx)throw Error("Canvas indisponível.");
 try{
  const w=c.width,h=c.height;ctx.drawImage(img,0,0,w,h);
  const pixels=ctx.getImageData(0,0,w,h),p=pixels.data;
  // Remove a solid, matching matte connected to the outside, not the white/black details inside the mark.
  const corners=[0,w-1,(h-1)*w,h*w-1];
  const rgb=(i:number)=>[p[i*4],p[i*4+1],p[i*4+2]];
  const same=(a:number[],b:number[],t:number)=>a.every((v,i)=>Math.abs(v-b[i])<=t);
  const matte=corners.filter(i=>p[i*4+3]>=230).map(rgb).find(v=>corners.filter(i=>p[i*4+3]>=230&&same(rgb(i),v,20)).length>=3);
  if(matte){
   const seen=new Uint8Array(w*h),queue=new Int32Array(w*h);let head=0,tail=0;
   const push=(i:number)=>{if(i<0||i>=seen.length||seen[i])return;const o=i*4;if(p[o+3]>24&&!same([p[o],p[o+1],p[o+2]],matte,25))return;seen[i]=1;queue[tail++]=i;};
   for(let x=0;x<w;x++){push(x);push((h-1)*w+x);}
   for(let y=0;y<h;y++){push(y*w);push(y*w+w-1);}
   while(head<tail){const i=queue[head++];p[i*4+3]=0;const x=i%w;if(x>0)push(i-1);if(x<w-1)push(i+1);if(i>=w)push(i-w);if(i<w*(h-1))push(i+w);}
   let visible=0;for(let i=3;i<p.length;i+=4)if(p[i]>32)visible++;
   if(visible>=w*h*.005)ctx.putImageData(pixels,0,0);
   else throw Error("Logo sem conteúdo visível.");
  }
  return await decode(c.toDataURL("image/png"));
 }finally{c.width=c.height=0;}
}
function getCleanSpotlightLogo(source:string){
 const key=source||OFFICIAL_SPOTLIGHT_LOGO;
 const cached=spotlightLogoCache.get(key);if(cached)return cached;
 const task=(async()=>{
  const configured=source&&source!=="/favicon.ico"?await decode(source).catch(()=>null):null;
  if(configured){const clean=await transparentSpotlightLogo(configured).catch(()=>null);if(clean)return clean;}
  const official=await getOfficialSpotlightLogo();return official?await transparentSpotlightLogo(official).catch(()=>null):null;
 })();
 if(spotlightLogoCache.size>=6)spotlightLogoCache.clear();
 spotlightLogoCache.set(key,task);void task.then(v=>{if(!v)spotlightLogoCache.delete(key);});return task;
}
function fit(ctx:CanvasRenderingContext2D,img:HTMLImageElement,x:number,y:number,w:number,h:number){
 const scale=Math.min(w/img.naturalWidth,h/img.naturalHeight);
 const iw=img.naturalWidth*scale,ih=img.naturalHeight*scale;
 ctx.drawImage(img,x+(w-iw)/2,y+(h-ih),iw,ih);
}
export async function readFootballSpotlightDemoBackground():Promise<string>{
 const h=await headers();
 const res=await fetch(TEMPLATE_ENDPOINT+"blue",{headers:h,signal:AbortSignal.timeout(20000)});
 if(!res.ok)throw Error("Fundo do destaque indisponível.");
 return dataUrl(await res.blob());
}
export async function renderFootballSpotlightPoster(match:FootballMatch,{background,theme,day,logo,contact,crestImages}:{background:string;theme:Theme;day:string;logo:string;contact:string;crestImages:Record<string,string>},scale=2){
  if(!background)throw Error("O fundo oficial ainda não carregou. Atualize a galeria.");
  const bg=await decode(background);
  const brand=await getCleanSpotlightLogo(logo);
  const loadCrest=async(url:string)=>crestImages[url]?decode(crestImages[url]).catch(()=>null):null;
  const [home,away]=await Promise.all([loadCrest(match.homeBadge),loadCrest(match.awayBadge)]);
  // Use the real team names while an official crest is unavailable; never invent an emblem.
  if(document.fonts?.ready)await document.fonts.ready;
  const canvas=document.createElement("canvas");canvas.width=1080*scale;canvas.height=1440*scale;
  const ctx=canvas.getContext("2d",{alpha:false});if(!ctx)throw Error("Canvas indisponível.");
  try{
   ctx.scale(scale,scale);ctx.drawImage(bg,0,0,1080,1440);
   const color=THEMES[theme].color;
   const write=(v:string,x:number,y:number,size:number,max:number,fill="#fff",weight=900)=>{
    ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle=fill;
    do{ctx.font=weight+" "+size+"px Arial, sans-serif";if(ctx.measureText(v).width<=max)break;size--;}while(size>16);
    ctx.fillText(v,x,y,max);
   };
   // Soften the existing artwork only in the content area; keep the original service and WhatsApp footer.
   const scrim=ctx.createLinearGradient(0,0,0,1140);
   scrim.addColorStop(0,"#05060db5");scrim.addColorStop(.23,"#05060d99");scrim.addColorStop(.48,"#05060d78");scrim.addColorStop(.68,"#05060d88");scrim.addColorStop(.92,"#05060daa");scrim.addColorStop(1,"#05060d00");
   ctx.fillStyle=scrim;ctx.fillRect(0,0,1080,1140);
   const shadowText=(v:string,x:number,y:number,size:number,max:number,fill="#fff",weight=900)=>{
    ctx.save();ctx.shadowColor="#000b";ctx.shadowBlur=7;ctx.shadowOffsetY=2;write(v,x,y,size,max,fill,weight);ctx.restore();
   };
   // Use the actual configured image or the official product logo; never print a dashboard/group name.
   if(brand){
    const probe=document.createElement("canvas"),q=Math.min(1,1100/Math.max(brand.naturalWidth,brand.naturalHeight));
    probe.width=Math.max(1,Math.round(brand.naturalWidth*q));probe.height=Math.max(1,Math.round(brand.naturalHeight*q));
    const pc=probe.getContext("2d",{willReadFrequently:true});let drawn=false;
    if(pc){try{
     pc.drawImage(brand,0,0,probe.width,probe.height);const data=pc.getImageData(0,0,probe.width,probe.height).data;
     let left=probe.width,top=probe.height,right=-1,bottom=-1;
     for(let yy=0;yy<probe.height;yy++)for(let xx=0;xx<probe.width;xx++){if(data[(yy*probe.width+xx)*4+3]>24){left=Math.min(left,xx);top=Math.min(top,yy);right=Math.max(right,xx);bottom=Math.max(bottom,yy);}}
     if(right>=left&&bottom>=top){
      const bw=right-left+1,bh=bottom-top+1,k=Math.min(330/bw,90/bh),dw=bw*k,dh=bh*k;
      ctx.save();ctx.shadowColor="#000b";ctx.shadowBlur=10;ctx.drawImage(probe,left,top,bw,bh,540-dw/2,112-dh/2,dw,dh);ctx.restore();drawn=true;
     }
    }catch{/* Fall back to the origin-clean decoded image. */}}
    if(!drawn)fit(ctx,brand,375,67,330,90);
    probe.width=probe.height=0;
   }else{
    const rawIcon=await getSpotlightIcon();const icon=rawIcon?await transparentSpotlightLogo(rawIcon).catch(()=>null):null;
    if(icon){fit(ctx,icon,385,77,62,62);shadowText("STREAM",570,94,30,240);shadowText("MONITOR",570,125,30,240,"#55b8ff");}
    else{shadowText("STREAM MONITOR",540,112,34,450);}
   }
   // Editorial sports typography with a single quiet accent, not additional neon.
   const line=(y:number)=>{const g=ctx.createLinearGradient(110,y,970,y);g.addColorStop(0,color+"00");g.addColorStop(.5,color+"a8");g.addColorStop(1,color+"00");ctx.fillStyle=g;ctx.fillRect(110,y,860,2);};
   ctx.fillStyle=color;ctx.fillRect(180,222,72,4);ctx.fillRect(828,222,72,4);
   shadowText("DESTAQUE DA",540,223,43,550,"#f4f5f7",800);
   ctx.save();ctx.font="italic 900 108px Arial, sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";
   const metal=ctx.createLinearGradient(0,250,0,340);metal.addColorStop(0,"#ffffff");metal.addColorStop(.72,"#ffffff");metal.addColorStop(1,"#cfd5df");
   ctx.shadowColor="#000a";ctx.shadowBlur=9;ctx.shadowOffsetY=4;ctx.fillStyle=metal;ctx.fillText("RODADA",540,291,960);ctx.restore();
   const league=match.league.toUpperCase(),date=day.split("-").reverse().join("/");
   const homeName=footballTeamNamePtBR(match.home).toUpperCase(),awayName=footballTeamNamePtBR(match.away).toUpperCase();
   const channels=match.broadcasts?.filter(Boolean).slice(0,3)||[];
   const crest=(image:HTMLImageElement|null,x:number,y:number,w:number,h:number)=>{if(!image)return;ctx.save();ctx.shadowColor="#000a";ctx.shadowBlur=12;ctx.shadowOffsetY=5;fit(ctx,image,x,y,w,h);ctx.restore();};
   const namePlate=(name:string,cx:number,y:number)=>{
    const w=440,h=64,x=cx-w/2;
    ctx.save();ctx.beginPath();ctx.moveTo(x+19,y);ctx.lineTo(x+w,y);ctx.lineTo(x+w-19,y+h);ctx.lineTo(x,y+h);ctx.closePath();ctx.fillStyle="#090b13db";ctx.fill();ctx.strokeStyle=color+"75";ctx.lineWidth=1.5;ctx.stroke();ctx.restore();
    shadowText(name,cx,y+h/2,49,w-43);
   };
   const calendar=(x:number,y:number)=>{
    ctx.save();ctx.strokeStyle=color;ctx.lineWidth=3;ctx.lineCap="round";ctx.beginPath();ctx.roundRect(x,y+6,42,39,5);ctx.stroke();ctx.beginPath();ctx.moveTo(x,y+17);ctx.lineTo(x+42,y+17);ctx.moveTo(x+11,y);ctx.lineTo(x+11,y+12);ctx.moveTo(x+31,y);ctx.lineTo(x+31,y+12);ctx.stroke();ctx.fillStyle=color;for(let i=0;i<3;i++)ctx.fillRect(x+9+i*11,y+25,5,5);ctx.restore();
   };
   const clock=(x:number,y:number)=>{
    ctx.save();ctx.strokeStyle=color;ctx.lineWidth=3;ctx.lineCap="round";ctx.beginPath();ctx.arc(x+22,y+22,20,0,Math.PI*2);ctx.moveTo(x+22,y+10);ctx.lineTo(x+22,y+22);ctx.lineTo(x+32,y+27);ctx.stroke();ctx.restore();
   };
   const ribbon=(y:number)=>{
    const g=ctx.createLinearGradient(0,y,1080,y);g.addColorStop(0,"#080a1300");g.addColorStop(.14,"#080a13e8");g.addColorStop(.86,"#080a13e8");g.addColorStop(1,"#080a1300");ctx.fillStyle=g;ctx.fillRect(0,y,1080,124);
    calendar(143,y+40);clock(626,y+38);
    write("DIA DO JOGO",350,y+28,25,340,"#e1e5eb",700);write("HORÁRIO",795,y+28,25,280,"#e1e5eb",700);
    ctx.fillStyle=color+"80";ctx.fillRect(540,y+19,2,85);
    shadowText(date,350,y+78,53,330);shadowText(match.time||"A confirmar",795,y+77,72,310);
   };
   const drawChannels=(y:number)=>{
    shadowText("ONDE ASSISTIR",540,y,27,900,"#fff",800);
    if(!channels.length){shadowText("SEM TRANSMISSÃO",540,y+48,35,920);return;}
    const gap=16,total=Math.min(930,channels.length*345+gap*(channels.length-1)),w=(total-gap*(channels.length-1))/channels.length;
    channels.forEach((channel,i)=>{const x=(1080-total)/2+i*(w+gap);ctx.save();ctx.beginPath();ctx.roundRect(x,y+25,w,65,11);const g=ctx.createLinearGradient(0,y+25,0,y+90);g.addColorStop(0,"#fff");g.addColorStop(1,"#dce2eb");ctx.fillStyle=g;ctx.fill();ctx.fillStyle=color;ctx.fillRect(x+12,y+38,4,39);ctx.restore();write(channel.toUpperCase(),x+w/2+5,y+58,39,w-38,"#101521",900);});
   };
   line(341);shadowText(league,540,369,33,950);
    // No extra halos or circular effects: just official crests and restrained nameplates.
    crest(home,65,408,440,307);crest(away,575,408,440,307);
    if(!home)shadowText(homeName,285,552,46,390);
    if(!away)shadowText(awayName,795,552,46,390);
    ctx.save();ctx.font="italic 900 72px Arial, sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle="#fff";ctx.shadowColor="#000";ctx.shadowBlur=8;ctx.fillText("VS",540,558,115);ctx.restore();
    namePlate(homeName,285,728);namePlate(awayName,795,728);line(804);
   ribbon(821);drawChannels(984);
   // The background already has the service logos and WhatsApp icon. Only add the number in the blank right-hand slot.
   if(contact){ctx.save();ctx.shadowColor="#000";ctx.shadowBlur=5;write(formatBrazilianWhatsApp(contact)||contact,800,1320,51,410,"#fff");ctx.restore();}
   const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("Não foi possível gerar PNG.")),"image/png"));
   return blob;
  }finally{canvas.width=canvas.height=0;}
 }
export function FootballPlayerSpotlightLab({matches,day,logo,contact,crestImages}:Props){
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const [theme,setTheme]=useState<Theme>("blue");
 const [backgrounds,setBackgrounds]=useState<Partial<Record<Theme,string>>>({}),[loadingBackground,setLoadingBackground]=useState(false);
 const [gallery,setGallery]=useState<GalleryArt[]>([]),[autoStatus,setAutoStatus]=useState("");
 const [galleryRefresh,setGalleryRefresh]=useState(0);
 const ordered=useMemo(()=>[...matches].sort((a,b)=>priority(b)-priority(a)||a.time.localeCompare(b.time)),[matches]);
 const featured=useMemo(()=>pickSpotlightMatches(ordered),[ordered]);
 const background=backgrounds[theme]||"";
 const chooseTheme=(next:Theme)=>{setError("");setTheme(next);};
 useEffect(()=>{let stopped=false;setLoadingBackground(true);
  void (async()=>{try{const h=await headers();const res=await fetch(TEMPLATE_ENDPOINT+theme,{headers:h,signal:AbortSignal.timeout(20000)});if(res.status===404)return;if(!res.ok)throw Error("Falha ao carregar o fundo.");const src=await dataUrl(await res.blob());if(!stopped)setBackgrounds(v=>({...v,[theme]:src}));}catch(e){if(!stopped)setError(e instanceof Error?e.message:"Falha no fundo.");}finally{if(!stopped)setLoadingBackground(false);}})();
  return ()=>{stopped=true};
 },[theme,galleryRefresh]);
 async function run(task:()=>Promise<void>){setError("");setBusy(true);try{await task();}catch(e){setError(e instanceof Error?e.message:"Falha na operação.");}finally{setBusy(false);}}
 const renderPoster=(match:FootballMatch,scale=2)=>renderFootballSpotlightPoster(match,{background,theme,day,logo,contact,crestImages},scale);
 const featuredKey=JSON.stringify(featured.map(m=>[m.id,m.home,m.away,m.time,m.league,m.broadcasts,m.status,m.homeBadge,m.awayBadge,Boolean(crestImages[m.homeBadge]),Boolean(crestImages[m.awayBadge])]));
 useEffect(()=>{
  if(loadingBackground||!background){setGallery([]);setAutoStatus(loadingBackground?"Carregando fundo oficial…":"Fundo oficial indisponível. Atualize a galeria.");return;}
  let cancelled=false;const urls:string[]=[];
  setGallery([]);setAutoStatus(featured.length?"Preparando automaticamente "+featured.length+" confrontos…":"Nenhum confronto disponível para esta data.");
  void (async()=>{
   let completed=0;
   for(const m of featured){
    if(cancelled)break;
    try{
     const blob=await renderPoster(m,1);
     if(cancelled)break;const url=URL.createObjectURL(blob);urls.push(url);
     const notice=!crestImages[m.homeBadge]||!crestImages[m.awayBadge]?"Escudo indisponível: exibindo nomes quando necessário":"";
     completed++;
     setGallery(g=>[...g,{id:m.id,title:m.home+" × "+m.away,url,notice}]);
    }catch{/* A failed match must not stop the remaining arts. */}
   }
   if(!cancelled)setAutoStatus("Destaques de "+day.split("-").reverse().join("/")+" · "+completed+" de "+featured.length+" artes prontas.");
  })();
  return ()=>{cancelled=true;urls.forEach(u=>URL.revokeObjectURL(u));};
 // The signature includes match metadata and available crest flags, avoiding repeat rendering on unrelated refreshes.
 },[day,featuredKey,theme,background,loadingBackground,logo,contact,galleryRefresh]);
 async function downloadFeatured(id:string){
  const m=featured.find(v=>v.id===id);if(!m)return;
  const blob=await renderPoster(m,2);
  const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="stream-monitor-destaque-"+day+"-"+teamKey(m.home)+"-"+theme+".png";a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 return <Card className="space-y-4 border-violet-500/40 p-4">
  <div><p className="text-xs font-bold uppercase tracking-wide text-violet-400">Exclusivo para assinantes ativos</p><h2 className="text-lg font-bold">Destaque da Rodada</h2><p className="text-xs text-muted-foreground">Os principais confrontos do dia, com a identidade da revenda. Escolha uma cor e baixe as artes prontas.</p></div>
  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{(Object.keys(THEMES) as Theme[]).map(t=><button key={t} type="button" disabled={busy} onClick={()=>chooseTheme(t)} aria-pressed={theme===t} className="rounded-lg border p-2 text-xs font-bold" style={{borderColor:THEMES[t].color,background:theme===t?THEMES[t].color+"35":undefined}}>{THEMES[t].label}</button>)}</div>
  <section className="space-y-3 rounded-xl border border-violet-500/30 p-3">
   <div className="flex items-center justify-between gap-2"><strong>Artes prontas do dia</strong><Button size="sm" variant="outline" disabled={busy||loadingBackground} onClick={()=>setGalleryRefresh(v=>v+1)}>Atualizar</Button></div>
   <p className="text-xs text-muted-foreground">{autoStatus}</p>
   <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{gallery.map(a=><div key={a.id} className="min-w-0 space-y-2 rounded-lg border p-2"><img src={a.url} alt={a.title} className="w-full rounded-md"/><p className="text-xs font-bold">{a.title}</p>{a.notice&&<p className="text-xs text-muted-foreground">{a.notice}</p>}<Button size="sm" className="w-full" disabled={busy} onClick={()=>void run(()=>downloadFeatured(a.id))}>Baixar PNG</Button></div>)}</div>
  </section>
  {error&&<p role="alert" className="text-sm text-amber-400">{error}</p>}
 </Card>;
}
