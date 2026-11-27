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
function fallbackBackground(ctx:CanvasRenderingContext2D,theme:Theme){
 const color=THEMES[theme].color;
 const bg=ctx.createLinearGradient(0,0,1080,1440);bg.addColorStop(0,"#04050b");bg.addColorStop(.55,theme==="black"?"#191919":color+"48");bg.addColorStop(1,"#030308");ctx.fillStyle="#07080e";ctx.fillRect(0,0,1080,1440);ctx.fillStyle=bg;ctx.fillRect(0,0,1080,1440);
 const glow=ctx.createRadialGradient(540,640,30,540,640,850);glow.addColorStop(0,color+"48");glow.addColorStop(1,color+"00");ctx.fillStyle=glow;ctx.fillRect(0,0,1080,1440);
 for(let j=0;j<4;j++){ctx.save();ctx.strokeStyle=color;ctx.globalAlpha=.25+j*.13;ctx.shadowColor=color;ctx.shadowBlur=26;ctx.lineWidth=3+j*2;ctx.beginPath();ctx.moveTo(-100,790+j*48);ctx.bezierCurveTo(250,210+j*75,770,520+j*45,1200,310+j*150);ctx.stroke();ctx.restore();}
 ctx.save();ctx.strokeStyle=color;ctx.globalAlpha=.25;ctx.lineWidth=3;for(let i=0;i<5;i++){ctx.strokeRect(60+i*225,-80,185,360+i%2*65);}ctx.restore();
 ctx.fillStyle="#080b12";ctx.strokeStyle=color;ctx.lineWidth=3;ctx.beginPath();ctx.roundRect(34,1240,1012,125,22);ctx.fill();ctx.stroke();
 ctx.font="900 30px Arial";ctx.fillStyle="#fff";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText("ASSINE AGORA PELO",260,1282);ctx.fillStyle=color;ctx.font="900 37px Arial";ctx.fillText("WHATSAPP",260,1324);
 ctx.strokeStyle="#fff8";ctx.beginPath();ctx.moveTo(455,1262);ctx.lineTo(455,1343);ctx.stroke();
}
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
function fit(ctx:CanvasRenderingContext2D,img:HTMLImageElement,x:number,y:number,w:number,h:number){
 const scale=Math.min(w/img.naturalWidth,h/img.naturalHeight);
 const iw=img.naturalWidth*scale,ih=img.naturalHeight*scale;
 ctx.drawImage(img,x+(w-iw)/2,y+(h-ih),iw,ih);
}
async function hasAlpha(img:HTMLImageElement){
 const c=document.createElement("canvas");c.width=c.height=80;
 const ctx=c.getContext("2d");if(!ctx)return false;
 ctx.drawImage(img,0,0,80,80);
 const p=ctx.getImageData(0,0,80,80).data;
 let transparent=0;for(let i=3;i<p.length;i+=4)if(p[i]<60)transparent++;
 return transparent>80;
}
export function FootballPlayerSpotlightLab({matches,day,logo,contact,brandName,crestImages}:Props){
 const searchPlayers=useServerFn(getVitrineFootballPlayers),fetchPhoto=useServerFn(getVitrineFootballImage),lookupRoster=useServerFn(getVitrineSpotlightRoster);
 const [fixture,setFixture]=useState(""),[side,setSide]=useState<"home"|"away">("home");
 const [query,setQuery]=useState(""),[players,setPlayers]=useState<FootballPlayer[]>([]);
 const [photo,setPhoto]=useState(""),[player,setPlayer]=useState(""),[headline,setHeadline]=useState("");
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
 },[theme]);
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
 useEffect(()=>{setPhoto("");setPlayer("");setPlayers([]);setQuery("");setHeadline("");setRights(false);setBodyConfirmed(false);setPreview("");setError("");},[match?.id,side,day]);
 useEffect(()=>{setPreview("");},[photo,headline,theme,mode,background,logo,contact,brandName,rights,bodyConfirmed,zoom,offset]);
 useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview);},[preview]);
 async function run(task:()=>Promise<void>){setError("");setBusy(true);try{await task();}catch(e){setError(e instanceof Error?e.message:"Falha na operação.");}finally{setBusy(false);}}
 async function acceptPhoto(src:string,name:string){
  const img=await decode(src);
  if(img.naturalWidth*img.naturalHeight>16000000)throw Error("Imagem muito grande.");
  let prepared=src;
  if(!await hasAlpha(img)){
   const c=document.createElement("canvas"),scale=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight));c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));
   const cx=c.getContext("2d");if(!cx)throw Error("Canvas indisponível.");
   cx.drawImage(img,0,0,c.width,c.height);const input=c.toDataURL("image/jpeg",.88);c.width=c.height=0;
   const {data:{session},error}=await supabase.auth.getSession();const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
   if(error||!session?.access_token||!key)throw Error("Sessão indisponível. Entre novamente.");
   const res=await fetch("https://streammonitor-spotlight-cutout-lab.victorsampaio133.workers.dev/",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+session.access_token,apikey:key},body:JSON.stringify({image:input,rightsConfirmed:true}),signal:AbortSignal.timeout(120000)});
   if(!res.ok){const info=await res.json().catch(()=>null);throw Error(info?.error||"Falha ao recortar a foto pela IA.");}
   const blob=await res.blob();prepared=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(Error("Falha na leitura do recorte."));reader.readAsDataURL(blob);});
   if(!await hasAlpha(await decode(prepared)))throw Error("A IA não devolveu fundo transparente. Tente outra foto.");
  }
  setPhoto(prepared);setPlayer(name);setBodyConfirmed(false);setPreview("");
 }
 async function renderPoster(match:FootballMatch,mode:"player"|"crests",photo:string,team:string,headline:string,scale=2){
  const bg=background?await decode(background).catch(()=>null):null;
  const img=mode==="player"&&photo?await decode(photo):null;
  const brand=logo?await decode(logo).catch(()=>null):null;
  const loadCrest=async(url:string)=>crestImages[url]?decode(crestImages[url]).catch(()=>null):null;
  const [home,away]=await Promise.all([loadCrest(match.homeBadge),loadCrest(match.awayBadge)]);
  // Use the real team names while an official crest is unavailable; never invent an emblem.
  if(document.fonts?.ready)await document.fonts.ready;
  const canvas=document.createElement("canvas");canvas.width=1080*scale;canvas.height=1440*scale;
  const ctx=canvas.getContext("2d",{alpha:false});if(!ctx)throw Error("Canvas indisponível.");
  try{
   ctx.scale(scale,scale);if(bg)ctx.drawImage(bg,0,0,1080,1440);else fallbackBackground(ctx,theme);
   const color=THEMES[theme].color;
   const write=(v:string,x:number,y:number,size:number,max:number,fill="#fff",weight=900)=>{
    ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle=fill;
    do{ctx.font=weight+" "+size+"px Arial, sans-serif";if(ctx.measureText(v).width<=max)break;size--;}while(size>16);
    ctx.fillText(v,x,y,max);
   };
   if(brand)fit(ctx,brand,360,38,360,100);else write(brandName,540,88,35,940);
   const title=mode==="crests"?"DESTAQUE DA RODADA":(headline.trim()||footballTeamNamePtBR(team)).toUpperCase()+"!";
   ctx.save();ctx.shadowColor="#000";ctx.shadowBlur=15;
   if(mode==="player")write(day===new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Fortaleza",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date())?"HOJE É DIA DE":"DIA DE JOGO",540,195,61,1000);
   write(title,540,mode==="player"?292:220,mode==="player"?106:76,1000,color);ctx.restore();
   if(img){
    // Preserve the original photo, trim transparent padding, enlarge the body and fade only the lower edge.
    const trim=document.createElement("canvas");const scale=Math.min(1,1800/Math.max(img.naturalWidth,img.naturalHeight));trim.width=Math.max(1,Math.round(img.naturalWidth*scale));trim.height=Math.max(1,Math.round(img.naturalHeight*scale));
    const tc=trim.getContext("2d",{willReadFrequently:true});if(!tc)throw Error("Canvas indisponível.");
    tc.drawImage(img,0,0,trim.width,trim.height);const rgba=tc.getImageData(0,0,trim.width,trim.height).data;
    let l=trim.width,t=trim.height,r=0,b=0;for(let y=0;y<trim.height;y++)for(let x=0;x<trim.width;x++)if(rgba[(y*trim.width+x)*4+3]>32){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);}
    if(r<=l||b<=t)throw Error("Recorte vazio.");
    const w=r-l+1,h=b-t+1,layer=document.createElement("canvas");layer.width=1080;layer.height=1440;const lc=layer.getContext("2d");if(!lc)throw Error("Canvas indisponível.");
    const k=Math.min(1000/w,810/h)*zoom, dw=w*k,dh=h*k;
    lc.save();lc.beginPath();lc.rect(0,300,1080,730);lc.clip();lc.shadowColor="#0009";lc.shadowBlur=28;lc.shadowOffsetY=12;
    lc.drawImage(trim,l,t,w,h,(1080-dw)/2+offset,325,dw,dh);lc.restore();
    lc.globalCompositeOperation="destination-in";const fade=lc.createLinearGradient(0,815,0,1030);fade.addColorStop(0,"rgba(0,0,0,1)");fade.addColorStop(1,"rgba(0,0,0,0)");lc.fillStyle=fade;lc.fillRect(0,0,1080,1440);
    ctx.drawImage(layer,0,0);layer.width=layer.height=trim.width=trim.height=0;
   }else{
    ctx.save();ctx.shadowColor=color;ctx.shadowBlur=24;ctx.fillStyle="#030915ce";ctx.strokeStyle=color;ctx.lineWidth=3;ctx.beginPath();ctx.roundRect(50,342,980,490,40);ctx.fill();ctx.stroke();ctx.restore();
    if(home)fit(ctx,home,100,392,330,300);else write(footballTeamNamePtBR(match.home).toUpperCase(),265,525,52,340);if(away)fit(ctx,away,650,392,330,300);else write(footballTeamNamePtBR(match.away).toUpperCase(),815,525,52,340);write("×",540,540,100,170,color);
    write(footballTeamNamePtBR(match.home).toUpperCase(),265,745,37,405);write(footballTeamNamePtBR(match.away).toUpperCase(),815,745,37,405);
   }
   const top=mode==="player"?935:880;
   ctx.save();ctx.fillStyle="#020610df";ctx.strokeStyle=color;ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(54,top,972,1120-top,22);ctx.fill();ctx.stroke();ctx.restore();
   if(mode==="player"&&home&&away){fit(ctx,home,70,top+45,75,75);fit(ctx,away,935,top+45,75,75);}
   write(match.league.toUpperCase(),540,top+28,25,860,"#e3e9f3",700);
   write(footballTeamNamePtBR(match.home).toUpperCase()+"  ×  "+footballTeamNamePtBR(match.away).toUpperCase(),540,top+67,41,mode==="player"?780:900);
   write(day.split("-").reverse().join("/")+"  •  "+(match.time||"Horário a confirmar"),540,top+110,30,850,"#e3e9f3",800);
   write(match.broadcasts?.slice(0,3).join("  •  ")||"Sem transmissão informada",540,top+150,28,880,"#fff",700);
   // The background already has the service logos and WhatsApp icon. Only add the number in the blank right-hand slot.
   if(contact){ctx.save();ctx.shadowColor="#000";ctx.shadowBlur=5;write(formatBrazilianWhatsApp(contact)||contact,bg?800:760,bg?1320:1303,48,bg?410:520,"#fff");ctx.restore();}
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
  if(loadingBackground)return;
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
  <div className="grid grid-cols-4 gap-2">{(Object.keys(THEMES) as Theme[]).map(t=><button key={t} type="button" disabled={busy} onClick={()=>chooseTheme(t)} aria-pressed={theme===t} className="rounded-lg border p-2 text-xs font-bold" style={{borderColor:THEMES[t].color,background:theme===t?THEMES[t].color+"35":undefined}}>{THEMES[t].label}</button>)}</div>
  <section className="space-y-3 rounded-xl border border-violet-500/30 p-3"><div className="flex items-center justify-between gap-2"><strong>Artes prontas do dia</strong><Button size="sm" variant="outline" disabled={busy} onClick={()=>setGalleryRefresh(v=>v+1)}>Atualizar</Button></div><p className="text-xs text-muted-foreground">{autoStatus}</p>{!background&&!loadingBackground&&<p className="text-xs text-amber-400">Fundo alternativo automático em uso. Importe os fundos originais abaixo quando desejar.</p>}{mode==="player"&&<p className="text-xs text-muted-foreground">Fotos aprovadas nesta data entram automaticamente. Sem foto autorizada, a partida usa escudos.</p>}<div className="grid grid-cols-2 gap-3">{gallery.map(a=><div key={a.id} className="min-w-0 space-y-2 rounded-lg border p-2"><img src={a.url} alt={a.title} className="w-full rounded-md"/><p className="text-xs font-bold">{a.title}</p>{mode==="player"&&<Button size="sm" variant="outline" className="w-full" disabled={busy} onClick={()=>{setFixture(a.id);setSide("home");setError("");}}>Escolher atleta</Button>}{a.notice&&<p className="text-xs text-muted-foreground">{a.notice}</p>}<Button size="sm" className="w-full" disabled={busy} onClick={()=>void run(()=>downloadFeatured(a.id))}>Baixar PNG</Button></div>)}</div></section>
  <details className="space-y-2"><summary className="cursor-pointer text-sm font-semibold">Fundos originais · configuração opcional</summary>
  <label className="block rounded-lg border border-violet-500/40 p-3 text-sm font-semibold">Importar pacote oficial com os 4 fundos (uma única vez)<input type="file" accept=".json,application/json" disabled={busy} className="mt-2 block w-full text-xs" onChange={e=>{const file=e.target.files?.[0];if(file)void run(()=>importBackgroundPack(file));e.target.value="";}}/></label>
  {importStatus&&<p role="status" className="text-xs text-emerald-400">{importStatus}</p>}
  <label className="block text-xs text-muted-foreground">{loadingBackground?"Consultando fundo…":background?"Fundo oficial salvo no R2":"Fundo alternativo disponível. Você pode cadastrar o original "+THEMES[theme].label.toLowerCase()+"."}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} className="mt-2 block w-full" onChange={e=>{const file=e.target.files?.[0];if(file)void run(()=>saveBackground(file,theme));}}/></label>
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
  {photo&&<div className="flex items-center gap-3"><img src={photo} alt="Foto recortada selecionada" className="h-24 w-24 object-contain"/><span className="text-sm">{player}</span></div>}
  {photo&&<><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={bodyConfirmed} onChange={e=>setBodyConfirmed(e.target.checked)}/>A foto mostra o atleta com camisa e corpo visíveis, não apenas o rosto.</label><label className="block text-xs">Zoom do jogador<input type="range" min="0.8" max="1.6" step="0.05" value={zoom} onChange={e=>setZoom(Number(e.target.value))} className="block w-full"/></label><label className="block text-xs">Posição horizontal<input type="range" min="-200" max="200" step="10" value={offset} onChange={e=>setOffset(Number(e.target.value))} className="block w-full"/></label></>}
  {photo&&<Button variant="outline" disabled={busy||!rights||!bodyConfirmed} onClick={approveForDay}>Autorizar foto para os destaques do dia</Button>}
  <p className="text-xs text-muted-foreground">Busca experimental de recortes: TheSportsDB. Confirme a imagem e os direitos de uso.</p></>}

  {mode==="crests"&&match&&(!crestImages[match.homeBadge]||!crestImages[match.awayBadge])&&<p className="text-xs text-muted-foreground">Aguardando os escudos oficiais. Se não carregarem, atualize os jogos.</p>}

  {error&&<p role="alert" className="text-sm text-amber-400">{error}</p>}
  <Button disabled={busy||!match||(mode==="player"&&(!photo||!rights||!bodyConfirmed))} onClick={()=>void run(generate)}>{busy?"Processando…":"Gerar arte de teste"}</Button>
  {preview&&(mode==="crests"||rights&&bodyConfirmed)&&<div className="space-y-2"><img src={preview} alt="Arte Craque do Dia" className="mx-auto max-w-full rounded-lg sm:max-w-md"/><a href={preview} download={"stream-monitor-craque-"+day+".png"} className="inline-block rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground">Baixar PNG · 2160 × 2880</a></div>}
 </Card>;
}
