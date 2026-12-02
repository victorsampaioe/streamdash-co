import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getAdminNewsBrand, getAdminVitrineNews, getAdminNewsImage } from "@/lib/vitrine-cinematic.functions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Newspaper, Trophy, Film, Tv, Download, RefreshCw, Copy, Maximize2, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { rankNews, newsPriority } from "@/lib/news-vitrine-ranking";

type Category="football"|"movie"|"series";
type Article={title:string;url:string;source:string;seenAt:string;image:string|null;releaseDate?:string;summary?:string};
const categories=[{id:"football" as const,label:"Futebol",banner:"FUTEBOL EM DESTAQUE",icon:Trophy,color:"#19d9ff"},{id:"movie" as const,label:"Filmes",banner:"EM BREVE • CINEMA",icon:Film,color:"#ffca61"},{id:"series" as const,label:"Séries",banner:"NOVIDADES • SÉRIES",icon:Tv,color:"#b7a0ff"}];
const fmt=(s:string)=>new Date(s).toLocaleString("pt-BR",{timeZone:"America/Fortaleza",day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});
const validUrl=(s:string)=>{try{return new URL(s).protocol==="https:"}catch{return false}};
async function loadNews(category:Category){
 const result=await getAdminVitrineNews({data:{category}});
 if(!result.ok)throw Error(result.error==="news_rate_limited"?"GDELT limitou temporariamente as consultas. Tente novamente mais tarde.":"Fonte de notícias temporariamente indisponível. Tente novamente mais tarde.");
 const body=result.feed;
 if(body.category!==category||!Array.isArray(body.items)||body.items.some(a=>!validUrl(a.url)||typeof a.title!=="string"))throw Error("Resposta de notícias inválida.");
 return body;
}
function image(src:string):Promise<HTMLImageElement>{
 return new Promise((resolve,reject)=>{
  const im=new Image();if(/^https?:/i.test(src)||src.startsWith("/"))im.crossOrigin="anonymous";
  const timer=window.setTimeout(()=>reject(Error("Tempo limite da imagem.")),6500);
  im.onload=()=>{clearTimeout(timer);resolve(im)};im.onerror=()=>{clearTimeout(timer);reject(Error("Imagem indisponível."))};im.src=src;
 });
}
function cover(ctx:CanvasRenderingContext2D,im:HTMLImageElement,x:number,y:number,w:number,h:number){
 const scale=Math.max(w/im.naturalWidth,h/im.naturalHeight);
 ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();ctx.drawImage(im,x+(w-im.naturalWidth*scale)/2,y+(h-im.naturalHeight*scale)/2,im.naturalWidth*scale,im.naturalHeight*scale);ctx.restore();
}
function lines(ctx:CanvasRenderingContext2D,value:string,max:number){
 const out:string[]=[];let line="";
 for(const word of value.trim().split(/\s+/)){
  if(ctx.measureText(word).width>max){if(line){out.push(line);line=""}let piece="";for(const ch of word){if(piece&&ctx.measureText(piece+ch).width>max){out.push(piece);piece=ch}else piece+=ch}line=piece;continue;}
  const candidate=line?line+" "+word:word;if(line&&ctx.measureText(candidate).width>max){out.push(line);line=word}else line=candidate;
 }if(line)out.push(line);return out;
}
function fitted(ctx:CanvasRenderingContext2D,value:string,max:number,maxLines:number,start:number,min:number,weight:number){
 for(let size=start;size>=min;size-=2){ctx.font=weight+" "+size+"px Arial, sans-serif";const rows=lines(ctx,value,max);if(rows.length<=maxLines)return {rows,size}}
 throw Error("Reduza o texto para caber na arte.");
}
async function renderArt(input:{category:Category;headline:string;subtitle:string;brandName:string;whatsapp:string;logo:string;background:string}){
 const canvas=document.createElement("canvas");canvas.width=1080;canvas.height=1350;const ctx=canvas.getContext("2d");if(!ctx)throw Error("Canvas indisponível.");
 const {banner,color}=categories.find(c=>c.id===input.category)!;
 const tryImage=async(src:string)=>{if(!src)return null;try{const im=await image(src);return im.naturalWidth&&im.naturalHeight&&im.naturalWidth*im.naturalHeight<=25000000?im:null}catch{return null}};
 const loadPhoto=async()=>{
  if(!input.background)return null;
  const direct=await tryImage(input.background);if(direct)return direct;
  try{const result=await getAdminNewsImage({data:{url:input.background}});const serverImage=result.image?await tryImage(result.image):null;if(serverImage)return serverImage;}catch{}
  return null;
 };
 const [photo,logo]=await Promise.all([loadPhoto(),tryImage(input.logo)]);
 const bg=ctx.createLinearGradient(0,0,1080,1350);bg.addColorStop(0,input.category==="football"?"#113747":input.category==="movie"?"#49321e":"#37235e");bg.addColorStop(.52,"#071529");bg.addColorStop(1,"#030a17");ctx.fillStyle=bg;ctx.fillRect(0,0,1080,1350);
 if(photo)cover(ctx,photo,0,0,1080,1140);
 else {ctx.save();ctx.globalAlpha=.12;ctx.strokeStyle=color;ctx.lineWidth=3;for(let i=0;i<10;i++){ctx.beginPath();ctx.arc(920,310,90+i*65,0,Math.PI*2);ctx.stroke()}ctx.restore();ctx.fillStyle="rgba(255,255,255,.10)";ctx.font="900 148px Arial";ctx.textAlign="center";ctx.fillText(input.category==="football"?"FUTEBOL":input.category==="movie"?"CINEMA":"SÉRIES",540,380);ctx.textAlign="left";}
 const fade=ctx.createLinearGradient(0,470,0,1140);fade.addColorStop(0,"rgba(3,10,23,0)");fade.addColorStop(.45,"rgba(3,10,23,.80)");fade.addColorStop(1,"rgba(3,10,23,.98)");ctx.fillStyle=fade;ctx.fillRect(0,470,1080,670);
 ctx.fillStyle="rgba(3,10,23,.86)";ctx.fillRect(44,45,992,82);ctx.fillStyle=color;ctx.fillRect(44,45,8,82);
 ctx.font="800 34px Arial";ctx.fillText(banner,76,96);
 const sub=input.subtitle.replace(/\s+/g," ").trim();
 ctx.fillStyle=color;ctx.fillRect(46,sub?602:653,9,sub?490:340);
 const heading=fitted(ctx,input.headline.trim(),948,5,sub?62:72,34,900);ctx.fillStyle="#ffffff";let y=sub?650:705;
 for(const row of heading.rows){ctx.fillText(row,80,y);y+=heading.size*1.12}
 if(sub){
  y+=14;
  ctx.font="400 31px Arial, sans-serif";
  ctx.fillStyle="#e3eaf3";
  const body=lines(ctx,sub,948);
  const available=Math.max(1,Math.min(5,Math.floor((1100-y)/38)+1));
  const visible=body.slice(0,available);
  if(body.length>available){let tail=visible[available-1].replace(/[.,;:\s]+$/,"");while(tail&&ctx.measureText(tail+"…").width>948)tail=tail.slice(0,-1);visible[available-1]=tail+"…";}
  for(const row of visible){ctx.fillText(row,80,y);y+=38}
 }
 ctx.fillStyle="#0b1b30";ctx.fillRect(0,1140,1080,210);ctx.fillStyle=color;ctx.fillRect(0,1140,1080,4);
 if(logo){const max=138,scale=Math.min(max/logo.naturalWidth,max/logo.naturalHeight);ctx.drawImage(logo,48+(max-logo.naturalWidth*scale)/2,1172+(max-logo.naturalHeight*scale)/2,logo.naturalWidth*scale,logo.naturalHeight*scale)}
 else {ctx.fillStyle=color;ctx.beginPath();ctx.arc(116,1241,64,0,Math.PI*2);ctx.fill();ctx.fillStyle="#061326";ctx.font="900 42px Arial";ctx.textAlign="center";ctx.fillText((input.brandName||"R").slice(0,2).toUpperCase(),116,1255);ctx.textAlign="left";}
 ctx.fillStyle="#fff";const bn=fitted(ctx,input.brandName||"Minha revenda",800,1,32,20,800);ctx.fillText(bn.rows[0],218,1201);
 ctx.fillStyle="#65e49b";ctx.font="800 38px Arial";ctx.fillText(input.whatsapp?"WhatsApp "+input.whatsapp:"Acompanhe nossas novidades",218,1251);ctx.fillStyle="#d3e0f0";ctx.font="400 27px Arial";ctx.fillText("Receba as notícias em primeira mão",218,1291);
 const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error("Não foi possível preparar o PNG.")),"image/png"));
 return {blob,hasPhoto:!!photo,hasLogo:!!logo};
}
export function NewsVitrinePanel(){
 const [category,setCategory]=useState<Category>("football"),[chosen,setChosen]=useState<string|null>(null),[revision,setRevision]=useState(0);
 const [output,setOutput]=useState<{key:string;blob:Blob;caption:string;hasPhoto:boolean;hasLogo:boolean}|null>(null);
 const [expanded,setExpanded]=useState(false);
 const [imageUrl,setImageUrl]=useState<{blob:Blob;url:string}|null>(null);
 useEffect(()=>{if(!output){setImageUrl(null);return;}const url=URL.createObjectURL(output.blob);setImageUrl({blob:output.blob,url});return ()=>URL.revokeObjectURL(url)},[output]);
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const brands=useQuery({queryKey:["news-vitrine-own-brand"],queryFn:()=>getAdminNewsBrand(),retry:1,staleTime:300000});
 const news=useQuery({queryKey:["news-vitrine-admin",category],queryFn:()=>loadNews(category),retry:0,staleTime:15*60000,refetchInterval:15*60000});
 const articles=useMemo(()=>rankNews(category,news.data?.items??[]),[category,news.data]);
 const brand=brands.data?.brands.find(b=>b.owner_id===brands.data?.currentOwner);
 const selected=articles.find(a=>a.url===chosen)??articles[0]??null;
 const key=JSON.stringify([category,selected?.url,selected?.title,selected?.image,selected?.summary,brand?.owner_id,brand?.name,brand?.logo_url,brand?.whatsapp,revision]);
 useEffect(()=>{
  let cancelled=false;setOutput(null);setError("");setBusy(false);
  if(!selected||!brand)return;
  const digits=brand.whatsapp.replace(/\D/g,""),phone=(digits.length===10||digits.length===11)?"55"+digits:digits;
  if(phone.length<12||phone.length>15){setError("O WhatsApp da sua identidade visual ainda não está cadastrado corretamente. Atualize em Configurações.");return}
  setBusy(true);
  void (async()=>{
   try{
    const art=await renderArt({category,headline:selected.title,subtitle:selected.summary||"",brandName:brand.name,whatsapp:brand.whatsapp,logo:brand.logo_url,background:selected.image||""});
    if(cancelled)return;
    const caption=selected.title+(selected.summary?"\n\n"+selected.summary:"")+"\n\nReceba as notícias em primeira mão: https://wa.me/"+phone+"\n\n"+(selected.source==="TMDB"?"Informações de lançamento (TMDB; datas sujeitas a mudanças): ":"Notícia original: ")+selected.url;
    setOutput({key,caption,...art});
   }catch(e){if(!cancelled)setError(e instanceof Error?e.message:"Não foi possível gerar a arte.")}
   finally{if(!cancelled)setBusy(false)}
  })();
  return ()=>{cancelled=true};
 },[key,category,selected,brand]);
 const preview=output?.key===key&&imageUrl?.blob===output.blob?{...output,url:imageUrl.url}:null;
 const filename="stream-monitor-noticia.png";
 async function shareImage(blob:Blob){
  const file=new File([blob],filename,{type:"image/png"});
  try{if(typeof navigator.share==="function"&&typeof navigator.canShare==="function"&&navigator.canShare({files:[file]})){await navigator.share({files:[file]});return;}}
  catch(e){if(e instanceof Error&&e.name==="AbortError")return;}
  setExpanded(true);
 }
 const fileShareSupported=!!preview&&typeof navigator!=="undefined"&&typeof navigator.share==="function"&&typeof navigator.canShare==="function"&&(()=>{try{return navigator.canShare({files:[new File([preview.blob],filename,{type:"image/png"})]})}catch{return false}})();
 return <div className="space-y-5">
 <Card className="p-5 sm:p-6 space-y-3"><div className="flex items-center gap-3"><Newspaper className="h-7 w-7 text-primary"/><div><h2 className="text-xl font-bold">Vitrine de Notícias · Beta Admin</h2><p className="text-sm text-muted-foreground">Destaques do momento · Posts automáticos com sua identidade visual</p></div></div>
 <div className="grid grid-cols-3 gap-2">{categories.map(c=><Button key={c.id} variant={category===c.id?"default":"outline"} onClick={()=>{if(c.id!==category){setCategory(c.id);setChosen(null)}}}><c.icon className="h-4 w-4 mr-1"/>{c.label}</Button>)}</div>
 <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-muted-foreground">{news.data?"Consulta: "+fmt(new Date(news.data.fetchedAt).toISOString()):"Novidades e próximas estreias"}</p><Button size="sm" variant="outline" disabled={news.isFetching} onClick={()=>news.refetch()}><RefreshCw className="h-4 w-4 mr-1"/>Atualizar</Button></div>
 {news.data?.stale&&<p className="text-amber-400 text-sm">Última consulta disponível; confira a data da notícia.</p>}
 {news.isPending&&<p>Buscando os principais destaques...</p>}
 {news.isError&&<p role="alert" className="text-destructive">{(news.error as Error).message}</p>}
 {news.isSuccess&&!articles.length&&<p className="text-muted-foreground">Nenhum destaque encontrado nesta categoria.</p>}
 <div className="space-y-2 max-h-[500px] overflow-auto">{articles.map(a=>{const priority=newsPriority(category,a.title,a.url);return <div key={a.url} className={"rounded-xl border p-3 "+(selected?.url===a.url?"border-primary bg-primary/10":"border-border")}>
 <button className="flex w-full items-start gap-3 text-left" onClick={()=>setChosen(a.url)}>
 {a.image&&<img src={a.image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={e=>{e.currentTarget.style.display="none"}} className="h-20 w-24 shrink-0 rounded-lg object-cover"/>}
 <span className="flex-1 min-w-0">{priority.label&&<span className="block mb-1 text-xs font-bold uppercase tracking-wide text-primary">{priority.label}</span>}<span className="block font-semibold text-sm">{a.title}</span><span className="block text-xs text-muted-foreground mt-1">{a.releaseDate?"Estreia prevista: "+a.releaseDate.split("-").reverse().join("/")+(category==="series"?" · data internacional":""):fmt(a.seenAt)}</span></span>
 </button><a className="block mt-2 text-xs underline text-primary" href={a.url} target="_blank" rel="noopener noreferrer">Conferir notícia original</a></div>})}</div>
 </Card>
 {selected&&<Card className="p-4 space-y-4">
 <div className="flex items-center justify-between gap-2"><div><h3 className="font-semibold">Post automático · 1080 × 1350</h3><p className="text-xs text-muted-foreground">Imagem da notícia, logo e WhatsApp da sua conta.</p></div><Button variant="outline" size="sm" disabled={busy||!brand} onClick={()=>setRevision(v=>v+1)}><RefreshCw className="h-4 w-4 mr-1"/>Gerar</Button></div>
 {brands.isPending&&<p className="text-sm text-muted-foreground">Carregando sua identidade visual...</p>}
 {brands.isError&&<p className="text-sm text-destructive">Não foi possível carregar a identidade da sua conta. <button className="underline" onClick={()=>brands.refetch()}>Tentar novamente</button></p>}
 {brand&&<div className="flex items-center gap-3 rounded-lg border p-3">{brand.logo_url&&<img className="h-10 w-10 object-contain" src={brand.logo_url} alt="Logo da conta"/>}<div className="min-w-0"><p className="font-semibold truncate">{brand.name}</p><p className="text-sm text-muted-foreground">{brand.whatsapp||"WhatsApp não cadastrado"}</p></div></div>}
 {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
 {preview?<><button type="button" className="relative block w-full max-w-[540px] mx-auto rounded-xl overflow-hidden" onClick={()=>setExpanded(true)} aria-label="Ver arte em tela cheia"><img src={preview.url} className="block w-full" alt="Post de notícia com sua marca"/><span className="absolute right-3 top-3 rounded-lg bg-black/65 p-2 text-white"><Maximize2 className="h-5 w-5"/></span></button>
 {!preview.hasPhoto&&<p className="text-xs text-muted-foreground">Imagem da notícia indisponível para exportação. Fundo da categoria aplicado automaticamente.</p>}
 {!preview.hasLogo&&<p className="text-xs text-muted-foreground">Logo indisponível para exportação; iniciais da marca utilizadas.</p>}
 <div className="flex gap-2 flex-wrap"><Button variant="outline" onClick={()=>setExpanded(true)}><Maximize2 className="mr-2 h-4 w-4"/>Ver arte</Button>{fileShareSupported?<Button onClick={()=>void shareImage(preview.blob)}><Download className="mr-2 h-4 w-4"/>Salvar PNG</Button>:<Button asChild><a href={preview.url} download={filename}><Download className="mr-2 h-4 w-4"/>Baixar PNG</a></Button>}<Button variant="outline" onClick={()=>void shareImage(preview.blob)}><Share2 className="mr-2 h-4 w-4"/>Compartilhar</Button><Button variant="outline" onClick={async()=>{try{await navigator.clipboard.writeText(preview.caption);toast.success("Legenda copiada.")}catch{toast.error("Não foi possível copiar.")}}}><Copy className="mr-2 h-4 w-4"/>Copiar legenda</Button></div><Textarea readOnly rows={5} value={preview.caption}/><Dialog open={expanded} onOpenChange={setExpanded}><DialogContent className="max-w-[min(96vw,760px)] max-h-[92dvh] overflow-y-auto p-3 sm:p-4"><DialogTitle className="pr-8">Visualizar arte completa</DialogTitle><DialogDescription>Toque e segure na imagem para salvar no iPhone, ou use os botões abaixo.</DialogDescription><img src={preview.url} className="mx-auto max-h-[65dvh] max-w-full object-contain rounded-lg select-auto" alt="Arte completa em alta resolução"/><div className="flex flex-wrap gap-2">{fileShareSupported&&<Button onClick={()=>void shareImage(preview.blob)}><Share2 className="mr-2 h-4 w-4"/>Salvar / compartilhar</Button>}<Button variant="outline" asChild><a href={preview.url} download={filename}><Download className="mr-2 h-4 w-4"/>Baixar PNG</a></Button><Button variant="outline" asChild><a href={preview.url} target="_blank" rel="noopener noreferrer">Abrir imagem</a></Button></div></DialogContent></Dialog></>:<div className="aspect-[4/5] max-w-[540px] mx-auto rounded-lg border border-dashed flex items-center justify-center text-center p-5 text-sm text-muted-foreground">{busy?"Montando sua arte automaticamente...":"Prévia automática da notícia selecionada."}</div>}
 </Card>}
 <p className="text-xs text-muted-foreground">Beta exclusivo da administração. A matéria original ou referência TMDB fica na legenda. Datas de estreia podem mudar. Confira as condições de reutilização da imagem antes de publicar o post.</p>
 </div>
}
