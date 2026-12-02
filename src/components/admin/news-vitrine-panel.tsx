import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getCinematicBrands, type CinematicBrand } from "@/lib/vitrine-cinematic.functions";
import { legacyBearerHeaders } from "@/lib/backend/legacy-session";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Newspaper, Trophy, Film, Tv, Download, RefreshCw, Copy } from "lucide-react";
import { toast } from "sonner";

type Category="football"|"movie"|"series";
type Article={title:string;url:string;source:string;seenAt:string;image:string|null};
const categories=[{id:"football" as const,label:"Futebol",banner:"FUTEBOL EM DESTAQUE",icon:Trophy,color:"#19d9ff"},{id:"movie" as const,label:"Filmes",banner:"NOVIDADES NO CINEMA",icon:Film,color:"#ffca61"},{id:"series" as const,label:"Séries",banner:"SÉRIES EM DESTAQUE",icon:Tv,color:"#b7a0ff"}];
const fmt=(s:string)=>new Date(s).toLocaleString("pt-BR",{timeZone:"America/Fortaleza",day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});
const validUrl=(s:string)=>{try{return new URL(s).protocol==="https:"}catch{return false}};
async function loadNews(category:Category){
 const headers=await legacyBearerHeaders();
 const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
 if(!headers.Authorization||!key)throw Error("Entre novamente no painel.");
 const response=await fetch("https://streammonitor-news-vitrine.victorsampaio133.workers.dev/api/admin/news-vitrine?category="+category,{headers:{...headers,apikey:key},cache:"no-store",signal:AbortSignal.timeout(45000)});
 const body=await response.json().catch(()=>null) as {items:Article[];fetchedAt:number;category:Category;stale?:boolean;error?:string}|null;
 if(!response.ok||!body)throw Error(response.status===403?"Acesso exclusivo do administrador.":body?.error==="news_rate_limited"?"GDELT temporariamente limitou as consultas. Tente em alguns minutos ou use uma notícia manual.":body?.error==="auth_unavailable"?"Não foi possível validar a sessão. Entre novamente.":"Fonte de notícias temporariamente indisponível. Use a opção manual.");
 if(body.category!==category||!Array.isArray(body.items)||body.items.some(a=>!validUrl(a.url)||typeof a.title!=="string"))throw Error("Resposta de notícias inválida.");
 return body;
}
function image(src:string):Promise<HTMLImageElement>{
 return new Promise((resolve,reject)=>{
  const im=new Image();if(!src.startsWith("blob:"))im.crossOrigin="anonymous";
  const timer=window.setTimeout(()=>reject(Error("Tempo limite da imagem. Envie um arquivo autorizado.")),12000);
  im.onload=()=>{clearTimeout(timer);resolve(im)};im.onerror=()=>{clearTimeout(timer);reject(Error("A imagem não permite exportação. Envie um arquivo autorizado."))};im.src=src;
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
 const [photo,logo]=await Promise.all([input.background?image(input.background):null,input.logo?image(input.logo):null]);
 const bg=ctx.createLinearGradient(0,0,1080,1350);bg.addColorStop(0,"#153963");bg.addColorStop(.52,"#071529");bg.addColorStop(1,"#030a17");ctx.fillStyle=bg;ctx.fillRect(0,0,1080,1350);
 if(photo)cover(ctx,photo,0,0,1080,830);
 else {ctx.save();ctx.globalAlpha=.12;ctx.strokeStyle=color;ctx.lineWidth=3;for(let i=0;i<10;i++){ctx.beginPath();ctx.arc(920,310,90+i*65,0,Math.PI*2);ctx.stroke()}ctx.restore();ctx.fillStyle="rgba(255,255,255,.10)";ctx.font="900 148px Arial";ctx.textAlign="center";ctx.fillText(input.category==="football"?"FUTEBOL":input.category==="movie"?"CINEMA":"SÉRIES",540,380);ctx.textAlign="left";}
 const fade=ctx.createLinearGradient(0,360,0,885);fade.addColorStop(0,"rgba(3,10,23,0)");fade.addColorStop(.72,"rgba(3,10,23,.93)");fade.addColorStop(1,"#030a17");ctx.fillStyle=fade;ctx.fillRect(0,360,1080,525);
 ctx.fillStyle="rgba(3,10,23,.86)";ctx.fillRect(44,45,992,82);ctx.fillStyle=color;ctx.fillRect(44,45,8,82);
 ctx.font="800 34px Arial";ctx.fillText(banner,76,96);
 ctx.fillStyle=color;ctx.fillRect(46,653,9,340);
 const heading=fitted(ctx,input.headline.trim(),948,4,72,42,900);ctx.fillStyle="#ffffff";let y=705;
 for(const row of heading.rows){ctx.fillText(row,80,y);y+=heading.size*1.12}
 const sub=input.subtitle.trim();if(sub){const body=fitted(ctx,sub,948,3,32,24,400);ctx.fillStyle="#d2deef";y+=17;for(const row of body.rows){ctx.fillText(row,80,y);y+=body.size*1.2}}
 if(y>1118)throw Error("Reduza a manchete ou o resumo para caber no post.");
 ctx.fillStyle="#0b1b30";ctx.fillRect(0,1140,1080,210);ctx.fillStyle=color;ctx.fillRect(0,1140,1080,4);
 if(logo){const max=138,scale=Math.min(max/logo.naturalWidth,max/logo.naturalHeight);ctx.drawImage(logo,48+(max-logo.naturalWidth*scale)/2,1172+(max-logo.naturalHeight*scale)/2,logo.naturalWidth*scale,logo.naturalHeight*scale)}
 else {ctx.fillStyle=color;ctx.beginPath();ctx.arc(116,1241,64,0,Math.PI*2);ctx.fill();ctx.fillStyle="#061326";ctx.font="900 42px Arial";ctx.textAlign="center";ctx.fillText((input.brandName||"R").slice(0,2).toUpperCase(),116,1255);ctx.textAlign="left";}
 ctx.fillStyle="#fff";const bn=fitted(ctx,input.brandName||"Minha revenda",800,1,32,20,800);ctx.fillText(bn.rows[0],218,1201);
 ctx.fillStyle="#65e49b";ctx.font="800 38px Arial";ctx.fillText("WhatsApp "+input.whatsapp,218,1251);ctx.fillStyle="#d3e0f0";ctx.font="400 27px Arial";ctx.fillText("Receba as notícias em primeira mão",218,1291);
 return canvas.toDataURL("image/png");
}
export function NewsVitrinePanel(){
 const [category,setCategory]=useState<Category>("football"),[selected,setSelected]=useState<Article|null>(null),[headline,setHeadline]=useState(""),[subtitle,setSubtitle]=useState(""),[brand,setBrand]=useState<CinematicBrand|null>(null),[name,setName]=useState("Minha Revenda"),[phone,setPhone]=useState(""),[logo,setLogo]=useState(""),[localPhoto,setLocalPhoto]=useState(""),[localLogo,setLocalLogo]=useState(""),[allowPhoto,setAllowPhoto]=useState(false),[output,setOutput]=useState<{png:string;caption:string}|null>(null),[busy,setBusy]=useState(false),[manualTitle,setManualTitle]=useState(""),[manualUrl,setManualUrl]=useState("");
 const urls=useRef<string[]>([]);
 useEffect(()=>()=>{for(const u of urls.current)URL.revokeObjectURL(u)},[]);
 const brands=useQuery({queryKey:["news-vitrine-admin-brands"],queryFn:()=>getCinematicBrands(),retry:0,staleTime:300000});
 const news=useQuery({queryKey:["news-vitrine-admin",category],queryFn:()=>loadNews(category),retry:0,staleTime:15*60000,refetchInterval:15*60000});
 function chooseBrand(b:CinematicBrand){setBrand(b);setName(b.name);setPhone(b.whatsapp||"");setLogo(b.logo_url||"");setLocalLogo("");setOutput(null)}
 useEffect(()=>{if(!brand&&brands.data?.brands.length)chooseBrand(brands.data.brands[0])},[brands.data,brand]);
 function chooseArticle(a:Article){setSelected(a);setHeadline(a.title);setSubtitle("");setAllowPhoto(false);setLocalPhoto("");setOutput(null)}
 function upload(file:File|undefined,target:"background"|"logo"){
  if(!file)return;if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>10*1024*1024){toast.error("Use PNG, JPG ou WebP de até 10 MB.");return}
  const url=URL.createObjectURL(file);urls.current.push(url);if(target==="logo")setLocalLogo(url);else setLocalPhoto(url);setOutput(null);
 }
 async function generate(){
  if(!selected||!headline.trim()||!name.trim()||phone.replace(/\D/g,"").length<10){toast.error("Selecione uma notícia, informe a marca e um WhatsApp válido.");return;}
  setBusy(true);setOutput(null);
  try{
   const background=localPhoto||(allowPhoto&&selected.image?selected.image:"");
   const png=await renderArt({category,headline,subtitle,brandName:name,whatsapp:phone.slice(0,24),logo:localLogo||logo,background});
   const caption=headline+"\n"+(subtitle?subtitle+"\n":"")+"\nReceba as notícias em primeira mão: https://wa.me/"+phone.replace(/\D/g,"")+"\n\nNotícia original: "+selected.url;
   setOutput({png,caption});toast.success("Arte pronta para conferir.");
  }catch(e){toast.error(e instanceof Error?e.message:"Falha ao gerar arte.");}finally{setBusy(false)}
 }
 return <div className="space-y-5">
 <Card className="p-5 sm:p-6 space-y-3"><div className="flex items-center gap-3"><Newspaper className="h-7 w-7 text-primary"/><div><h2 className="text-xl font-bold">Vitrine de Notícias · Beta Admin</h2><p className="text-sm text-muted-foreground">Posts 1080 × 1350 • Futebol, filmes e séries • Exclusivo para administração</p></div></div>
 <div className="grid grid-cols-3 gap-2">{categories.map(c=><Button key={c.id} variant={category===c.id?"default":"outline"} onClick={()=>{setCategory(c.id);setSelected(null);setHeadline("");setSubtitle("");setOutput(null);setLocalPhoto("");setAllowPhoto(false)}}><c.icon className="h-4 w-4 mr-1"/>{c.label}</Button>)}</div>
 <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-muted-foreground">{news.data?"Consulta: "+fmt(new Date(news.data.fetchedAt).toISOString()):"Notícias indexadas nos últimos 3 dias"}</p><Button size="sm" variant="outline" disabled={news.isFetching} onClick={()=>news.refetch()}><RefreshCw className="h-4 w-4 mr-1"/>Atualizar</Button></div>
 {news.data?.stale&&<p className="text-amber-400 text-sm">Última consulta disponível; confirme a data antes de postar.</p>}{news.isPending&&<p>Consultando notícias reais...</p>}{news.isError&&<p role="alert" className="text-destructive">{(news.error as Error).message}</p>}
 {news.data?.items.length===0&&<p className="text-muted-foreground">Nenhuma notícia encontrada nesta consulta.</p>}
 <div className="max-h-[420px] overflow-auto space-y-2">{news.data?.items.map(a=><div key={a.url} className={"rounded-xl border p-3 "+(selected?.url===a.url?"border-primary bg-primary/10":"border-border")}><button className="block w-full text-left font-semibold text-sm" onClick={()=>chooseArticle(a)}>{a.title}</button><p className="text-xs text-muted-foreground mt-1">Indexada {fmt(a.seenAt)} · {a.source}</p><a className="text-xs underline text-primary" href={a.url} target="_blank" rel="noopener noreferrer">Conferir notícia original</a></div>)}</div>
 <details className="rounded-lg border p-3"><summary className="cursor-pointer font-medium">Adicionar notícia manualmente</summary><div className="mt-3 space-y-2"><Input placeholder="Manchete conferida na matéria" value={manualTitle} maxLength={180} onChange={e=>setManualTitle(e.target.value)}/><Input placeholder="Link HTTPS da notícia original" value={manualUrl} onChange={e=>setManualUrl(e.target.value)}/><Button variant="outline" onClick={()=>{if(!manualTitle.trim()||!validUrl(manualUrl)){toast.error("Informe uma manchete e um link HTTPS válido.");return}chooseArticle({title:manualTitle.trim(),url:manualUrl,source:new URL(manualUrl).hostname,seenAt:new Date().toISOString(),image:null});}}>Usar notícia manual</Button></div></details>
 </Card>
 {selected&&<div className="grid gap-4 xl:grid-cols-2"><Card className="p-5 space-y-4"><h3 className="font-semibold">Personalizar post</h3>
 <label className="block text-sm">Marca cadastrada<select className="mt-1 w-full rounded-md border bg-background p-2" value={brand?.owner_id||""} onChange={e=>{const b=brands.data?.brands.find(x=>x.owner_id===e.target.value);if(b)chooseBrand(b)}}><option value="">Personalização manual</option>{brands.data?.brands.map(b=><option key={b.owner_id} value={b.owner_id}>{b.name}</option>)}</select></label>
 {brands.isError&&<p className="text-xs text-muted-foreground">Não foi possível carregar as marcas. Preencha manualmente.</p>}
 <label className="block text-sm">Nome da revenda<Input value={name} maxLength={70} onChange={e=>{setName(e.target.value);setOutput(null)}}/></label>
 <label className="block text-sm">WhatsApp (com DDI)<Input value={phone} maxLength={24} onChange={e=>{setPhone(e.target.value);setOutput(null)}}/></label>
 <label className="block text-sm">Logo alternativa (opcional)<Input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>upload(e.target.files?.[0],"logo")}/></label>
 <label className="block text-sm">Manchete<Textarea value={headline} maxLength={180} onChange={e=>{setHeadline(e.target.value);setOutput(null)}}/></label>
 <label className="block text-sm">Resumo opcional (confira na matéria)<Textarea value={subtitle} maxLength={140} onChange={e=>{setSubtitle(e.target.value);setOutput(null)}}/></label>
 {selected.image&&<label className="flex gap-2 items-start text-sm"><input type="checkbox" checked={allowPhoto} onChange={e=>{setAllowPhoto(e.target.checked);setOutput(null)}}/>Tenho autorização para usar a imagem da notícia como fundo.</label>}
 <label className="block text-sm">Imagem de fundo autorizada (alternativa)<Input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>upload(e.target.files?.[0],"background")}/></label>
 <p className="text-xs text-muted-foreground">Sem imagem autorizada, o post usa um fundo gráfico. A fonte e o link ficam na legenda, não na arte. Revise a manchete antes de compartilhar.</p>
 <Button className="w-full" disabled={busy} onClick={generate}>{busy?"Gerando...":"Gerar arte para post"}</Button>
 </Card><Card className="p-4 space-y-3"><h3 className="font-semibold">Prévia</h3>{output?<><img src={output.png} className="w-full rounded-lg" alt="Prévia da arte de notícia"/><div className="flex gap-2 flex-wrap"><Button onClick={()=>{const a=document.createElement("a");a.href=output.png;a.download="stream-monitor-noticia.png";a.click()}}><Download className="mr-2 h-4 w-4"/>PNG</Button><Button variant="outline" onClick={async()=>{try{await navigator.clipboard.writeText(output.caption);toast.success("Legenda copiada.")}catch{toast.error("Não foi possível copiar.")}}}><Copy className="mr-2 h-4 w-4"/>Copiar legenda</Button></div><Textarea readOnly value={output.caption}/></>:<div className="aspect-[4/5] rounded-lg border border-dashed flex items-center justify-center text-sm text-muted-foreground">Gere a arte para conferir o resultado.</div>}</Card></div>}
 <p className="text-xs text-muted-foreground">Notícias localizadas pelo <a className="underline" href="https://www.gdeltproject.org/" target="_blank" rel="noopener noreferrer">GDELT Project</a>. Nenhum envio automático, nenhuma liberação aos assinantes.</p>
 </div>
}
