import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Upload, Image as ImageIcon } from "lucide-react";
import { vitrineSession } from "@/lib/backend/selected/vitrine-session";

const ROOT="https://streammonitor-welcome-arts.victorsampaio133.workers.dev/arts/";
const items=[
 {id:"basquete",title:"Agenda de basquete",fallback:"/examples/demo-basquete.jpg"},
 {id:"filmes",title:"Filmes e séries",fallback:"/examples/vitrine-banner-lancamento-20261115.jpg"},
] as const;
type Item=(typeof items)[number];

function ArtEditor({item}:{item:Item}){
 const [file,setFile]=useState<File|null>(null);
 const [preview,setPreview]=useState("");
 const [version,setVersion]=useState(0);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [failed,setFailed]=useState(false);
 const input=useRef<HTMLInputElement>(null);
 useEffect(()=>{
  if(!file){setPreview("");return;}
  const url=URL.createObjectURL(file);setPreview(url);
  return()=>URL.revokeObjectURL(url);
 },[file]);
 async function save(){
  if(!file||busy)return;
  setBusy(true);setMessage("");setFailed(false);
  try{
   if(file.size<32||file.size>10*1024*1024)throw Error("Selecione uma imagem de até 10 MB.");
   const signature=new Uint8Array(await file.slice(0,16).arrayBuffer());
   const str=(a:number,b:number)=>String.fromCharCode(...signature.subarray(a,b));
   const type=signature[0]===255&&signature[1]===216&&signature[2]===255?"image/jpeg":[137,80,78,71,13,10,26,10].every((n,i)=>signature[i]===n)&&str(12,16)==="IHDR"?"image/png":str(0,4)==="RIFF"&&str(8,12)==="WEBP"?"image/webp":null;
   if(!type)throw Error("Use uma imagem JPG, PNG ou WebP.");
   const data=file.slice(0,file.size,type);
   const url=URL.createObjectURL(data);
   try{
    const img=new Image();await new Promise<void>((resolve,reject)=>{img.onload=()=>resolve();img.onerror=()=>reject(Error("Imagem inválida."));img.src=url;});
    if(img.naturalWidth<300||img.naturalHeight<300||img.naturalWidth*img.naturalHeight>40000000)throw Error("Use uma imagem de pelo menos 300 × 300 pixels e até 40 megapixels.");
   }finally{URL.revokeObjectURL(url);}
   const session=await vitrineSession();
   const r=await fetch(ROOT+item.id,{method:"PUT",headers:{...session.headers,"Content-Type":type},body:data,signal:AbortSignal.timeout(90000)});
   const result=await r.json().catch(()=>null);
   if(r.status===403)throw Error("Acesso exclusivo do administrador. Entre novamente se necessário.");
   if(!r.ok||result?.ok!==true||result.bytes!==file.size)throw Error("O armazenamento não confirmou a alteração.");
   setFile(null);if(input.current)input.current.value="";
   setVersion(Date.now());setMessage("Arte salva! A nova imagem será exibida na demonstração.");
  }catch(e){setFailed(true);setMessage(e instanceof Error?e.message:"Não foi possível salvar a arte.");}
  finally{setBusy(false);}
 }
 return <Card className="min-w-0 space-y-3 border-border p-4">
  <h3 className="text-base font-bold">{item.title}</h3>
  <div className="flex aspect-[4/5] max-h-[380px] items-center justify-center overflow-hidden rounded-xl bg-slate-950">
   <img key={preview||version} src={preview||ROOT+item.id+"?v="+version} alt={item.title} className="h-full w-full object-contain" onError={e=>{if(!e.currentTarget.dataset.fallback){e.currentTarget.dataset.fallback="1";e.currentTarget.src=item.fallback;}}}/>
  </div>
  <label className="block text-sm font-medium" htmlFor={"welcome-art-"+item.id}>Escolher nova imagem</label>
  <input ref={input} id={"welcome-art-"+item.id} type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} className="block w-full min-w-0 text-sm file:mr-2 file:rounded-lg file:border-0 file:bg-primary/10 file:px-3 file:py-2 file:text-foreground" onChange={e=>{setFile(e.target.files?.[0]??null);setMessage("");}}/>
  <Button className="w-full" disabled={!file||busy} onClick={()=>void save()}><Upload className="mr-2 h-4 w-4"/>{busy?"Salvando...":"Salvar nova arte"}</Button>
  {message&&<p role={failed?"alert":"status"} className={failed?"text-sm text-destructive":"text-sm text-emerald-500"}>{message}</p>}
 </Card>;
}
export function WelcomeArtAdmin(){
 return <section className="space-y-4">
  <div><h2 className="flex items-center gap-2 text-xl font-bold"><ImageIcon className="h-5 w-5"/> Artes de demonstração</h2><p className="mt-1 text-sm text-muted-foreground">Troque as imagens que aparecem na tela de boas-vindas após a ativação de aplicativos. A alteração é global e não muda os modelos de criação das vitrines.</p></div>
  <div className="grid gap-4 sm:grid-cols-2">{items.map(item=><ArtEditor key={item.id} item={item}/>)}</div>
  <p className="text-xs text-muted-foreground">JPG, PNG ou WebP, até 10 MB por imagem. Confira se possui autorização para usar o material.</p>
 </section>;
}
