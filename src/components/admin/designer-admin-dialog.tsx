import {useState,useRef,useEffect} from "react";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {supabase} from "@/integrations/supabase/client";
import {isAdminMaster} from "@/lib/permissions";

const field="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm";
const btn="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50";
const API="https://streammonitor-designer-admin-api.victorsampaio133.workers.dev/generate";
type Kind="art"|"logo";
function fitted(ctx:CanvasRenderingContext2D,s:string,x:number,y:number,max:number,size:number,color:string,weight=800){
 if(!s)return;ctx.textAlign="center";ctx.fillStyle=color;ctx.font=weight+" "+size+"px system-ui";while(size>12&&ctx.measureText(s).width>max){size-=2;ctx.font=weight+" "+size+"px system-ui"}ctx.fillText(s,x,y);
}
function imageFit(ctx:CanvasRenderingContext2D,img:HTMLImageElement,x:number,y:number,w:number,h:number,cover=false){
 const scale=(cover?Math.max:Math.min)(w/img.naturalWidth,h/img.naturalHeight);
 ctx.drawImage(img,x+(w-img.naturalWidth*scale)/2,y+(h-img.naturalHeight*scale)/2,img.naturalWidth*scale,img.naturalHeight*scale);
}
export function DesignerAdminDialog({open,onOpenChange}:{open:boolean;onOpenChange:(v:boolean)=>void}){
 const [kind,setKind]=useState<Kind>("art"),[style,setStyle]=useState("premium"),[format,setFormat]=useState("story"),[color,setColor]=useState("#2563eb"),[brief,setBrief]=useState(""),[brand,setBrand]=useState("Stream Monitor"),[title,setTitle]=useState("ENTRETENIMENTO SEM LIMITES"),[slogan,setSlogan]=useState(""),[price,setPrice]=useState(""),[contact,setContact]=useState("");
 const [visual,setVisual]=useState<{kind:Kind;img:HTMLImageElement;model:string}|null>(null),[logo,setLogo]=useState<HTMLImageElement|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const canvas=useRef<HTMLCanvasElement>(null),lock=useRef(false);
 const active=visual?.kind===kind?visual:null;
 useEffect(()=>{
  if(!open||!active||!canvas.current)return;
  const c=canvas.current,ctx=c.getContext("2d");if(!ctx)return;
  const [w,h]=kind==="logo"?[1024,1024]:format==="story"?[1080,1920]:format==="portrait"?[1080,1350]:[1080,1080];
  c.width=w;c.height=h;ctx.fillStyle="#080e1a";ctx.fillRect(0,0,w,h);
  if(kind==="logo"){imageFit(ctx,active.img,w*.12,h*.035,w*.76,h*.71);fitted(ctx,brand,w/2,h*.83,w*.9,w*.083,"#fff");fitted(ctx,slogan,w/2,h*.9,w*.85,w*.037,"#cbd5e1",500)}
  else{imageFit(ctx,active.img,0,0,w,h,true);const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,"#06101bd9");g.addColorStop(.35,"#06101b00");g.addColorStop(.55,"#06101b33");g.addColorStop(1,"#050915f5");ctx.fillStyle=g;ctx.fillRect(0,0,w,h);if(logo)imageFit(ctx,logo,w*.35,h*.035,w*.30,h*.12);else fitted(ctx,brand,w/2,h*.1,w*.9,w*.055,"#fff");ctx.fillStyle=color;ctx.fillRect(w*.42,h*.59,w*.16,w*.009);fitted(ctx,title,w/2,h*.67,w*.9,w*.085,"#fff");fitted(ctx,slogan,w/2,h*.73,w*.88,w*.041,"#e2e8f0",500);fitted(ctx,price,w/2,h*.83,w*.88,w*.1,"#fff");if(contact){ctx.fillStyle=color;ctx.fillRect(w*.12,h*.88,w*.76,h*.07);fitted(ctx,contact,w/2,h*.927,w*.68,w*.045,"#fff")}}
 },[open,active,kind,format,color,brand,title,slogan,price,contact,logo]);
 async function generate(){
  if(lock.current)return;lock.current=true;setBusy(true);setError("");
  try{
   const {data:{session},error:authError}=await supabase.auth.getSession();
   if(authError||!session?.access_token||!isAdminMaster(session.user.email))throw Error("Sessão administrativa inválida. Entre novamente.");
   const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;if(!key)throw Error("Autenticação indisponível.");
   const r=await fetch(API,{method:"POST",credentials:"omit",redirect:"error",headers:{Authorization:"Bearer "+session.access_token,apikey:key,"Content-Type":"application/json"},body:JSON.stringify({kind,format,style,color,brief})});
   const data=await r.json().catch(()=>({}));if(!r.ok)throw Error(data.error||"Erro na geração ("+r.status+").");
   if(typeof data.image!=="string"||!/^data:image\/(png|jpeg);base64,/.test(data.image))throw Error("Imagem inválida.");
   const img=new Image();img.src=data.image;await img.decode();setVisual({kind,img,model:String(data.model||"Cloudflare AI")});
  }catch(e){setError(e instanceof Error?e.message:"Falha na geração.")}finally{lock.current=false;setBusy(false)}
 }
 async function loadLogo(file?:File){
  if(!file){setLogo(null);return}if(file.size>5*1024*1024||!["image/png","image/jpeg","image/webp"].includes(file.type)){setError("Envie PNG, JPG ou WebP de até 5 MB.");return}
  const url=URL.createObjectURL(file);try{const img=new Image();img.src=url;await img.decode();setLogo(img);setError("")}catch{setError("Logo inválida.")}finally{URL.revokeObjectURL(url)}
 }
 function download(){canvas.current?.toBlob(blob=>{if(!blob)return;const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="stream-designer-"+kind+".png";a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)},"image/png")}
 return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[92dvh] w-[96vw] max-w-5xl overflow-y-auto"><DialogHeader><DialogTitle>Designer IA Pro · Beta</DialogTitle><DialogDescription>Laboratório exclusivo do administrador master. Imagens geradas pela Cloudflare.</DialogDescription></DialogHeader>
 <div className="grid gap-5 md:grid-cols-2"><section className="space-y-3">
 <label className="block text-sm font-medium">Ferramenta<select className={field} disabled={busy} value={kind} onChange={e=>setKind(e.target.value as Kind)}><option value="art">Arte promocional</option><option value="logo">Gerador de logo</option></select></label>
 <label className="block text-sm font-medium">Marca<input className={field} maxLength={45} value={brand} onChange={e=>setBrand(e.target.value)}/></label>
 <label className="block text-sm font-medium">Estilo<select className={field} value={style} onChange={e=>setStyle(e.target.value)}><option value="premium">Premium cinematográfico</option><option value="tech">Tecnológico neon</option><option value="luxury">Luxo preto e dourado</option><option value="minimal">Minimalista</option><option value="mascot">Mascote 3D</option><option value="sport">Esportivo</option></select></label>
 <div className="grid grid-cols-2 gap-3"><label className="block text-sm font-medium">Cor<input type="color" className={field+" h-10"} value={color} onChange={e=>setColor(e.target.value)}/></label>{kind==="art"&&<label className="block text-sm font-medium">Formato<select className={field} value={format} onChange={e=>setFormat(e.target.value)}><option value="story">Status / Stories</option><option value="square">Quadrado</option><option value="portrait">Feed vertical</option></select></label>}</div>
 <label className="block text-sm font-medium">Visual desejado<textarea className={field} maxLength={500} rows={3} value={brief} onChange={e=>setBrief(e.target.value)} placeholder="Descreva o visual da arte ou do símbolo da marca"/></label>
 {kind==="art"&&<><label className="block text-sm font-medium">Título<input className={field} maxLength={60} value={title} onChange={e=>setTitle(e.target.value)}/></label><div className="grid grid-cols-2 gap-3"><label className="block text-sm font-medium">Preço<input className={field} maxLength={30} value={price} onChange={e=>setPrice(e.target.value)}/></label><label className="block text-sm font-medium">WhatsApp / chamada<input className={field} maxLength={55} value={contact} onChange={e=>setContact(e.target.value)}/></label></div><label className="block text-sm font-medium">Logo própria (opcional)<input type="file" accept="image/png,image/jpeg,image/webp" className={field} onChange={e=>void loadLogo(e.target.files?.[0])}/></label></>}
 <label className="block text-sm font-medium">Slogan / subtítulo<input className={field} maxLength={75} value={slogan} onChange={e=>setSlogan(e.target.value)}/></label>
 <button className={btn+" w-full"} disabled={busy} onClick={()=>void generate()}>{busy?"Gerando imagem…":"Gerar com IA"}</button>{error&&<p role="alert" className="text-sm text-red-400">{error}</p>}
 </section><section className="rounded-xl border border-border bg-muted/20 p-3"><h3 className="font-semibold">Prévia</h3><p className="my-2 text-xs text-muted-foreground">{active?active.model+" · Edite os textos sem gerar novamente.":"Sua arte aparecerá aqui."}</p><canvas ref={canvas} className={"mx-auto max-h-[55dvh] max-w-full rounded-lg object-contain "+(!active?"hidden":"")}/><button className={btn+" mt-3 w-full"} disabled={!active} onClick={download}>Baixar PNG</button></section></div></DialogContent></Dialog>
}
