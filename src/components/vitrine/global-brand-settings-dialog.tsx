import {useState,useRef} from "react";
import {useRouteContext} from "@tanstack/react-router";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {useServerFn} from "@tanstack/react-start";
import {ImagePlus,CheckCircle2,RefreshCw} from "lucide-react";
import {toast} from "sonner";
import {Button} from "@/components/ui/button";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {getCinematicBannerBrand} from "@/lib/vitrine-cinematic.functions";
import {saveGlobalVitrineLogo,refreshGlobalVitrineBrand} from "@/lib/vitrine-global-brand";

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
    <DialogDescription>Cadastre sua logo uma vez para usar automaticamente em todas as artes, banners e vídeos da sua conta.</DialogDescription>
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
    <div className="rounded-xl border p-3 text-xs leading-6 text-muted-foreground">Aplicada em Futebol, Basquete, UFC, Vitrine IA, Vitrine Banner e Vitrine Vídeos. As artes já baixadas não são alteradas.</div>
   </>}
   <Button variant="outline" disabled={saving} onClick={()=>onOpenChange(false)}>Fechar</Button>
  </DialogContent>
 </Dialog>;
}
