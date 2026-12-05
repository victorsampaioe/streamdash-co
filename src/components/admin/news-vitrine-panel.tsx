import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouteContext } from "@tanstack/react-router";
import { getNewsVitrineBrand, getNewsVitrineFeed, getNewsVitrineImage } from "@/lib/vitrine-cinematic.functions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Newspaper, Trophy, Film, Tv, Download, RefreshCw, Copy, Maximize2, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { rankNews, newsPriority } from "@/lib/news-vitrine-ranking";
import { summarizeNews } from "@/lib/news-vitrine-summary";

type Category="football"|"movie"|"series";
type Article={title:string;url:string;source:string;seenAt:string;image:string|null;releaseDate?:string;summary?:string};
const categories=[{id:"football" as const,label:"Futebol",banner:"FUTEBOL EM DESTAQUE",icon:Trophy,color:"#19d9ff"},{id:"movie" as const,label:"Filmes",banner:"EM BREVE • CINEMA",icon:Film,color:"#ffca61"},{id:"series" as const,label:"Séries",banner:"NOVIDADES • SÉRIES",icon:Tv,color:"#b7a0ff"}];
const fmt=(s:string)=>new Date(s).toLocaleString("pt-BR",{timeZone:"America/Fortaleza",day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});
const validUrl=(s:string)=>{try{return new URL(s).protocol==="https:"}catch{return false}};
// Presentation only: preserve the registered number and existing WhatsApp link.
function formatBrazilianWhatsApp(value:string){
 const digits=value.replace(/\D/g,"");
 const local=(digits.length===12||digits.length===13)&&digits.startsWith("55")?digits.slice(2):digits;
 if(local.length===11||local.length===10)return "("+local.slice(0,2)+") "+local.slice(2,-4)+"-"+local.slice(-4);
 return value.trim();
}
async function loadNews(category:Category){
 let timer:ReturnType<typeof setTimeout>|undefined;
 const result=await Promise.race([
  getNewsVitrineFeed({data:{category}}),
  new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error("A consulta demorou mais do que o esperado. Clique em Atualizar para tentar novamente.")),18000);})
 ]).finally(()=>{if(timer!==undefined)clearTimeout(timer);});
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
async function renderArt(input:{category:Category;headline:string;subtitle:string;releaseDate?:string;brandName:string;whatsapp:string;logo:string;background:string;articleUrl:string}){
 const canvas=document.createElement("canvas");canvas.width=1080;canvas.height=1350;const ctx=canvas.getContext("2d");if(!ctx)throw Error("Canvas indisponível.");
 const {banner,color}=categories.find(c=>c.id===input.category)!;
 const tryImage=async(src:string)=>{if(!src)return null;try{const im=await image(src);return im.naturalWidth&&im.naturalHeight&&im.naturalWidth*im.naturalHeight<=25000000?im:null}catch{return null}};
 const loadPhoto=async()=>{
  if(input.background){
   const direct=await tryImage(input.background);if(direct)return direct;
  }
  for(const url of [...new Set([input.background,input.articleUrl].filter(Boolean))]){
   try{const result=await getNewsVitrineImage({data:{url}});const serverImage=result.image?await tryImage(result.image):null;if(serverImage)return serverImage;}catch{}
  }
  return null;
 };
 const [photo,logo]=await Promise.all([loadPhoto(),tryImage(input.logo)]);
 const fallback=input.category==="football"&&!photo?await tryImage("/assets/vitrine-futebol-estadio.webp"):null;
 // Premium editorial layout: image first, readable text, compact brand footer.
 const palette=input.category==="football"?{dark:"#071c27",deep:"#04121c"}:input.category==="movie"?{dark:"#241b18",deep:"#120f16"}:{dark:"#19162d",deep:"#100e20"};
 const bg=ctx.createLinearGradient(0,0,1080,1350);
 bg.addColorStop(0,palette.dark);bg.addColorStop(1,palette.deep);
 ctx.fillStyle=bg;ctx.fillRect(0,0,1080,1350);
 if(photo)cover(ctx,photo,0,0,1080,1160);
 else if(fallback)cover(ctx,fallback,0,0,1080,1160);
 else{
  ctx.save();ctx.globalAlpha=.14;ctx.strokeStyle=color;ctx.lineWidth=2;
  for(let i=0;i<12;i++){ctx.beginPath();ctx.arc(950,180,100+i*70,0,Math.PI*2);ctx.stroke();}
  ctx.restore();ctx.fillStyle="rgba(255,255,255,.10)";ctx.font="900 128px Arial";ctx.textAlign="center";
  ctx.fillText(input.category==="football"?"FUTEBOL":input.category==="movie"?"CINEMA":"SÉRIES",540,350);ctx.textAlign="left";
 }
 const fade=ctx.createLinearGradient(0,290,0,1160);
 fade.addColorStop(0,"rgba(4,9,18,0)");fade.addColorStop(.32,"rgba(4,9,18,.25)");
 fade.addColorStop(.60,"rgba(4,9,18,.84)");fade.addColorStop(1,palette.deep);
 ctx.fillStyle=fade;ctx.fillRect(0,290,1080,870);
 const rounded=(x:number,y:number,w:number,h:number,r:number)=>{
  ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();
 };
 // Category chip, not a full-width strip over the photograph.
 ctx.font="800 30px Arial, sans-serif";
 const chipWidth=Math.min(960,ctx.measureText(banner).width+70);
 ctx.fillStyle="rgba(5,12,23,.88)";rounded(54,52,chipWidth,66,18);ctx.fill();
 ctx.fillStyle=color;rounded(70,75,10,20,5);ctx.fill();ctx.fillText(banner,96,95);
 const date=input.releaseDate&&/^\d{4}-\d{2}-\d{2}$/.test(input.releaseDate)?input.releaseDate.split("-").reverse().join("/"):"";
 const title=date?input.headline.replace(/\s*[—–-]\s*estreia prevista para\s+\d{2}\/\d{2}\/\d{4}\s*$/i,"").trim():input.headline.trim();
 const sub=input.subtitle.replace(/\s+/g," ").trim();
 // Fit both blocks before painting; anchor to footer rather than leave a large empty gap.
 const heading=fitted(ctx,title||input.headline,960,5,date?76:66,34,900);
 const lineHeight=heading.size*1.08;
 const available=Math.max(84,415-heading.rows.length*lineHeight-(date?60:0));
 let summary:string[]=[],summarySize=34,summaryLineHeight=42;
 // Fit the whole excerpt. Never crop the final word or append ellipses.
 if(sub){
  for(let size=34;size>=26;size-=2){
   ctx.font="400 "+size+"px Arial, sans-serif";
   const rows=lines(ctx,sub,960),height=Math.ceil(size*1.23);
   if(rows.length<=5&&rows.length*height<=available){summary=rows;summarySize=size;summaryLineHeight=height;break;}
  }
 }
 const afterTitle=30+heading.size*.82+heading.rows.length*lineHeight;
 const contentEnd=summary.length?afterTitle+(date?77:0)+12+(summary.length-1)*summaryLineHeight+10:date?afterTitle+49:afterTitle-lineHeight+10;
 const top=Math.max(450,1118-contentEnd);
 ctx.fillStyle=color;rounded(56,top,90,7,3);ctx.fill();
 let y=top+30+heading.size*.82;
 ctx.font="900 "+heading.size+"px Arial, sans-serif";ctx.fillStyle="#ffffff";
 for(const row of heading.rows){ctx.fillText(row,56,y);y+=lineHeight;}
 if(date){
  const dateText="ESTREIA PREVISTA  •  "+date;
  ctx.font="800 30px Arial, sans-serif";
  const width=ctx.measureText(dateText).width+40;
  ctx.fillStyle=color;rounded(56,y-5,width,54,12);ctx.fill();
  ctx.fillStyle=palette.deep;ctx.fillText(dateText,76,y+30);y+=77;
 }
 if(summary.length){
  ctx.font="400 "+summarySize+"px Arial, sans-serif";ctx.fillStyle="#e7eaf3";y+=12;
  for(const row of summary){ctx.fillText(row,56,y);y+=summaryLineHeight;}
 }
 // Footer retains existing account identity, but gives the logo more room.
 ctx.fillStyle=palette.dark;ctx.fillRect(0,1160,1080,190);
 ctx.fillStyle=color;ctx.fillRect(0,1160,1080,4);
 if(logo){
  // Trim empty transparent margins without modifying visible logo artwork.
  let sx=0,sy=0,sw=logo.naturalWidth,sh=logo.naturalHeight;
  try{
   const t=document.createElement("canvas");const ratio=Math.min(1,384/Math.max(sw,sh));
   t.width=Math.max(1,Math.round(sw*ratio));t.height=Math.max(1,Math.round(sh*ratio));
   const tc=t.getContext("2d",{willReadFrequently:true});
   if(tc){tc.drawImage(logo,0,0,t.width,t.height);const pixels=tc.getImageData(0,0,t.width,t.height).data;
    let left=t.width,right=-1,top=t.height,bottom=-1;
    for(let py=0;py<t.height;py++)for(let px=0;px<t.width;px++){if(pixels[(py*t.width+px)*4+3]>24){left=Math.min(left,px);right=Math.max(right,px);top=Math.min(top,py);bottom=Math.max(bottom,py);}}
    if(right>=left&&bottom>=top){sx=Math.floor(left*sw/t.width);sy=Math.floor(top*sh/t.height);sw=Math.ceil((right-left+1)*logo.naturalWidth/t.width);sh=Math.ceil((bottom-top+1)*logo.naturalHeight/t.height);sw=Math.min(sw,logo.naturalWidth-sx);sh=Math.min(sh,logo.naturalHeight-sy);}
   }
  }catch{/* use the original logo if cropping is unavailable */}
  const scale=Math.min(196/sw,146/sh);
  ctx.drawImage(logo,sx,sy,sw,sh,40+(196-sw*scale)/2,1181+(146-sh*scale)/2,sw*scale,sh*scale);
 }else{
  ctx.fillStyle=color;ctx.beginPath();ctx.arc(138,1254,67,0,Math.PI*2);ctx.fill();
  ctx.fillStyle=palette.deep;ctx.font="900 42px Arial";ctx.textAlign="center";ctx.fillText("•",138,1269);ctx.textAlign="left";
 }
 // The logo supplies the brand identity; omit the generic account/server name.
 const phoneLabel=formatBrazilianWhatsApp(input.whatsapp);
 ctx.fillStyle="#6be7a2";ctx.font="800 25px Arial, sans-serif";ctx.fillText("WHATSAPP",264,1203);
 ctx.fillStyle="#ffffff";const contact=fitted(ctx,phoneLabel||"Acompanhe nossas novidades",764,1,52,24,800);ctx.fillText(contact.rows[0],264,1258);
 ctx.fillStyle="#ccd6e5";ctx.font="400 28px Arial, sans-serif";ctx.fillText("Receba as notícias em primeira mão",264,1305);
 const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error("Não foi possível preparar o PNG.")),"image/png"));
 return {blob,hasPhoto:!!photo,hasLogo:!!logo};
}
export function NewsVitrinePanel(){
 const {user}=useRouteContext({from:"/_authenticated"});
 const [category,setCategory]=useState<Category>("football"),[chosen,setChosen]=useState<string|null>(null),[revision,setRevision]=useState(0);
 const [output,setOutput]=useState<{key:string;blob:Blob;caption:string;hasPhoto:boolean;hasLogo:boolean}|null>(null);
 const [expanded,setExpanded]=useState(false);
 const [imageUrl,setImageUrl]=useState<{blob:Blob;url:string}|null>(null);
 useEffect(()=>{if(!output){setImageUrl(null);return;}const url=URL.createObjectURL(output.blob);setImageUrl({blob:output.blob,url});return ()=>URL.revokeObjectURL(url)},[output]);
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const brands=useQuery({queryKey:["news-vitrine-own-brand",user.id],queryFn:()=>getNewsVitrineBrand(),retry:1,staleTime:300000});
 const news=useQuery({queryKey:["news-vitrine",user.id,category],queryFn:()=>loadNews(category),retry:false,staleTime:5*60000,refetchInterval:5*60000,refetchOnWindowFocus:true});
 const articles=useMemo(()=>rankNews(category,news.data?.items??[]),[category,news.data]);
 const brand=brands.data?.brands.find(b=>b.owner_id===user.id&&b.owner_id===brands.data?.currentOwner);
 const selected=articles.find(a=>a.url===chosen)??articles[0]??null;
 const key=JSON.stringify([category,selected?.url,selected?.title,selected?.image,selected?.summary,selected?.releaseDate,brand?.owner_id,brand?.name,brand?.logo_url,brand?.whatsapp,revision]);
 useEffect(()=>{
  let cancelled=false;setOutput(null);setError("");setBusy(false);
  if(!selected||!brand)return;
  const digits=brand.whatsapp.replace(/\D/g,""),phone=(digits.length===10||digits.length===11)?"55"+digits:digits;
  if(phone.length<12||phone.length>15){setError("O WhatsApp da sua identidade visual ainda não está cadastrado corretamente. Atualize em Configurações.");return}
  setBusy(true);
  void (async()=>{
   try{
    const summary=summarizeNews(selected.summary,selected.title,190);
    const art=await renderArt({category,headline:selected.title,subtitle:summary,releaseDate:selected.releaseDate,brandName:brand.name,whatsapp:brand.whatsapp,logo:brand.logo_url,background:selected.image||"",articleUrl:selected.url});
    if(cancelled)return;
    const caption=selected.title+(summary?"\n\n"+summary:"")+"\n\nReceba as notícias em primeira mão: https://wa.me/"+phone+"\n\n"+(selected.source==="TMDB"?"Informações de lançamento (TMDB; datas sujeitas a mudanças): ":"Notícia original: ")+selected.url;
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
 <Card className="p-5 sm:p-6 space-y-3"><div className="flex items-center gap-3"><Newspaper className="h-7 w-7 text-primary"/><div><h2 className="text-xl font-bold">Vitrine de Notícias</h2><p className="text-sm text-muted-foreground">Destaques do momento · Posts automáticos com sua identidade visual</p></div></div>
 <div className="grid grid-cols-3 gap-2">{categories.map(c=><Button key={c.id} variant={category===c.id?"default":"outline"} onClick={()=>{if(c.id!==category){setCategory(c.id);setChosen(null)}}}><c.icon className="h-4 w-4 mr-1"/>{c.label}</Button>)}</div>
 <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-muted-foreground">{news.data?"Consulta: "+fmt(new Date(news.data.fetchedAt).toISOString()):"Novidades e próximas estreias"}</p><Button size="sm" variant="outline" disabled={news.isFetching} onClick={()=>news.refetch()}><RefreshCw className="h-4 w-4 mr-1"/>Atualizar</Button></div>
 {news.data?.stale&&<p className="text-amber-400 text-sm">Fonte ao vivo temporariamente indisponível ou desatualizada. Exibindo as últimas notícias verificadas.</p>}
 {news.isPending&&<p>Buscando os principais destaques...</p>}
 {news.isError&&<div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive"><span>{(news.error as Error).message}</span><Button size="sm" variant="outline" disabled={news.isFetching} onClick={()=>void news.refetch()}>Tentar novamente</Button></div>}
 {news.isSuccess&&!articles.length&&<p className="text-muted-foreground">Nenhum destaque encontrado nesta categoria.</p>}
 <div className="space-y-2 max-h-[500px] overflow-auto">{articles.map(a=>{const priority=newsPriority(category,a.title,a.url);return <div key={a.url} className={"rounded-xl border p-3 "+(selected?.url===a.url?"border-primary bg-primary/10":"border-border")}>
 <button className="flex w-full items-start gap-3 text-left" onClick={()=>setChosen(a.url)}>
 {(a.image||category==="football")&&<img key={a.image||"fallback"} src={a.image||"/assets/vitrine-futebol-estadio.webp"} alt={a.image?"":"Imagem ilustrativa de estádio"} loading="lazy" referrerPolicy="no-referrer" onError={e=>{if(category==="football"&&!e.currentTarget.src.endsWith("/assets/vitrine-futebol-estadio.webp")){e.currentTarget.src="/assets/vitrine-futebol-estadio.webp";e.currentTarget.alt="Imagem ilustrativa de estádio"}else e.currentTarget.style.display="none"}} className="h-20 w-24 shrink-0 rounded-lg object-cover"/>}
 <span className="flex-1 min-w-0">{priority.label&&<span className="block mb-1 text-xs font-bold uppercase tracking-wide text-primary">{priority.label}</span>}<span className="block font-semibold text-sm">{a.title}</span><span className="block text-xs text-muted-foreground mt-1">{a.releaseDate?"Estreia prevista: "+a.releaseDate.split("-").reverse().join("/")+(category==="series"?" · data internacional":""):fmt(a.seenAt)}</span></span>
 </button><a className="block mt-2 text-xs underline text-primary" href={a.url} target="_blank" rel="noopener noreferrer">Conferir notícia original</a></div>})}</div>
 </Card>
 {selected&&<Card className="p-4 space-y-4">
 <div className="flex items-center justify-between gap-2"><div><h3 className="font-semibold">Post automático · 1080 × 1350</h3><p className="text-xs text-muted-foreground">Imagem da notícia, logo e WhatsApp da sua conta.</p></div><Button variant="outline" size="sm" disabled={busy||!brand} onClick={()=>setRevision(v=>v+1)}><RefreshCw className="h-4 w-4 mr-1"/>Gerar</Button></div>
 {brands.isPending&&<p className="text-sm text-muted-foreground">Carregando sua identidade visual...</p>}
 {brands.isError&&<p className="text-sm text-destructive">Não foi possível carregar a identidade da sua conta. <button className="underline" onClick={()=>brands.refetch()}>Tentar novamente</button></p>}
 {brand&&<div className="flex items-center gap-3 rounded-lg border p-3">{brand.logo_url&&<img className="h-10 w-10 object-contain" src={brand.logo_url} alt="Logo da conta"/>}<div className="min-w-0"><p className="font-semibold">WhatsApp da revenda</p><p className="text-sm text-muted-foreground">{formatBrazilianWhatsApp(brand.whatsapp)||"WhatsApp não cadastrado"}</p></div></div>}
 {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
 {preview?<><button type="button" className="relative block w-full max-w-[540px] mx-auto rounded-xl overflow-hidden" onClick={()=>setExpanded(true)} aria-label="Ver arte em tela cheia"><img src={preview.url} className="block w-full" alt="Post de notícia com sua marca"/><span className="absolute right-3 top-3 rounded-lg bg-black/65 p-2 text-white"><Maximize2 className="h-5 w-5"/></span></button>
 {!preview.hasPhoto&&<p className="text-xs text-muted-foreground">Imagem da notícia indisponível para exportação. Fundo da categoria aplicado automaticamente.</p>}
 {!preview.hasLogo&&<p className="text-xs text-muted-foreground">Logo indisponível para exportação; iniciais da marca utilizadas.</p>}
 <div className="flex gap-2 flex-wrap"><Button variant="outline" onClick={()=>setExpanded(true)}><Maximize2 className="mr-2 h-4 w-4"/>Ver arte</Button>{fileShareSupported?<Button onClick={()=>void shareImage(preview.blob)}><Download className="mr-2 h-4 w-4"/>Salvar PNG</Button>:<Button asChild><a href={preview.url} download={filename}><Download className="mr-2 h-4 w-4"/>Baixar PNG</a></Button>}<Button variant="outline" onClick={()=>void shareImage(preview.blob)}><Share2 className="mr-2 h-4 w-4"/>Compartilhar</Button><Button variant="outline" onClick={async()=>{try{await navigator.clipboard.writeText(preview.caption);toast.success("Legenda copiada.")}catch{toast.error("Não foi possível copiar.")}}}><Copy className="mr-2 h-4 w-4"/>Copiar legenda</Button></div><Textarea readOnly rows={5} value={preview.caption}/><Dialog open={expanded} onOpenChange={setExpanded}><DialogContent className="max-w-[min(96vw,760px)] max-h-[92dvh] overflow-y-auto p-3 sm:p-4"><DialogTitle className="pr-8">Visualizar arte completa</DialogTitle><DialogDescription>Toque e segure na imagem para salvar no iPhone, ou use os botões abaixo.</DialogDescription><img src={preview.url} className="mx-auto max-h-[65dvh] max-w-full object-contain rounded-lg select-auto" alt="Arte completa em alta resolução"/><div className="flex flex-wrap gap-2">{fileShareSupported&&<Button onClick={()=>void shareImage(preview.blob)}><Share2 className="mr-2 h-4 w-4"/>Salvar / compartilhar</Button>}<Button variant="outline" asChild><a href={preview.url} download={filename}><Download className="mr-2 h-4 w-4"/>Baixar PNG</a></Button><Button variant="outline" asChild><a href={preview.url} target="_blank" rel="noopener noreferrer">Abrir imagem</a></Button></div></DialogContent></Dialog></>:<div className="aspect-[4/5] max-w-[540px] mx-auto rounded-lg border border-dashed flex items-center justify-center text-center p-5 text-sm text-muted-foreground">{busy?"Montando sua arte automaticamente...":"Prévia automática da notícia selecionada."}</div>}
 </Card>}
 <p className="text-xs text-muted-foreground">Vitrine exclusiva para assinantes ativos. A matéria original ou referência TMDB fica na legenda. Datas de estreia podem mudar. Confira as condições de reutilização da imagem antes de publicar o post.</p>
 </div>
}
