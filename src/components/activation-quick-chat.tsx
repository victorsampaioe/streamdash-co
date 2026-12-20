import {useRef,useState} from "react";
import {Camera,MessageCircle,Send,X} from "lucide-react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {activationIdentifierKind,normalizeActivationIdentifier,normalizeIboMac} from "@/lib/activation-identifier";

type App={id:string;name:string;module:string|null;priceCents:number|null;logoUrl:string|null};
export function extractChatMac(text:string){
 const found=text.match(/(?<![0-9a-z])(?:[0-9a-z]{2}(?:[:-])){5}[0-9a-z]{2}(?![0-9a-z])|(?<![0-9a-z])[0-9a-f]{12}(?![0-9a-z])/gi)||[];
 return [...new Set(found.map(normalizeIboMac).filter((v):v is string=>!!v))];
}
const norm=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const brl=(n:number|null)=>n==null?"Indisponível":(n/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export function MacPhotoButton({read,onMac,disabled=false}:{read:(file:File)=>Promise<string>;onMac:(mac:string)=>void;disabled?:boolean}){
 const [busy,setBusy]=useState(false),[error,setError]=useState("");const input=useRef<HTMLInputElement>(null);
 return <div className="space-y-1"><input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={async e=>{const file=e.target.files?.[0];e.target.value="";if(!file)return;setBusy(true);setError("");try{onMac(await read(file));}catch(err){setError(err instanceof Error?err.message:"Não foi possível ler o MAC.");}finally{setBusy(false);}}}/><Button type="button" variant="outline" disabled={disabled||busy} onClick={()=>input.current?.click()} className="w-full gap-2"><Camera size={17}/>{busy?"Lendo MAC…":"Enviar foto do MAC"}</Button>{error&&<p role="alert" className="text-xs text-amber-400">{error}</p>}</div>;
}
export function ActivationQuickChat({apps,read,onReview,enabled}:{apps:App[];read:(file:File)=>Promise<string>;onReview:(app:App,mac:string)=>void;enabled:boolean}){
 const [open,setOpen]=useState(false),[text,setText]=useState(""),[mac,setMac]=useState(""),[app,setApp]=useState<App|null>(null),[choices,setChoices]=useState<App[]>([]),[log,setLog]=useState<{who:"you"|"bot";text:string}[]>([]);
 const add=(who:"you"|"bot",text:string)=>setLog(prev=>[...prev,{who,text}].slice(-20));
 const eligible=apps.filter(a=>(a.priceCents??0)>0&&activationIdentifierKind(a.id)!=="email");
 const clouddy=apps.find(a=>(a.priceCents??0)>0&&activationIdentifierKind(a.id)==="email");
 function openClouddy(){if(!clouddy)return;setText("");setLog([]);setOpen(false);onReview(clouddy,"");}
 function send(){
  if(clouddy&&/\bclouddy\b/i.test(text)){openClouddy();return;}
  const v=text.trim();if(!v)return;setText("");add("you",v);
  const ids=extractChatMac(v);if(ids.length>1){setMac("");add("bot","Encontrei mais de um MAC. Envie somente o MAC correto.");return;}
  if(ids.length===1)setMac(ids[0]);
  const query=norm(v.replace(/(?:[0-9a-z]{2}[:-]){5}[0-9a-z]{2}|\b[0-9a-f]{12}\b/gi,"").replace(/\b(?:quero|ativar|ativa|o|a|um|uma|app|aplicativo|mac|por|favor|com|para|pagar|pix|saldo)\b/gi," "));
  if(query){
   const exact=eligible.filter(a=>norm(a.name)===query),matches=exact.length?exact:eligible.filter(a=>norm(a.name).includes(query)||(" "+query+" ").includes(" "+norm(a.name)+" "));
   setApp(null);setChoices(matches.slice(0,12));
   add("bot",matches.length?"Escolha a versão exata do aplicativo abaixo.":"Não encontrei esse aplicativo. Digite o nome completo ou use o catálogo.");
  }else if(ids.length)add("bot","MAC identificado: "+ids[0]+". Confira na tela do aparelho.");
  else add("bot","Digite o nome do aplicativo, por exemplo SmartOne, ou envie uma foto do MAC.");
 }
 return <section className="rounded-2xl border border-cyan-400/25 bg-gradient-to-br from-[#112641] to-[#071322] p-4 text-slate-100">
 <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="flex items-center gap-2 text-lg font-bold"><MessageCircle className="text-cyan-400" size={21}/> Chat de ativação</h2><p className="text-xs text-slate-300">Peça uma ativação por mensagem ou envie a foto do MAC.</p></div><Button type="button" disabled={!enabled} onClick={()=>setOpen(v=>!v)}>{open?<><X size={16}/> Fechar chat</>:"Abrir chat"}</Button></div>
 {open&&enabled&&<div className="mt-4 space-y-3">{clouddy&&<div className="space-y-2"><p className="text-xs text-slate-300">Para Clouddy, use o formulário seguro. Não envie senhas pelo chat.</p><Button type="button" variant="outline" onClick={openClouddy}>Ativar Clouddy no formulário seguro</Button></div>}<div className="max-h-56 space-y-2 overflow-auto rounded-xl bg-black/25 p-3" aria-live="polite"><p className="rounded-lg bg-slate-800 p-2 text-sm">Olá! Qual aplicativo deseja ativar? Você pode enviar o nome, o MAC ou uma foto da TV. Nenhum pagamento será realizado sem sua confirmação.</p>{log.map((m,i)=><p key={i} className={"w-fit max-w-[90%] break-words rounded-lg p-2 text-sm "+(m.who==="you"?"ml-auto bg-blue-700":"bg-slate-800")}>{m.text}</p>)}</div>
 <form className="flex gap-2" onSubmit={e=>{e.preventDefault();send();}}><Input maxLength={160} autoComplete="off" value={text} onChange={e=>setText(e.target.value)} placeholder="Ex.: ativar SmartOne AA:BB:CC:DD:EE:FF"/><Button type="submit" aria-label="Enviar mensagem" disabled={!text.trim()}><Send size={16}/></Button></form>
 <MacPhotoButton read={read} onMac={v=>{setMac(v);add("bot","MAC lido na foto: "+v+". Confira todos os caracteres.");}}/>
 {choices.length>0&&<div className="grid gap-2 sm:grid-cols-2">{choices.map(a=><Button type="button" variant={app?.id===a.id?"default":"outline"} key={a.id} className="h-auto min-h-10 justify-start whitespace-normal text-left" onClick={()=>{setApp(a);setChoices([]);add("bot",a.name+" — "+brl(a.priceCents)+". Confira o aplicativo e o MAC.");}}>{a.logoUrl&&<img src={a.logoUrl} alt="" className="mr-2 h-7 w-7 object-contain"/>}{a.name} · {brl(a.priceCents)}</Button>)}</div>}
 <div className="space-y-2 rounded-xl border border-cyan-400/20 p-3"><p className="text-sm font-bold">Dados para conferência</p><p className="text-xs">Aplicativo: {app?.name||"Escolha pelo chat"}</p><label className="text-xs">MAC (editável)<Input className="mt-1 font-mono" value={mac} maxLength={23} onChange={e=>setMac(e.target.value)}/></label><Button type="button" className="w-full" disabled={!app||!normalizeActivationIdentifier(app.id,mac)} onClick={()=>{const id=app&&normalizeActivationIdentifier(app.id,mac);if(app&&id)onReview(app,id);}}>Conferir e escolher pagamento</Button></div></div>}
 </section>;
}
