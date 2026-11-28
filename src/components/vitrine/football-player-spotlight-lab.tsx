import {useEffect,useState,useMemo} from "react";
import {formatBrazilianWhatsApp} from "@/lib/vitrine-football-phone";
import {footballTeamNamePtBR} from "@/lib/vitrine-football-ptbr";
import {useServerFn} from "@tanstack/react-start";
import {Button} from "@/components/ui/button";
import {Card} from "@/components/ui/card";
import {supabase} from "@/integrations/supabase/client";
import {getVitrineFootballPlayers,getVitrineFootballImage,getVitrineSpotlightRoster,type FootballMatch,type FootballPlayer} from "@/lib/vitrine-football.functions";

type Props={matches:FootballMatch[];day:string;logo:string;contact:string;brandName:string;accent:string;crestImages:Record<string,string>};
type Theme="blue"|"red"|"black"|"purple";
const THEMES={blue:{label:"Azul",color:"#37adff"},red:{label:"Vermelho",color:"#ff4242"},black:{label:"Preto",color:"#e7e8eb"},purple:{label:"Roxo",color:"#dc67ff"}} as const;
type ApprovedPhoto={src:string;name:string;team:string};
type GalleryArt={id:string;title:string;url:string;withPlayer:boolean;notice:string};
function teamKey(t:string){return t.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");}
const TEMPLATE_ENDPOINT="https://streammonitor-spotlight-backgrounds-lab.victorsampaio133.workers.dev/";
function priority(m:FootballMatch){
 const league=m.league.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 return (/libertadores|champions league|copa do mundo/.test(league)?100:/brasileirao serie a|copa do brasil|premier league|la liga/.test(league)?80:/sul-americana|bundesliga|serie a italiana|ligue 1/.test(league)?60:20)+(m.broadcasts?.length?5:0)+(/final|classico/.test(league)?20:0);
}
async function headers(){
 const {data:{session},error}=await supabase.auth.getSession();const apikey=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
 if(error||!session?.access_token||!apikey)throw Error("Sessão indisponível. Entre novamente.");
 return {authorization:"Bearer "+session.access_token,apikey};
}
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
// A few transparent pixels do not prove the background was removed.
async function hasAlpha(img:HTMLImageElement){
 const c=document.createElement("canvas");c.width=c.height=128;
 const ctx=c.getContext("2d",{willReadFrequently:true});if(!ctx)return false;
 try{
  ctx.drawImage(img,0,0,128,128);
  const p=ctx.getImageData(0,0,128,128).data;
  let clear=0,solid=0,edges=0,edgeCount=0;
  for(let y=0;y<128;y++)for(let x=0;x<128;x++){
   const alpha=p[(y*128+x)*4+3];
   if(alpha<=24)clear++;if(alpha>=220)solid++;
   // Allow the body to touch the bottom edge; inspect top and upper side margins.
   if(y<8||(y<96&&(x<8||x>=120))){edgeCount++;if(alpha<=24)edges++;}
  }
  return clear>=128*128*.10&&solid>=128*128*.05&&edges>=edgeCount*.55;
 }finally{c.width=c.height=0;}
}
export function FootballPlayerSpotlightLab({matches,day,logo,contact,brandName,crestImages}:Props){
 const searchPlayers=useServerFn(getVitrineFootballPlayers),fetchPhoto=useServerFn(getVitrineFootballImage),lookupRoster=useServerFn(getVitrineSpotlightRoster);
 const [fixture,setFixture]=useState(""),[side,setSide]=useState<"home"|"away">("home");
 const [query,setQuery]=useState(""),[players,setPlayers]=useState<FootballPlayer[]>([]);
 const [photo,setPhoto]=useState(""),[player,setPlayer]=useState(""),[headline,setHeadline]=useState("");
 const [originalPhoto,setOriginalPhoto]=useState(""),[cutoutStatus,setCutoutStatus]=useState("");
 const [rights,setRights]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[preview,setPreview]=useState("");
 const [theme,setTheme]=useState<Theme>("blue"),[mode,setMode]=useState<"player"|"crests">("crests");
 const [importStatus,setImportStatus]=useState("");
 const [backgrounds,setBackgrounds]=useState<Partial<Record<Theme,string>>>({}),[loadingBackground,setLoadingBackground]=useState(false);
 const [bodyConfirmed,setBodyConfirmed]=useState(false),[zoom,setZoom]=useState(1.15);
 const [offset,setOffset]=useState(0);
 const [approved,setApproved]=useState<Record<string,ApprovedPhoto>>({});
 const [gallery,setGallery]=useState<GalleryArt[]>([]),[autoStatus,setAutoStatus]=useState("");
 const [galleryRefresh,setGalleryRefresh]=useState(0);
 const [suggested,setSuggested]=useState<Record<string,FootballPlayer[]>>({}),[rosterStatus,setRosterStatus]=useState("");
 useEffect(()=>{setApproved({});},[day]);
 const ordered=useMemo(()=>[...matches].sort((a,b)=>priority(b)-priority(a)||a.time.localeCompare(b.time)),[matches]);
 const featured=useMemo(()=>{const seen=new Set<string>();const valid=ordered.filter(m=>{const key=[teamKey(m.home),teamKey(m.away)].sort().join(":");if(seen.has(key)||/cancel|postpon|adiad/i.test(m.status||""))return false;seen.add(key);return true;});return valid.slice(0,Math.min(valid.length,Math.max(4,Math.min(6,valid.filter(m=>priority(m)>=80).length))));},[ordered]);
 const match=ordered.find(m=>m.id===fixture)??ordered[0];
 const background=backgrounds[theme]||"";
 const chooseMode=(next:"player"|"crests")=>{setError("");setPreview("");setMode(next);};
 const chooseTheme=(next:Theme)=>{setError("");setPreview("");setTheme(next);};
 useEffect(()=>{let stopped=false;setLoadingBackground(true);
  void (async()=>{try{const h=await headers();const res=await fetch(TEMPLATE_ENDPOINT+theme,{headers:h,signal:AbortSignal.timeout(20000)});if(res.status===404)return;if(!res.ok)throw Error("Falha ao carregar o fundo.");const src=await dataUrl(await res.blob());if(!stopped)setBackgrounds(v=>({...v,[theme]:src}));}catch(e){if(!stopped)setError(e instanceof Error?e.message:"Falha no fundo.");}finally{if(!stopped)setLoadingBackground(false);}})();
  return ()=>{stopped=true};
 },[theme,galleryRefresh]);
 async function saveBackground(file:File,target:Theme){
  if(file.size>8*1024*1024||!["image/jpeg","image/png","image/webp"].includes(file.type))throw Error("Selecione JPG, PNG ou WebP até 8 MB.");
  const src=await dataUrl(file);const img=await decode(src);
  if(img.naturalWidth<600||Math.abs(img.naturalWidth/img.naturalHeight-.75)>.015)throw Error("Use o fundo vertical 3:4 original.");
  const h=await headers(),res=await fetch(TEMPLATE_ENDPOINT+target,{method:"PUT",headers:{...h,"content-type":file.type},body:file,signal:AbortSignal.timeout(60000)});
  if(!res.ok)throw Error("Não foi possível salvar o fundo no R2.");
  setBackgrounds(v=>({...v,[target]:src}));
 }
 async function importBackgroundPack(file:File){
  setImportStatus("");
  if(file.size>45*1024*1024)throw Error("Pacote acima de 45 MB.");
  const pack=JSON.parse(await file.text()) as {version?:number;themes?:Partial<Record<Theme,string>>};
  if(pack.version!==1||!pack.themes)throw Error("Selecione o pacote oficial de quatro fundos.");
  const prepared: Array<{theme:Theme;file:File}>=[];
  for(const t of Object.keys(THEMES) as Theme[]){
   const src=pack.themes[t];if(typeof src!=="string"||!new RegExp("^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$").test(src))throw Error("Fundo ausente ou inválido: "+THEMES[t].label);
   const blob=await (await fetch(src)).blob();const img=await decode(src);
   if(blob.size>8*1024*1024||img.naturalWidth<600||Math.abs(img.naturalWidth/img.naturalHeight-.75)>.015)throw Error("Formato de fundo inválido: "+THEMES[t].label);
   prepared.push({theme:t,file:new File([blob],t+"."+blob.type.split("/")[1],{type:blob.type})});
  }
  let count=0;for(const item of prepared){setImportStatus("Salvando "+THEMES[item.theme].label+" ("+(count+1)+"/4)…");await saveBackground(item.file,item.theme);count++;setImportStatus(count+"/4 fundos salvos.");}
  setImportStatus("Os quatro fundos originais foram salvos no R2. Escolha uma cor e gere a arte.");
 }
 const team=match?.[side]??"";
 const rosterKey=JSON.stringify([...new Set(featured.flatMap(m=>[m.home,m.away]))].slice(0,12));
 useEffect(()=>{if(mode!=="player")return;let cancelled=false;const teams=JSON.parse(rosterKey) as string[];setSuggested({});if(!teams.length)return;setRosterStatus("Buscando fotos de corpo dos elencos…");void lookupRoster({data:{teams}}).then(r=>{if(cancelled)return;setSuggested(r.players);setRosterStatus(!r.configured?"Busca automática de elenco exige uma chave esportiva habilitada. As artes com escudos continuam disponíveis.":Object.values(r.players).some(p=>p.length)?"Sugestões de atletas disponíveis. Confirme a foto e os direitos antes de utilizá-la.":"Não há recortes disponíveis para os clubes selecionados.");}).catch(()=>{if(!cancelled)setRosterStatus("Não foi possível consultar elencos. Mantendo a versão com escudos.");});return()=>{cancelled=true};},[mode,rosterKey,day]);
 useEffect(()=>{setPhoto("");setOriginalPhoto("");setCutoutStatus("");setPlayer("");setPlayers([]);setQuery("");setHeadline("");setRights(false);setBodyConfirmed(false);setPreview("");setError("");},[match?.id,side,day]);
 useEffect(()=>{setPreview("");},[photo,headline,theme,mode,background,logo,contact,brandName,rights,bodyConfirmed,zoom,offset]);
 useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview);},[preview]);
 async function run(task:()=>Promise<void>){setError("");setBusy(true);try{await task();}catch(e){setError(e instanceof Error?e.message:"Falha na operação.");}finally{setBusy(false);}}
 async function acceptPhoto(src:string,name:string,force=false){
  const img=await decode(src);
  if(img.naturalWidth*img.naturalHeight>16000000)throw Error("Imagem muito grande.");
  setOriginalPhoto(src);setPlayer(name);setPhoto("");setBodyConfirmed(false);setPreview("");
  // Remove previously approved art for this team so a failed re-cut cannot reuse the stale image.
  if(team)setApproved(v=>{const next={...v};delete next[teamKey(team)];return next;});
  let prepared=src;
  if(force||!await hasAlpha(img)){
   setCutoutStatus("Removendo o fundo da fotografia…");
   try{
    const c=document.createElement("canvas"),scale=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight));c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));
    const cx=c.getContext("2d");if(!cx)throw Error("Canvas indisponível.");
    cx.drawImage(img,0,0,c.width,c.height);
    // PNG preserves transparency that may already exist in a partial cutout.
    let input=c.toDataURL("image/png");
    if(input.length>4000000){cx.globalCompositeOperation="destination-over";cx.fillStyle="#fff";cx.fillRect(0,0,c.width,c.height);input=c.toDataURL("image/jpeg",.88);}
    c.width=c.height=0;
    const {data:{session},error}=await supabase.auth.getSession();const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
    if(error||!session?.access_token||!key)throw Error("Sessão indisponível. Entre novamente.");
    const res=await fetch("https://streammonitor-spotlight-cutout-lab.victorsampaio133.workers.dev/",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+session.access_token,apikey:key},body:JSON.stringify({image:input,rightsConfirmed:true}),signal:AbortSignal.timeout(120000)});
    if(!res.ok){const info=await res.json().catch(()=>null);throw Error(info?.error||"Falha ao recortar a foto pela IA.");}
    const blob=await res.blob();if(!blob.type.startsWith("image/png"))throw Error("O recorte não está em PNG.");
    prepared=await dataUrl(blob);
    if(!await hasAlpha(await decode(prepared)))throw Error("Não foi possível confirmar um recorte limpo. Tente outra foto ou um PNG transparente.");
   }catch(e){setCutoutStatus("Recorte não confirmado. A arte usará apenas escudos.");throw e;}
  }
  setPhoto(prepared);setCutoutStatus("Fundo transparente validado. Confira o recorte antes de autorizar.");
 }
 async function renderPoster(match:FootballMatch,mode:"player"|"crests",photo:string,team:string,headline:string,scale=2){
  if(!background)throw Error("O fundo oficial ainda não carregou. Atualize a galeria.");
  const bg=await decode(background);
  const img=mode==="player"&&photo?await decode(photo):null;
  if(img&&!await hasAlpha(img))throw Error("A foto precisa estar sem fundo antes de gerar a arte.");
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
      const bw=right-left+1,bh=bottom-top+1,k=Math.min(462/bw,122/bh),dw=bw*k,dh=bh*k;
      ctx.save();ctx.shadowColor="#000b";ctx.shadowBlur=10;ctx.drawImage(probe,left,top,bw,bh,540-dw/2,103-dh/2,dw,dh);ctx.restore();drawn=true;
     }
    }catch{/* Fall back to the origin-clean decoded image. */}}
    if(!drawn)fit(ctx,brand,309,42,462,122);
    probe.width=probe.height=0;
   }else{
    const rawIcon=await getSpotlightIcon();const icon=rawIcon?await transparentSpotlightLogo(rawIcon).catch(()=>null):null;
    if(icon){fit(ctx,icon,324,59,86,86);shadowText("STREAM",565,82,40,305);shadowText("MONITOR",565,125,40,305,"#55b8ff");}
    else{shadowText("STREAM MONITOR",540,103,45,650);}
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
   if(!img){line(341);shadowText(league,540,369,33,950);}
   if(img){
    // Preserve the original photo, trim transparent padding, enlarge the body and fade only the lower edge.
    const trim=document.createElement("canvas");const scale=Math.min(1,1800/Math.max(img.naturalWidth,img.naturalHeight));trim.width=Math.max(1,Math.round(img.naturalWidth*scale));trim.height=Math.max(1,Math.round(img.naturalHeight*scale));
    const tc=trim.getContext("2d",{willReadFrequently:true});if(!tc)throw Error("Canvas indisponível.");
    tc.drawImage(img,0,0,trim.width,trim.height);const rgba=tc.getImageData(0,0,trim.width,trim.height).data;
    let l=trim.width,t=trim.height,r=0,b=0;for(let y=0;y<trim.height;y++)for(let x=0;x<trim.width;x++)if(rgba[(y*trim.width+x)*4+3]>32){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);}
    if(r<=l||b<=t)throw Error("Recorte vazio.");
    const w=r-l+1,h=b-t+1,layer=document.createElement("canvas");layer.width=1080;layer.height=1440;const lc=layer.getContext("2d");if(!lc)throw Error("Canvas indisponível.");
    const k=Math.min(1000/w,640/h)*zoom, dw=w*k,dh=h*k;
    lc.save();lc.beginPath();lc.rect(0,344,1080,686);lc.clip();lc.shadowColor="#0009";lc.shadowBlur=12;lc.shadowOffsetY=5;
    lc.drawImage(trim,l,t,w,h,(1080-dw)/2+offset,388,dw,dh);lc.restore();
    lc.globalCompositeOperation="destination-in";const fade=lc.createLinearGradient(0,735,0,920);fade.addColorStop(0,"rgba(0,0,0,1)");fade.addColorStop(1,"rgba(0,0,0,0)");lc.fillStyle=fade;lc.fillRect(0,0,1080,1440);
    ctx.drawImage(layer,0,0);layer.width=layer.height=trim.width=trim.height=0;
   }else{
    // No extra halos or circular effects: just official crests and restrained nameplates.
    crest(home,65,408,440,307);crest(away,575,408,440,307);
    if(!home)shadowText(homeName,285,552,46,390);
    if(!away)shadowText(awayName,795,552,46,390);
    ctx.save();ctx.font="italic 900 72px Arial, sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle="#fff";ctx.shadowColor="#000";ctx.shadowBlur=8;ctx.fillText("VS",540,558,115);ctx.restore();
    namePlate(homeName,285,728);namePlate(awayName,795,728);line(804);
   }
   if(img){
    if(headline.trim())shadowText(headline.trim().toUpperCase(),540,362,38,910);
    const fade=ctx.createLinearGradient(0,745,0,862);fade.addColorStop(0,"#080a1300");fade.addColorStop(1,"#080a13ef");ctx.fillStyle=fade;ctx.fillRect(0,745,1080,117);
    crest(home,63,762,98,83);crest(away,919,762,98,83);
    shadowText(league,540,773,26,750);
    shadowText(homeName+"  ×  "+awayName,540,821,43,740);
    ribbon(854);drawChannels(1012);
   }else{
    ribbon(821);drawChannels(984);
   }
   // The background already has the service logos and WhatsApp icon. Only add the number in the blank right-hand slot.
   if(contact){ctx.save();ctx.shadowColor="#000";ctx.shadowBlur=5;write(formatBrazilianWhatsApp(contact)||contact,800,1320,51,410,"#fff");ctx.restore();}
   const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("Não foi possível gerar PNG.")),"image/png"));
   return blob;
  }finally{canvas.width=canvas.height=0;}
 }
 async function generate(){
  if(!match)throw Error("Escolha um confronto.");
  if(mode==="player"&&(!photo||!rights||!bodyConfirmed))throw Error("Confirme a foto de corpo ou meio corpo e os direitos de uso.");
  const blob=await renderPoster(match,mode,photo,team,headline);
  setPreview(URL.createObjectURL(blob));
 }
 function approveForDay(){
  if(!photo||!rights||!bodyConfirmed||!team||!player) return;
  setApproved(v=>({...v,[teamKey(team)]:{src:photo,name:player,team}}));
  setError("");setAutoStatus("Foto autorizada para a galeria desta data.");
 }
 const featuredKey=JSON.stringify(featured.map(m=>[m.id,m.home,m.away,m.time,m.league,m.broadcasts,m.status,m.homeBadge,m.awayBadge,Boolean(crestImages[m.homeBadge]),Boolean(crestImages[m.awayBadge])]));
 useEffect(()=>{
  if(loadingBackground||!background){setGallery([]);setAutoStatus(loadingBackground?"Carregando fundo oficial…":"Fundo oficial indisponível. Atualize a galeria.");return;}
  let cancelled=false;const urls:string[]=[];
  setGallery([]);setAutoStatus(featured.length?"Preparando automaticamente "+featured.length+" confrontos…":"Nenhum confronto disponível para esta data.");
  void (async()=>{
   for(const m of featured){
    if(cancelled)break;
    const p=approved[teamKey(m.home)]||approved[teamKey(m.away)];
    try{
     const chosen=mode==="player"&&p?"player":"crests";
     const blob=await renderPoster(m,chosen,p?.src||"",p?.team||m.home,"",1);
     if(cancelled)break;const url=URL.createObjectURL(blob);urls.push(url);
     const notice=mode==="player"&&!p?"Sem foto de corpo autorizada — versão com escudos":!crestImages[m.homeBadge]||!crestImages[m.awayBadge]?"Escudo indisponível: exibindo nomes quando necessário":"";
     setGallery(g=>[...g,{id:m.id,title:m.home+" × "+m.away,url,withPlayer:chosen==="player",notice}]);
    }catch{if(!cancelled)setAutoStatus("Uma arte não pôde ser gerada; as demais continuam.");}
   }
   if(!cancelled)setAutoStatus("Destaques de "+day.split("-").reverse().join("/")+" · "+featured.length+" jogos selecionados.");
  })();
  return ()=>{cancelled=true;urls.forEach(u=>URL.revokeObjectURL(u));};
 // The signature includes match metadata and available crest flags, avoiding repeat rendering on unrelated refreshes.
 },[day,featuredKey,theme,mode,background,loadingBackground,logo,contact,brandName,approved,galleryRefresh]);
 async function downloadFeatured(id:string){
  const m=featured.find(v=>v.id===id);if(!m)return;
  const p=approved[teamKey(m.home)]||approved[teamKey(m.away)];const chosen=mode==="player"&&p?"player":"crests";
  const blob=await renderPoster(m,chosen,p?.src||"",p?.team||m.home,"",2);
  const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="stream-monitor-destaque-"+day+"-"+teamKey(m.home)+"-"+theme+".png";a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 return <Card className="space-y-4 border-violet-500/40 p-4">
  <div><p className="text-xs font-bold uppercase tracking-wide text-violet-400">Somente administrador · experimental</p><h2 className="text-lg font-bold">Destaques do Dia — Galeria Automática</h2><p className="text-xs text-muted-foreground">Um confronto, foto real em destaque, cores e identidade da revenda. Confirme o atleta e os direitos da foto antes de gerar. Fotos sem transparência são processadas pela IA da Cloudflare.</p></div>
  <div className="grid grid-cols-2 gap-2"><Button variant={mode==="player"?"default":"outline"} disabled={busy} onClick={()=>chooseMode("player")}>Com jogador</Button><Button variant={mode==="crests"?"default":"outline"} disabled={busy} onClick={()=>chooseMode("crests")}>Só escudos</Button></div>
  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{(Object.keys(THEMES) as Theme[]).map(t=><button key={t} type="button" disabled={busy} onClick={()=>chooseTheme(t)} aria-pressed={theme===t} className="rounded-lg border p-2 text-xs font-bold" style={{borderColor:THEMES[t].color,background:theme===t?THEMES[t].color+"35":undefined}}>{THEMES[t].label}</button>)}</div>
  <section className="space-y-3 rounded-xl border border-violet-500/30 p-3"><div className="flex items-center justify-between gap-2"><strong>Artes prontas do dia</strong><Button size="sm" variant="outline" disabled={busy} onClick={()=>setGalleryRefresh(v=>v+1)}>Atualizar</Button></div><p className="text-xs text-muted-foreground">{autoStatus}</p>{!background&&!loadingBackground&&<p className="text-xs text-amber-400">Fundo oficial ainda indisponível. Atualize a galeria.</p>}{mode==="player"&&<p className="text-xs text-muted-foreground">Fotos aprovadas nesta data entram automaticamente. Sem foto autorizada, a partida usa escudos.</p>}<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{gallery.map(a=><div key={a.id} className="min-w-0 space-y-2 rounded-lg border p-2"><img src={a.url} alt={a.title} className="w-full rounded-md"/><p className="text-xs font-bold">{a.title}</p>{mode==="player"&&<Button size="sm" variant="outline" className="w-full" disabled={busy} onClick={()=>{setFixture(a.id);setSide("home");setError("");}}>Escolher atleta</Button>}{a.notice&&<p className="text-xs text-muted-foreground">{a.notice}</p>}<Button size="sm" className="w-full" disabled={busy} onClick={()=>void run(()=>downloadFeatured(a.id))}>Baixar PNG</Button></div>)}</div></section>
  <details className="space-y-2"><summary className="cursor-pointer text-sm font-semibold">Fundos originais · configuração opcional</summary>
  <label className="block rounded-lg border border-violet-500/40 p-3 text-sm font-semibold">Importar pacote oficial com os 4 fundos (uma única vez)<input type="file" accept=".json,application/json" disabled={busy} className="mt-2 block w-full text-xs" onChange={e=>{const file=e.target.files?.[0];if(file)void run(()=>importBackgroundPack(file));e.target.value="";}}/></label>
  {importStatus&&<p role="status" className="text-xs text-emerald-400">{importStatus}</p>}
  <label className="block text-xs text-muted-foreground">{loadingBackground?"Consultando fundo…":background?"Fundo oficial salvo no R2":"Fundo oficial ainda não carregado: "+THEMES[theme].label+"."}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} className="mt-2 block w-full" onChange={e=>{const file=e.target.files?.[0];if(file)void run(()=>saveBackground(file,theme));}}/></label>
  {background&&<details><summary className="cursor-pointer text-xs">Visualizar fundo escolhido</summary><img src={background} className="mx-auto mt-2 w-28 rounded-md" alt="Fundo oficial"/></details>}
  </details>
  <p className="text-xs font-semibold">Ajustar uma arte individual (opcional)</p>
  <p className="text-xs text-muted-foreground">Sugestões da rodada: competições principais primeiro. Você pode selecionar qualquer partida.</p>
  <label className="block text-sm">Confronto<select className="mt-1 block w-full rounded-lg border bg-background p-2" value={match?.id??""} disabled={busy} onChange={e=>setFixture(e.target.value)}>{!matches.length&&<option value="">Sem jogos disponíveis</option>}{ordered.map(m=><option key={m.id} value={m.id}>{m.home} x {m.away} · {m.time}</option>)}</select></label>
  {mode==="player"&&<>
  <label className="block text-sm">Time em destaque<select className="mt-1 block w-full rounded-lg border bg-background p-2" value={side} disabled={busy} onChange={e=>setSide(e.target.value as "home"|"away")}><option value="home">{match?.home||"Mandante"}</option><option value="away">{match?.away||"Visitante"}</option></select></label>
  <label className="block text-sm">Chamada (opcional, exemplo: CABULOSO)<input className="mt-1 block w-full rounded-lg border bg-background p-2" maxLength={45} value={headline} onChange={e=>setHeadline(e.target.value)} placeholder={team}/></label>
  <div className="flex flex-wrap gap-2"><input className="min-w-0 flex-1 rounded-lg border bg-background p-2 text-sm" placeholder="Nome real do jogador" value={query} onChange={e=>setQuery(e.target.value)} maxLength={70}/><Button disabled={busy||query.trim().length<2||!match} onClick={()=>void run(async()=>{const r=await searchPlayers({data:{query:query.trim(),team,cutoutOnly:true}});setPlayers(r.players);if(!r.players.length)setError("Nenhum recorte deste atleta no clube foi encontrado. Tente o nome completo ou envie foto de corpo/meio corpo autorizada.");})}>Buscar jogador</Button></div>
  <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={rights} onChange={e=>setRights(e.target.checked)}/><span>Confirmei que o atleta pertence ao time escolhido e tenho autorização de uso da fotografia.</span></label>
  {rosterStatus&&<p className="text-xs text-muted-foreground">{rosterStatus}</p>}
  {(players.length?players:suggested[team]||[]).length>0&&<div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{(players.length?players:suggested[team]||[]).map((p,i)=><Button key={p.id+"-"+i} variant="outline" className="h-auto min-h-12 whitespace-normal" disabled={busy||!rights||!p.image} onClick={()=>void run(async()=>{const r=await fetchPhoto({data:{url:p.image,rightsConfirmed:true}});if(r.error||!r.dataUrl)throw Error(r.error||"Foto indisponível.");await acceptPhoto(r.dataUrl,p.name);})}><span className="flex flex-col"><strong>{p.name}</strong><span className="text-xs text-muted-foreground">{p.team||"Clube não informado — conferir"}</span></span></Button>)}</div>}
  <label className="block text-sm">Ou envie uma foto autorizada (a IA recorta automaticamente)<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy||!rights} className="mt-1 block w-full text-xs" onChange={e=>{const f=e.target.files?.[0];if(!f)return;void run(async()=>{if(!["image/png","image/jpeg","image/webp"].includes(f.type)||f.size>5*1024*1024)throw Error("Use PNG, JPG ou WebP de até 5 MB.");const src=await new Promise<string>((res,rej)=>{const reader=new FileReader();reader.onload=()=>res(String(reader.result));reader.onerror=()=>rej(Error("Falha na leitura."));reader.readAsDataURL(f);});await acceptPhoto(src,query.trim()||"Foto enviada");});}}/></label>
  {cutoutStatus&&<p role="status" className="text-xs text-muted-foreground">{cutoutStatus}</p>}
  {photo&&<div className="flex items-center gap-3"><div className="h-36 w-36 shrink-0 overflow-hidden rounded-lg border" style={{backgroundColor:"#fff",backgroundImage:"conic-gradient(#cbd5e1 25%, #fff 0 50%, #cbd5e1 0 75%, #fff 0)",backgroundSize:"20px 20px"}}><img src={photo} alt="Foto recortada sobre fundo quadriculado" className="h-full w-full object-contain"/></div><span className="text-sm">{player}</span></div>}
  {originalPhoto&&<Button type="button" variant="outline" disabled={busy||!rights} onClick={()=>void run(()=>acceptPhoto(originalPhoto,player,true))}>Remover fundo novamente</Button>}
  {photo&&<><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={bodyConfirmed} onChange={e=>setBodyConfirmed(e.target.checked)}/>A foto mostra o atleta com camisa e corpo visíveis, não apenas o rosto.</label><label className="block text-xs">Zoom do jogador<input type="range" min="0.8" max="1.6" step="0.05" value={zoom} onChange={e=>setZoom(Number(e.target.value))} className="block w-full"/></label><label className="block text-xs">Posição horizontal<input type="range" min="-200" max="200" step="10" value={offset} onChange={e=>setOffset(Number(e.target.value))} className="block w-full"/></label></>}
  {photo&&<Button variant="outline" disabled={busy||!rights||!bodyConfirmed} onClick={approveForDay}>Autorizar foto para os destaques do dia</Button>}
  <p className="text-xs text-muted-foreground">Busca experimental de recortes: TheSportsDB. Confirme a imagem e os direitos de uso.</p></>}

  {mode==="crests"&&match&&(!crestImages[match.homeBadge]||!crestImages[match.awayBadge])&&<p className="text-xs text-muted-foreground">Aguardando os escudos oficiais. Se não carregarem, atualize os jogos.</p>}

  {error&&<p role="alert" className="text-sm text-amber-400">{error}</p>}
  <Button disabled={busy||!match||!background||(mode==="player"&&(!photo||!rights||!bodyConfirmed))} onClick={()=>void run(generate)}>{busy?"Processando…":"Gerar arte de teste"}</Button>
  {preview&&(mode==="crests"||rights&&bodyConfirmed)&&<div className="space-y-2"><img src={preview} alt="Arte Craque do Dia" className="mx-auto max-w-full rounded-lg sm:max-w-md"/><a href={preview} download={"stream-monitor-craque-"+day+".png"} className="inline-block rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground">Baixar PNG · 2160 × 2880</a></div>}
 </Card>;
}
