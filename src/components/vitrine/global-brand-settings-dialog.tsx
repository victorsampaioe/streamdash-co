import {useState,useRef,useEffect} from "react";
import {useRouteContext} from "@tanstack/react-router";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {useServerFn} from "@tanstack/react-start";
import {ImagePlus,CheckCircle2,RefreshCw,MessageCircle} from "lucide-react";
import {toast} from "sonner";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {getCinematicBannerBrand} from "@/lib/vitrine-cinematic.functions";
import {saveGlobalVitrineLogo,saveGlobalVitrineWhatsapp,normalizeBrandWhatsapp,refreshGlobalVitrineBrand} from "@/lib/vitrine-global-brand";

export function GlobalBrandSettingsDialog({open,onOpenChange}:{open:boolean;onOpenChange:(open:boolean)=>void}){
 const {user}=useRouteContext({from:"/_authenticated"});
 const qc=useQueryClient();
 const loadBrand=useServerFn(getCinematicBannerBrand);
 const brandKey=["vitrine-global-brand",user.id] as const;
 const brand=useQuery({queryKey:brandKey,queryFn:()=>loadBrand(),enabled:open,staleTime:0,refetchOnMount:"always",retry:false});
 const current=brand.data?.brands?.find(b=>b.owner_id===user.id);
 const [saving,setSaving]=useState(false);
 const busy=useRef(false);
 const fileInput=useRef<HTMLInputElement>(null);
 const [error,setError]=useState("");
 const [saved,setSaved]=useState(false);
 const [imageError,setImageError]=useState(false);
 const [phone,setPhone]=useState("");
 const [phoneSaving,setPhoneSaving]=useState(false);
 const [phoneMsg,setPhoneMsg]=useState<{ok:boolean;text:string}|null>(null);
 useEffect(()=>{if(open)setPhone(current?.whatsapp??"");},[open,current?.whatsapp]);
 const phoneInvalid=normalizeBrandWhatsapp(phone)===false;
 async function savePhone(){
  if(!current||phoneSaving||busy.current)return;
  setPhoneSaving(true);setPhoneMsg(null);
  try{
   const saved=await saveGlobalVitrineWhatsapp(phone,user.id);
   if(saved)qc.setQueryData<typeof brand.data>(brandKey,old=>old?{...old,brands:old.brands.map(b=>b.owner_id===user.id?{...b,whatsapp:saved}:b) as typeof old.brands}:old);
   refreshGlobalVitrineBrand(qc);
   setPhoneMsg({ok:true,text:saved?"WhatsApp padrão salvo para todas as artes.":"WhatsApp padrão removido."});
   toast.success(saved?"WhatsApp padrão salvo para todas as artes.":"WhatsApp padrão removido.");
  }catch(e){setPhoneMsg({ok:false,text:e instanceof Error?e.message:"Não foi possível salvar o WhatsApp."});}
  finally{setPhoneSaving(false);}
 }
 const hasLogo=!!current?.logo_url&&!/^\/?favicon\.ico$/i.test(current.logo_url);
 async function upload(file?:File){
  if(!file||!current||busy.current)return;
  busy.current=true;setSaving(true);setError("");setSaved(false);
  try{
   const logo=await saveGlobalVitrineLogo(file,user.id);
   qc.setQueryData<typeof brand.data>(brandKey,old=>old?{...old,brands:old.brands.map(b=>b.owner_id===user.id?{...b,logo_url:logo}:b) as typeof old.brands}:old);
   setImageError(false);setSaved(true);
   refreshGlobalVitrineBrand(qc);
   toast.success("Logo padrão salva para todas as vitrines.");
  }catch(e){setError(e instanceof Error?e.message:"Não foi possível salvar sua logo.");}
  finally{busy.current=false;setSaving(false);if(fileInput.current)fileInput.current.value="";}
 }
 return <Dialog open={open} onOpenChange={value=>{if(!busy.current)onOpenChange(value);}}>
  <DialogContent className="max-h-[90dvh] w-[calc(100%-24px)] overflow-y-auto rounded-2xl sm:max-w-md" onEscapeKeyDown={e=>{if(busy.current)e.preventDefault();}} onInteractOutside={e=>{if(busy.current)e.preventDefault();}}>
   <DialogHeader>
    <DialogTitle className="flex items-center gap-2"><ImagePlus className="h-5 w-5 text-primary"/> Identidade visual</DialogTitle>
    <DialogDescription>Cadastre sua logo e seu WhatsApp uma vez para usar automaticamente em todas as artes, banners e vídeos da sua conta.</DialogDescription>
   </DialogHeader>
   {brand.isPending?<p role="status" className="py-6 text-center text-sm text-muted-foreground">Consultando sua identidade...</p>:brand.isError||!current?<div className="space-y-3 rounded-xl border p-4 text-sm"><p role="alert">Não foi possível carregar sua identidade. Confirme se sua assinatura está ativa.</p><Button variant="outline" onClick={()=>void brand.refetch()}><RefreshCw className="mr-2 h-4 w-4"/> Tentar novamente</Button></div>:<>
    <div className="flex items-center gap-4 rounded-xl border bg-muted/20 p-4">
     <div className="grid h-20 w-24 shrink-0 place-items-center rounded-lg border bg-background p-2">
      {hasLogo&&!imageError?<img key={current.logo_url} src={current.logo_url} alt="Sua logo padrão" className="max-h-full max-w-full object-contain" onError={()=>setImageError(true)}/>:<ImagePlus className="h-7 w-7 text-muted-foreground"/>}
     </div>
     <div className="min-w-0"><p className="break-words font-semibold">{current.name}</p><p className="text-xs text-muted-foreground">{hasLogo?"Logo padrão cadastrada":"Nenhuma logo própria cadastrada"}</p>{current.whatsapp&&<p className="mt-1 text-xs text-muted-foreground">WhatsApp: {current.whatsapp}</p>}</div>
    </div>
    <div className="space-y-2">
     <label htmlFor="global-brand-file" className="block text-sm font-semibold">Enviar ou trocar logo padrão</label>
     <input ref={fileInput} id="global-brand-file" type="file" accept="image/png,image/jpeg,image/webp" disabled={saving} className="block w-full rounded-lg border p-2 text-xs file:mr-2 file:rounded-md file:border-0 file:bg-primary/15 file:px-3 file:py-2 file:font-semibold file:text-primary" onChange={e=>void upload(e.target.files?.[0])}/>
     <p className="text-xs text-muted-foreground">PNG transparente recomendado. JPG ou WebP também aceitos, até 3 MB. Ao selecionar o arquivo, ele será salvo como padrão na sua conta.</p>
     {saving&&<p role="status" className="text-sm text-primary">Salvando sua logo...</p>}
     {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
     {saved&&<p role="status" className="flex items-center gap-2 text-sm font-medium text-emerald-500"><CheckCircle2 className="h-4 w-4"/> Logo padrão salva com sucesso.</p>}
    </div>
    <div className="space-y-2 rounded-xl border p-4">
     <label htmlFor="global-brand-whatsapp" className="flex items-center gap-2 text-sm font-semibold"><MessageCircle className="h-4 w-4 text-emerald-500"/> WhatsApp padrão das artes</label>
     <div className="flex gap-2">
      <Input id="global-brand-whatsapp" type="tel" inputMode="tel" autoComplete="tel" placeholder="DDD + número, ex.: 85 99999-9999" maxLength={20} value={phone} disabled={phoneSaving||saving} onChange={e=>{setPhone(e.target.value.replace(/[^\d\s()+-]/g,""));setPhoneMsg(null);}} onKeyDown={e=>{if(e.key==="Enter"&&!phoneInvalid)void savePhone();}} className="h-11"/>
      <Button className="h-11 shrink-0" disabled={phoneSaving||saving||phoneInvalid} onClick={()=>void savePhone()}>{phoneSaving?"Salvando...":"Salvar"}</Button>
     </div>
     <p className="text-xs text-muted-foreground">Esse número aparece automaticamente nas artes dos seus clientes. Você ainda pode trocar em uma arte específica, se quiser.</p>
     {phoneInvalid&&<p className="text-xs text-amber-500">Informe o número com DDD (10 a 13 dígitos).</p>}
     {phoneMsg&&<p role={phoneMsg.ok?"status":"alert"} className={phoneMsg.ok?"flex items-center gap-2 text-sm font-medium text-emerald-500":"text-sm text-destructive"}>{phoneMsg.ok&&<CheckCircle2 className="h-4 w-4"/>}{phoneMsg.text}</p>}
    </div>
    <div className="rounded-xl border p-3 text-xs leading-6 text-muted-foreground">Aplicada em Futebol, Basquete, UFC, Vitrine IA, Vitrine Banner e Vitrine Vídeos. As artes já baixadas não são alteradas.</div>
   </>}
   <Button variant="outline" disabled={saving} onClick={()=>onOpenChange(false)}>Fechar</Button>
  </DialogContent>
 </Dialog>;
}
