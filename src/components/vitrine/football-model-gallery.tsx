import {useQuery} from "@tanstack/react-query";
import {useEffect,useState} from "react";
import {Dialog,DialogContent,DialogHeader,DialogTitle} from "@/components/ui/dialog";
import {drawFootballArenaPng} from "@/lib/vitrine-football-canvas-fallback";
import {offlineFootballFlag} from "@/lib/vitrine-football-offline-flags";
import {prepareTransparentLogo} from "@/lib/vitrine-image";
import {readArenaBackground} from "@/lib/vitrine-basketball-background-client";
import {renderFootballSpotlightPoster,readFootballSpotlightDemoBackground} from "./football-player-spotlight-lab";
import type {FootballMatch} from "@/lib/vitrine-football.functions";

export type FootballModel="classic"|"grid"|"arena"|"arena-purple"|"arena-red"|"spotlight"|"cards"|"dia"|"gold"|"christmas";
const MODELS=[
 {id:"arena",name:"Modelo 3 · Arena Premium",description:"8 jogos por arte · 2 colunas.",color:"#38bdf8"},
 {id:"arena-purple",name:"Modelo 4 · Arena Roxa",description:"8 jogos por arte · 2 colunas.",color:"#d65bff"},
 {id:"arena-red",name:"Modelo 5 · Arena Vermelha",description:"8 jogos por arte · 2 colunas.",color:"#ff404c"},
 {id:"spotlight",name:"Modelo 6 · Destaque da Rodada",description:"Artes individuais · 4 cores.",color:"#a78bfa"},
 {id:"cards",name:"Modelo 7 · Cards com Jogador",description:"Até 5 jogos · craque do jogo principal.",color:"#ff404c"},
 {id:"dia",name:"Modelo 8 · Jogos do Dia",description:"Até 5 jogos · jogador em destaque.",color:"#8a2be2"},
 {id:"gold",name:"Modelo 9 · Jogos do Dia Gold",description:"Até 6 jogos · edição Gold · jogador em destaque.",color:"#f5bc38"},
 {id:"christmas",name:"Modelo 10 · Especial de Natal",description:"Até 5 jogos · edição especial de Natal.",color:"#e54b50"},
] as const;
const DEMO_POSTERS:Record<Exclude<FootballModel,"classic"|"grid">,string>={
 arena:"/examples/demo-arena-premium.jpg",
 "arena-purple":"/examples/demo-arena-roxa.jpg",
 "arena-red":"/examples/demo-arena-vermelha.jpg",
 spotlight:"/examples/demo-destaque.jpg",
 cards:"/examples/demo-cards-jogador.jpg",
 dia:"/examples/demo-jogos-do-dia.jpg",
 gold:"",
 christmas:"",
};
export const OFFICIAL_LOGO="/__l5e/assets-v1/6c2c6658-faca-42c7-9e11-89b20a23a3dd/logo-official.png";
const DEMO_DAY="2026-11-17";
// Fixed, clearly illustrative examples are independent of the live fixture feed and reseller identity.
const DEMO_TEAMS=[
 ["Brasil","br","Portugal","pt"],["Argentina","ar","França","fr"],
 ["Espanha","es","Alemanha","de"],["Itália","it","Inglaterra","gb-eng"],
 ["Uruguai","uy","Japão","jp"],["México","mx","Colômbia","co"],
 ["Bélgica","be","Suíça","ch"],["Noruega","no","Croácia","hr"],
 ["Dinamarca","dk","Suécia","se"],["Polônia","pl","Irlanda","ie"],
] as const;
const DEMO_MATCHES:FootballMatch[]=DEMO_TEAMS.map(([home,h,away,a],i)=>({
 id:"demo-"+i,home,away,homeId:h,awayId:a,homeBadge:offlineFootballFlag(h),awayBadge:offlineFootballFlag(a),
 league:"Amistoso • Exemplo",time:String(10+i).padStart(2,"0")+":00",day:DEMO_DAY,iso:"",
 broadcasts:i%2?["Canal 1"]:["Canal 1","Canal 2"],
}));
export function readDataUrl(blob:Blob):Promise<string>{
 return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(Error("Imagem indisponível."));reader.readAsDataURL(blob);});
}
export async function officialLogo():Promise<string>{
 const res=await fetch(OFFICIAL_LOGO,{signal:AbortSignal.timeout(8000)});
 if(!res.ok||!res.headers.get("content-type")?.startsWith("image/"))throw Error("Logo oficial indisponível.");
 return prepareTransparentLogo(await readDataUrl(await res.blob()),true,true);
}
// Render the same official mark as an actual alpha PNG, without the original dark matte.
export function OfficialBrandMark({className="h-12 w-12"}:{className?:string}){
 const logo=useQuery({queryKey:["official-brand-alpha-v2"],queryFn:async()=>{
  const res=await fetch(OFFICIAL_LOGO,{signal:AbortSignal.timeout(8000)});
  if(!res.ok||!res.headers.get("content-type")?.startsWith("image/"))throw Error("Logo indisponível");
  const src=await readDataUrl(await res.blob()),img=new Image();
  img.src=src;await img.decode();
  const scale=Math.min(1,400/Math.max(img.naturalWidth,img.naturalHeight));
  const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
  const ctx=canvas.getContext("2d",{willReadFrequently:true});if(!ctx)throw Error("Canvas indisponível");
  ctx.drawImage(img,0,0,canvas.width,canvas.height);
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height),p=pixels.data;
  let left=canvas.width,top=canvas.height,right=-1,bottom=-1;
  for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
   const i=(y*canvas.width+x)*4,max=Math.max(p[i],p[i+1],p[i+2]),min=Math.min(p[i],p[i+1],p[i+2]);
   if(max<45||(max<75&&max-min<32))p[i+3]=0;
   if(p[i+3]>30){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
  }
  if(right<left||bottom<top)throw Error("Logo vazia");
  ctx.putImageData(pixels,0,0);
  const out=document.createElement("canvas");out.width=right-left+1;out.height=bottom-top+1;
  const oc=out.getContext("2d");if(!oc)throw Error("Canvas indisponível");
  oc.drawImage(canvas,left,top,out.width,out.height,0,0,out.width,out.height);
  return out.toDataURL("image/png");
 },staleTime:Infinity,gcTime:600000,retry:1});
 return logo.data?<img src={logo.data} alt="Stream Monitor" className={className+" object-contain"}/>:<span className={className+" inline-flex items-center justify-center text-sm font-black text-cyan-400"} aria-label="Stream Monitor">SM</span>;
}
type Gallery=Partial<Record<FootballModel,string>>;
async function renderExamples(ids:FootballModel[],logo:string,background="",spotlightBackground="",signal?:AbortSignal):Promise<Gallery>{
 const result:Gallery={};
 for(const id of ids){
  if(signal?.aborted)break;
  try{
   const data={matches:DEMO_MATCHES,day:DEMO_DAY,accent:"#146df2",logo,contact:"",name:"Stream Monitor",filename:"exemplo-"+id+".png"};
   let image:Blob;
   if(id==="spotlight")image=await renderFootballSpotlightPoster(DEMO_MATCHES[0],{background:spotlightBackground,theme:"blue",day:DEMO_DAY,logo,contact:"",crestImages:Object.fromEntries(DEMO_MATCHES.flatMap(m=>[[m.homeBadge,m.homeBadge],[m.awayBadge,m.awayBadge]]))},0.5);
   else image=await drawFootballArenaPng({...data,matches:DEMO_MATCHES.slice(0,8),basketballBackground:background,arenaTheme:id==="arena-purple"?"purple":id==="arena-red"?"red":"blue"},true);
   result[id]=await readDataUrl(image);
  }catch{/* Other models remain available if one asset cannot load. */}
 }
 return result;
}
export function FootballModelGallery({value,onChange,readOnly=false,hidden=[],allowGold=false,allowChristmas=false}:{value:FootballModel;onChange:(id:FootballModel)=>void;readOnly?:boolean;hidden?:FootballModel[];allowGold?:boolean;allowChristmas?:boolean}){
 const logo=useQuery({queryKey:["football-demo-official-logo-v1"],queryFn:officialLogo,staleTime:Infinity,gcTime:600000,retry:1});
 // Shares the existing authenticated official-background query with the selected Arena.
 const arena=useQuery({queryKey:["arena-official-background-v3","football-arena"],queryFn:()=>readArenaBackground("football-arena"),enabled:!readOnly,staleTime:60000,retry:1});
 const spotlight=useQuery({queryKey:["football-demo-spotlight-background-v1"],queryFn:readFootballSpotlightDemoBackground,enabled:!readOnly,staleTime:600000,retry:1});
 const [arenaUrl,setArenaUrl]=useState("");
 useEffect(()=>{const blob=arena.data?.background;if(!blob){setArenaUrl("");return;}const url=URL.createObjectURL(blob);setArenaUrl(url);return()=>URL.revokeObjectURL(url);},[arena.data?.background]);
 const arenas=useQuery({queryKey:["football-model-demo-arena-v1",arena.data?.updatedAt,Boolean(logo.data)],enabled:!readOnly&&!!logo.data&&!!arenaUrl,queryFn:({signal})=>renderExamples(["arena","arena-purple","arena-red"],logo.data!,arenaUrl,"",signal),staleTime:Infinity,gcTime:600000});
 const highlight=useQuery({queryKey:["football-model-demo-spotlight-v1",spotlight.dataUpdatedAt,Boolean(logo.data)],enabled:!readOnly&&!!logo.data&&!!spotlight.data,queryFn:({signal})=>renderExamples(["spotlight"],logo.data!,"",spotlight.data!,signal),staleTime:Infinity,gcTime:600000});
 const images={...arenas.data,...highlight.data};
 const [expanded,setExpanded]=useState<{src:string;title:string}|null>(null);
 return <div className="space-y-3">
  <div className="flex items-center gap-3 rounded-xl border border-sky-500/20 bg-sky-500/5 p-3">
   <OfficialBrandMark className="h-10 w-16 shrink-0"/>
   <div><p className="text-sm font-bold">Galeria de modelos · Stream Monitor</p><p className="text-xs text-muted-foreground">Exemplos ilustrativos. As artes finais usam os jogos reais e a sua logo padrão.</p></div>
  </div>
  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" role="group" aria-label="Modelos disponíveis">
   {MODELS.filter(model=>!hidden.includes(model.id as FootballModel)&&(model.id!=="gold"||allowGold&&!readOnly)&&(model.id!=="christmas"||allowChristmas&&!readOnly)).map(model=>{
    const selected=!readOnly&&value===model.id,src=readOnly?DEMO_POSTERS[model.id]:images[model.id]||DEMO_POSTERS[model.id];
    const state=model.id==="spotlight"?highlight:arenas;
    const assetPending=logo.isPending||(model.id==="spotlight"?spotlight.isPending:model.id.startsWith("arena")?arena.isPending:false);
    return <button key={model.id} type="button" aria-pressed={selected} onClick={()=>{if(!readOnly)onChange(model.id);else if(src)setExpanded({src,title:model.name});}}
     className="min-w-0 overflow-hidden rounded-2xl border bg-background/50 p-2 text-left transition-colors hover:bg-sky-500/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 sm:p-3"
     style={{borderColor:selected?model.color:undefined,boxShadow:selected?"0 0 0 1px "+model.color:undefined}}>
      <span className="relative mb-3 flex aspect-[4/5] items-center justify-center overflow-hidden rounded-xl bg-slate-950">
       {model.id==="christmas"?<span className="flex h-full w-full flex-col justify-center gap-1.5 bg-gradient-to-br from-red-950 via-red-700 to-red-950 p-3 text-left"><span className="text-xs font-bold text-amber-200">✦ ESPECIAL DE NATAL ✦</span><span className="text-lg font-black italic leading-none text-amber-300">JOGOS</span><span className="text-sm font-black italic text-white">DO DIA</span>{[1,2,3,4,5].map(n=><span key={n} className="flex min-h-5 flex-1 items-center justify-between rounded-full border border-red-300 bg-white px-2 text-[8px] font-bold text-black"><span>TIME A × TIME B</span><span className="rounded-full bg-red-900 px-1 text-white">19:00</span></span>)}<span className="text-center text-[9px] font-bold text-amber-100">🎄 ESPECIAL DE NATAL</span></span>:model.id==="gold"?<span className="flex h-full w-full flex-col justify-center gap-2 bg-gradient-to-br from-amber-950 via-yellow-900 to-black p-3 text-left"><span className="text-lg font-black italic text-amber-300">JOGOS DO DIA</span><span className="text-[9px] text-amber-100">GOLD · ILUSTRATIVO</span>{[1,2,3,4,5,6].map(n=><span key={n} className="flex min-h-5 flex-1 items-center justify-between rounded-md border border-amber-400 bg-white px-2 text-[8px] font-bold text-black"><span>TIME A × TIME B</span><span className="rounded bg-amber-900 px-1 text-white">19:00</span></span>)}</span>:src?<img src={src} alt={"Exemplo de arte "+model.name+" com a logo oficial do Stream Monitor"} className="h-full w-full object-contain" decoding="async"/>:
        <span className="px-3 text-center text-xs text-slate-300">{assetPending||state.isFetching?"Preparando exemplo…":"Exemplo indisponível"}</span>}
       <span className="absolute right-2 top-2 rounded-full bg-black/75 px-2 py-1 text-[10px] font-semibold text-white">{selected?"Selecionado":"Exemplo"}</span>
      </span>
      <span className="block text-sm font-bold">{model.name}</span><span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{model.description}</span>
    </button>;
   })}
  </div>
  <Dialog open={!!expanded} onOpenChange={open=>{if(!open)setExpanded(null)}}><DialogContent className="max-h-[90dvh] overflow-auto sm:max-w-xl"><DialogHeader><DialogTitle>{expanded?.title} · Exemplo</DialogTitle></DialogHeader>{expanded&&<img src={expanded.src} alt={expanded.title} className="mx-auto max-h-[75dvh] w-full object-contain"/>}</DialogContent></Dialog>
 </div>;
}
