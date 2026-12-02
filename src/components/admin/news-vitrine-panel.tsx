import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getAdminNewsBrand, getAdminVitrineNews, getAdminNewsImage } from "@/lib/vitrine-cinematic.functions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Newspaper, Trophy, Film, Tv, Download, RefreshCw, Copy } from "lucide-react";
import { toast } from "sonner";
import { rankNews, newsPriority } from "@/lib/news-vitrine-ranking";

type Category="football"|"movie"|"series";
type Article={title:string;url:string;source:string;seenAt:string;image:string|null;releaseDate?:string};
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
 ctx.fillStyle=color;ctx.fillRect(46,653,9,340);
 const heading=fitted(ctx,input.headline.trim(),948,5,72,36,900);ctx.fillStyle="#ffffff";let y=705;
 for(const row of heading.rows){ctx.fillText(row,80,y);y+=heading.size*1.12}
 const sub=input.subtitle.trim();if(sub){const body=fitted(ctx,sub,948,3,32,24,400);ctx.fillStyle="#d2deef";y+=17;for(const row of body.rows){ctx.fillText(row,80,y);y+=body.size*1.2}}
 if(y>1118)throw Error("Reduza a manchete ou o resumo para caber no post.");
 ctx.fillStyle="#0b1b30";ctx.fillRect(0,1140,1080,210);ctx.fillStyle=color;ctx.fillRect(0,1140,1080,4);
 if(logo){const max=138,scale=Math.min(max/logo.naturalWidth,max/logo.naturalHeight);ctx.drawImage(logo,48+(max-logo.naturalWidth*scale)/2,1172+(max-logo.naturalHeight*scale)/2,logo.naturalWidth*scale,logo.naturalHeight*scale)}
 else {ctx.fillStyle=color;ctx.beginPath();ctx.arc(116,1241,64,0,Math.PI*2);ctx.fill();ctx.fillStyle="#061326";ctx.font="900 42px Arial";ctx.textAlign="center";ctx.fillText((input.brandName||"R").slice(0,2).toUpperCase(),116,1255);ctx.textAlign="left";}
 ctx.fillStyle="#fff";const bn=fitted(ctx,input.brandName||"Minha revenda",800,1,32,20,800);ctx.fillText(bn.rows[0],218,1201);
 ctx.fillStyle="#65e49b";ctx.font="800 38px Arial";ctx.fillText(input.whatsapp?"WhatsApp "+input.whatsapp:"Acompanhe nossas novidades",218,1251);ctx.fillStyle="#d3e0f0";ctx.font="400 27px Arial";ctx.fillText("Receba as notícias em primeira mão",218,1291);
 return {png:canvas.toDataURL("image/png"),hasPhoto:!!photo,hasLogo:!!logo};
}
export function NewsVitrinePanel(){
 const [category,setCategory]=useState<Category>("football"),[chosen,setChosen]=useState<string|null>(null),[revision,setRevision]=useState(0);
 const [output,setOutput]=useState<{key:string;png:string;caption:string;hasPhoto:boolean;hasLogo:boolean}|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const brands=useQuery({queryKey:["news-vitrine-own-brand"],queryFn:()=>getAdminNewsBrand(),retry:1,staleTime:300000});
 const news=useQuery({queryKey:["news-vitrine-admin",category],queryFn:()=>loadNews(category),retry:0,staleTime:15*60000,refetchInterval:15*60000});
 const articles=useMemo(()=>rankNews(category,news.data?.items??[]),[category,news.data]);
 const brand=brands.data?.brands.find(b=>b.owner_id===brands.data?.currentOwner);
 const selected=articles.find(a=>a.url===chosen)??articles[0]??null;
 const key=JSON.stringify([category,selected?.url,selected?.title,selected?.image,brand?.owner_id,brand?.name,brand?.logo_url,brand?.whatsapp,revision]);
 useEffect(()=>{
  let cancelled=false;setOutput(null);setError("");setBusy(false);
  if(!selected||!brand)return;
  const digits=brand.whatsapp.replace(/\D/g,""),phone=(digits.length===10||digits.length===11)?"55"+digits:digits;
  if(phone.length<12||phone.length>15){setError("O WhatsApp da sua identidade visual ainda não está cadastrado corretamente. Atualize em Configurações.");return}
  setBusy(true);
  void (async()=>{
   try{
    const art=await renderArt({category,headline:selected.title,subtitle:"",brandName:brand.name,whatsapp:brand.whatsapp,logo:brand.logo_url,background:selected.image||""});
    if(cancelled)return;
    const caption=selected.title+"\n\nReceba as notícias em primeira mão: https://wa.me/"+phone+"\n\n"+(selected.source==="TMDB"?"Informações de lançamento (TMDB; datas sujeitas a mudanças): ":"Notícia original: ")+selected.url;
    setOutput({key,caption,...art});
   }catch(e){if(!cancelled)setError(e instanceof Error?e.message:"Não foi possível gerar a arte.")}
   finally{if(!cancelled)setBusy(false)}
  })();
  return ()=>{cancelled=true};
 },[key,category,selected,brand]);
 const preview=output?.key===key?output:null;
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
 {preview?<><img src={preview.png} className="w-full max-w-[540px] mx-auto rounded-xl" alt="Post de notícia com sua marca"/>
 {!preview.hasPhoto&&<p className="text-xs text-muted-foreground">Imagem da notícia indisponível para exportação. Fundo da categoria aplicado automaticamente.</p>}
 {!preview.hasLogo&&<p className="text-xs text-muted-foreground">Logo indisponível para exportação; iniciais da marca utilizadas.</p>}
 <div className="flex gap-2 flex-wrap"><Button onClick={()=>{const a=document.createElement("a");a.href=preview.png;a.download="stream-monitor-noticia.png";a.click()}}><Download className="mr-2 h-4 w-4"/>Baixar PNG</Button><Button variant="outline" onClick={async()=>{try{await navigator.clipboard.writeText(preview.caption);toast.success("Legenda copiada.")}catch{toast.error("Não foi possível copiar.")}}}><Copy className="mr-2 h-4 w-4"/>Copiar legenda</Button></div><Textarea readOnly value={preview.caption}/></>:<div className="aspect-[4/5] max-w-[540px] mx-auto rounded-lg border border-dashed flex items-center justify-center text-center p-5 text-sm text-muted-foreground">{busy?"Montando sua arte automaticamente...":"Prévia automática da notícia selecionada."}</div>}
 </Card>}
 <p className="text-xs text-muted-foreground">Beta exclusivo da administração. A matéria original ou referência TMDB fica na legenda. Datas de estreia podem mudar. Confira as condições de reutilização da imagem antes de publicar o post.</p>
 </div>
}
