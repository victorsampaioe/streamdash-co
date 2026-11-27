import {useEffect,useState} from "react";
import {useServerFn} from "@tanstack/react-start";
import {Button} from "@/components/ui/button";
import {Card} from "@/components/ui/card";
import {supabase} from "@/integrations/supabase/client";
import {getVitrineFootballPlayers,getVitrineFootballImage,type FootballMatch,type FootballPlayer} from "@/lib/vitrine-football.functions";

type Props={matches:FootballMatch[];day:string;logo:string;contact:string;brandName:string;accent:string};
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
export function FootballPlayerSpotlightLab({matches,day,logo,contact,brandName,accent}:Props){
 const searchPlayers=useServerFn(getVitrineFootballPlayers),fetchPhoto=useServerFn(getVitrineFootballImage);
 const [fixture,setFixture]=useState(""),[side,setSide]=useState<"home"|"away">("home");
 const [query,setQuery]=useState(""),[players,setPlayers]=useState<FootballPlayer[]>([]);
 const [photo,setPhoto]=useState(""),[player,setPlayer]=useState(""),[headline,setHeadline]=useState("");
 const [rights,setRights]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[preview,setPreview]=useState("");
 const match=matches.find(m=>m.id===fixture)??matches[0];
 const team=match?.[side]??"";
 useEffect(()=>{setPhoto("");setPlayer("");setPlayers([]);setQuery("");setHeadline("");setRights(false);setPreview("");setError("");},[match?.id,side,day]);
 useEffect(()=>{setPreview("");},[photo,headline,accent,logo,contact,brandName,rights]);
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
  setPhoto(prepared);setPlayer(name);setPreview("");
 }
 async function generate(){
  if(!match||!photo||!rights)throw Error("Escolha o jogo e confirme os direitos da imagem.");
  const img=await decode(photo);
  const brand=logo?await decode(logo).catch(()=>null):null;
  if(document.fonts?.ready)await document.fonts.ready;
  const canvas=document.createElement("canvas");canvas.width=2160;canvas.height=2700;
  const ctx=canvas.getContext("2d",{alpha:false});if(!ctx)throw Error("Canvas indisponível.");
  try{
   ctx.scale(2,2);
   const color=/^#[0-9a-f]{6}$/i.test(accent)?accent:"#1264ff";
   const bg=ctx.createLinearGradient(0,0,1080,1350);bg.addColorStop(0,"#06162b");bg.addColorStop(.52,"#071b35");bg.addColorStop(1,"#020711");ctx.fillStyle=bg;ctx.fillRect(0,0,1080,1350);
   const glow=ctx.createRadialGradient(550,620,10,550,620,780);glow.addColorStop(0,color+"9a");glow.addColorStop(1,color+"00");ctx.fillStyle=glow;ctx.fillRect(0,0,1080,1350);
   ctx.save();ctx.strokeStyle=color;ctx.globalAlpha=.35;ctx.lineWidth=3;
   for(let i=0;i<9;i++){ctx.beginPath();ctx.moveTo(-160+i*160,1050);ctx.lineTo(680+i*160,220);ctx.stroke();}ctx.restore();
   const write=(v:string,x:number,y:number,size:number,max:number,fill="#fff",weight=900)=>{
    ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle=fill;
    do{ctx.font=weight+" "+size+"px Arial, sans-serif";if(ctx.measureText(v).width<=max)break;size--;}while(size>14);
    ctx.fillText(v,x,y,max);
   };
   if(brand)fit(ctx,brand,300,45,480,90);else write(brandName,540,90,35,960);
   write(day===new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Fortaleza",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date())?"HOJE É DIA DE":"DIA DE JOGO",540,190,65,1000);
   write((headline.trim()||team).toUpperCase()+"!",540,286,108,1000,color);
   ctx.save();ctx.shadowColor=color;ctx.shadowBlur=32;ctx.fillStyle="#091d37";ctx.fillRect(125,385,830,645);ctx.strokeStyle=color;ctx.lineWidth=4;ctx.strokeRect(125,385,830,645);ctx.restore();
   fit(ctx,img,65,330,950,700);
   ctx.fillStyle="#061120";ctx.fillRect(0,1030,1080,320);ctx.fillStyle=color;ctx.fillRect(0,1030,1080,5);
   write(match.league.toUpperCase(),540,1065,27,980,"#c4d6ec",700);
   write(match.home.toUpperCase()+"  ×  "+match.away.toUpperCase(),540,1113,43,990);
   write(day.split("-").reverse().join("/")+"  •  "+(match.time||"Horário a confirmar"),540,1160,30,980,"#dbeafe",800);
   write(match.broadcasts?.slice(0,3).join("  •  ")||"Sem transmissão informada",540,1205,29,980);
   ctx.fillStyle=color;ctx.fillRect(55,1240,970,70);
   write(contact?"FALE PELO WHATSAPP  •  "+contact:brandName,540,1275,31,920);
   const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("Não foi possível gerar PNG.")),"image/png"));
   setPreview(URL.createObjectURL(blob));
  }finally{canvas.width=canvas.height=0;}
 }
 return <Card className="space-y-4 border-violet-500/40 p-4">
  <div><p className="text-xs font-bold uppercase tracking-wide text-violet-400">Somente administrador · experimental</p><h2 className="text-lg font-bold">Craque do Dia — Arte de Torcida</h2><p className="text-xs text-muted-foreground">Um confronto, foto real em destaque, cores e identidade da revenda. Confirme o atleta e os direitos da foto antes de gerar. Fotos sem transparência são processadas pela IA da Cloudflare.</p></div>
  <label className="block text-sm">Confronto<select className="mt-1 block w-full rounded-lg border bg-background p-2" value={match?.id??""} disabled={busy} onChange={e=>setFixture(e.target.value)}>{!matches.length&&<option value="">Sem jogos disponíveis</option>}{matches.map(m=><option key={m.id} value={m.id}>{m.home} x {m.away} · {m.time}</option>)}</select></label>
  <label className="block text-sm">Time em destaque<select className="mt-1 block w-full rounded-lg border bg-background p-2" value={side} disabled={busy} onChange={e=>setSide(e.target.value as "home"|"away")}><option value="home">{match?.home||"Mandante"}</option><option value="away">{match?.away||"Visitante"}</option></select></label>
  <label className="block text-sm">Chamada (opcional, exemplo: CABULOSO)<input className="mt-1 block w-full rounded-lg border bg-background p-2" maxLength={45} value={headline} onChange={e=>setHeadline(e.target.value)} placeholder={team}/></label>
  <div className="flex flex-wrap gap-2"><input className="min-w-0 flex-1 rounded-lg border bg-background p-2 text-sm" placeholder="Nome real do jogador" value={query} onChange={e=>setQuery(e.target.value)} maxLength={70}/><Button disabled={busy||query.trim().length<2||!match} onClick={()=>void run(async()=>{const r=await searchPlayers({data:{query:query.trim(),team}});setPlayers(r.players);if(!r.players.length)setError("Nenhuma foto válida para este time foi encontrada. Tente o nome completo ou envie uma imagem autorizada.");})}>Buscar jogador</Button></div>
  <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={rights} onChange={e=>setRights(e.target.checked)}/><span>Confirmei que o atleta pertence ao time escolhido e tenho autorização de uso da fotografia.</span></label>
  {players.length>0&&<div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{players.map((p,i)=><Button key={p.id+"-"+i} variant="outline" className="h-auto min-h-12 whitespace-normal" disabled={busy||!rights||!p.image} onClick={()=>void run(async()=>{const r=await fetchPhoto({data:{url:p.image,rightsConfirmed:true}});if(r.error||!r.dataUrl)throw Error(r.error||"Foto indisponível.");await acceptPhoto(r.dataUrl,p.name);})}><span className="flex flex-col"><strong>{p.name}</strong><span className="text-xs text-muted-foreground">{p.team||"Clube não informado — conferir"}</span></span></Button>)}</div>}
  <label className="block text-sm">Ou envie uma foto autorizada (a IA recorta automaticamente)<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy||!rights} className="mt-1 block w-full text-xs" onChange={e=>{const f=e.target.files?.[0];if(!f)return;void run(async()=>{if(!["image/png","image/jpeg","image/webp"].includes(f.type)||f.size>5*1024*1024)throw Error("Use PNG, JPG ou WebP de até 5 MB.");const src=await new Promise<string>((res,rej)=>{const reader=new FileReader();reader.onload=()=>res(String(reader.result));reader.onerror=()=>rej(Error("Falha na leitura."));reader.readAsDataURL(f);});await acceptPhoto(src,query.trim()||"Foto enviada");});}}/></label>
  {photo&&<div className="flex items-center gap-3"><img src={photo} alt="Foto recortada selecionada" className="h-24 w-24 object-contain"/><span className="text-sm">{player}</span></div>}
  <p className="text-xs text-muted-foreground">Busca de atletas: <a href="https://sportscore.com/" rel="dofollow" className="underline">SportScore</a>. Fotos sujeitas a autorização de uso.</p>
  {error&&<p role="alert" className="text-sm text-amber-400">{error}</p>}
  <Button disabled={busy||!match||!photo||!rights} onClick={()=>void run(generate)}>{busy?"Processando…":"Gerar arte de teste"}</Button>
  {preview&&rights&&<div className="space-y-2"><img src={preview} alt="Arte Craque do Dia" className="mx-auto max-w-full rounded-lg sm:max-w-md"/><a href={preview} download={"stream-monitor-craque-"+day+".png"} className="inline-block rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground">Baixar PNG · 2160 × 2700</a></div>}
 </Card>;
}
