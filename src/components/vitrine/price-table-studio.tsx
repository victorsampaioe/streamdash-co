import {useEffect,useState} from "react";
import {useRouteContext} from "@tanstack/react-router";
import {useQuery} from "@tanstack/react-query";
import {useServerFn} from "@tanstack/react-start";
import {Button} from "@/components/ui/button";
import {Card} from "@/components/ui/card";
import {Input} from "@/components/ui/input";
import {Download,Gift} from "lucide-react";
import {toast} from "sonner";
import {getCinematicBannerBrand} from "@/lib/vitrine-cinematic.functions";
import {getVitrineFootballExportImages} from "@/lib/vitrine-football-export.functions";
import {readArenaBackground,saveArenaBackground} from "@/lib/vitrine-basketball-background-client";
import {drawPriceTable,PRICE_PLANS,validPricePlans,type PricePlan} from "@/lib/vitrine-price-table";

export function PriceTableStudio(){
 const {user}=useRouteContext({from:"/_authenticated"});
 const getBrand=useServerFn(getCinematicBannerBrand);
 const inline=useServerFn(getVitrineFootballExportImages);
 const brand=useQuery({queryKey:["vitrine-global-brand",user.id],queryFn:()=>getBrand(),staleTime:0});
 const current=brand.data?.brands?.find(b=>b.owner_id===user.id);
 const template=useQuery({queryKey:["vitrine-price-table-christmas-v1",user.id],queryFn:()=>readArenaBackground("price-table"),retry:1,staleTime:60000});
 const [plans,setPlans]=useState<PricePlan[]>(PRICE_PLANS.map(()=>({price:"",screens:1})));
 const [phone,setPhone]=useState("");
 const [localLogo,setLocalLogo]=useState<File|null>(null);
 const [uploading,setUploading]=useState(false);
 const [generating,setGenerating]=useState(false);
 const [retry,setRetry]=useState(0);
 const [prepared,setPrepared]=useState<{file:File;signature:string}|null>(null);
 const [preview,setPreview]=useState("");
 const [error,setError]=useState("");
 useEffect(()=>{setPhone(current?.whatsapp||"");},[current?.whatsapp,user.id]);
 useEffect(()=>{if(!prepared){setPreview("");return;}const url=URL.createObjectURL(prepared.file);setPreview(url);return()=>URL.revokeObjectURL(url);},[prepared]);
 const signature=JSON.stringify({owner:user.id,plans,phone,name:current?.name,logo:current?.logo_url,local:localLogo?[localLogo.name,localLogo.size,localLogo.lastModified]:null,updated:template.data?.updatedAt});
 const ready=prepared?.signature===signature;
 const update=(i:number,patch:Partial<PricePlan>)=>setPlans(p=>p.map((v,j)=>j===i?{...v,...patch}:v));
 const canGenerate=!!template.data?.background&&brand.isSuccess&&!!current&&validPricePlans(plans)&&/^(?:55)?\d{10,11}$/.test(phone.replace(/\D/g,""));
 useEffect(()=>{
  let cancelled=false;setPrepared(null);setError("");setGenerating(false);
  if(!canGenerate||!template.data?.background)return;
  const timer=setTimeout(async()=>{
   setGenerating(true);
   const background=URL.createObjectURL(template.data!.background!);
   let custom="";
   try{
    let logo=current?.logo_url||"";
    if(localLogo){custom=URL.createObjectURL(localLogo);logo=custom;}
    else if(/^https:\/\//i.test(logo)){const result=await inline({data:{urls:[logo]}}).catch(()=>null);logo=result?.images?.[logo]||logo;}
    const file=await drawPriceTable({background,logo,name:current?.name||"",phone,plans});
    if(!cancelled)setPrepared({file,signature});
   }catch(e){if(!cancelled)setError(e instanceof Error?e.message:"Não foi possível gerar a arte.");}
   finally{URL.revokeObjectURL(background);if(custom)URL.revokeObjectURL(custom);if(!cancelled)setGenerating(false);}
  },500);
  return()=>{cancelled=true;clearTimeout(timer);};
 },[signature,canGenerate,retry,template.data?.background]);
 return <div className="mx-auto max-w-6xl space-y-5 p-4 pb-16 sm:p-6">
  <header className="rounded-2xl border border-red-400/30 bg-gradient-to-br from-red-950 to-slate-950 p-5 text-white"><div className="flex items-center gap-2 text-amber-300"><Gift size={22}/><span className="font-bold">Especial de Natal</span></div><h1 className="mt-2 text-2xl font-extrabold">Vitrine Tabela de Preços</h1><p className="mt-2 text-sm text-slate-200">Informe seus preços e telas. A arte é montada automaticamente com sua identidade.</p></header>
  {template.data?.isAdmin&&<Card className="space-y-2 border-amber-500/30 p-4"><h2 className="font-bold">Administrador · Fundo oficial</h2><p className="text-xs text-muted-foreground">Cadastre o banner de Natal original (proporção 3:4), com os espaços dos preços, telas, logo e telefone vazios. O mesmo fundo será usado por todos os assinantes.</p><Input type="file" accept="image/png,image/jpeg,image/webp" disabled={uploading} onChange={async e=>{const file=e.target.files?.[0];if(!file)return;setUploading(true);try{await saveArenaBackground(file,"price-table");const refreshed=await template.refetch();if(!refreshed.data?.available||refreshed.isError)throw Error("Não foi possível confirmar o fundo.");toast.success("Fundo oficial salvo.");}catch(err){toast.error(err instanceof Error?err.message:"Falha ao salvar.");}finally{setUploading(false);}}}/>{uploading&&<p className="text-xs">Enviando fundo...</p>}</Card>}
  {template.isError&&<Card className="p-4 text-sm">Não foi possível consultar o modelo. <Button variant="outline" size="sm" onClick={()=>void template.refetch()}>Tentar novamente</Button></Card>}
  {template.isSuccess&&!template.data.available&&<Card className="border-amber-500/30 p-4 text-sm">O modelo de Natal está aguardando o cadastro do fundo oficial pelo administrador.</Card>}
  <div className="grid items-start gap-4 lg:grid-cols-2">
   <Card className="space-y-4 p-4">
    <h2 className="font-bold">Configure sua promoção</h2>
    <div className="space-y-2"><p className="text-sm font-medium">Identidade da revenda</p>{current?.logo_url&&<img src={current.logo_url} alt="Logo padrão" className="h-16 max-w-44 object-contain"/>}<p className="text-xs text-muted-foreground">A logo padrão é aplicada automaticamente. Você também pode usar outra imagem apenas nesta arte.</p><Input type="file" aria-label="Logo personalizada" accept="image/png,image/jpeg,image/webp" onChange={e=>{const f=e.target.files?.[0];if(f&&f.size>3*1024*1024){toast.error("Use uma logo de até 3 MB.");return;}setLocalLogo(f||null);}}/><a href="/app/configuracoes#identidade-visual" className="text-xs text-sky-400 underline">Alterar identidade padrão</a></div>
    <label className="block space-y-1 text-sm font-medium">WhatsApp com DDD<Input value={phone} onChange={e=>setPhone(e.target.value.slice(0,25))} placeholder="(85) 99999-9999" type="tel"/></label>
    {PRICE_PLANS.map((name,i)=><div key={name} className="space-y-2 rounded-xl border p-3"><h3 className="font-semibold">{name}</h3><div className="grid grid-cols-2 gap-3"><label className="text-xs">Preço (R$)<Input inputMode="decimal" placeholder="0,00" value={plans[i].price} onChange={e=>update(i,{price:e.target.value.slice(0,12)})}/></label><label className="text-xs">Total de telas<Input type="number" min={1} max={99} step={1} value={plans[i].screens} onChange={e=>update(i,{screens:Number(e.target.value)})}/></label></div></div>)}
    {error&&<p role="alert" className="text-sm text-red-400">{error}</p>}
    {error&&<Button variant="outline" className="w-full" disabled={!canGenerate||generating} onClick={()=>setRetry(v=>v+1)}>Tentar novamente</Button>}
    <p role="status" className="text-xs text-muted-foreground">{generating?"Montando sua arte automaticamente...":ready?"Arte atualizada e pronta para baixar.":"A prévia será gerada quando todos os valores, telas e contato forem válidos."}</p>
   </Card>
   <Card className="space-y-3 p-4"><h2 className="font-bold">Prévia da arte</h2>{ready&&preview?<img src={preview} alt="Tabela de preços personalizada" className="mx-auto w-full max-w-md rounded-xl"/>:<div className="flex aspect-[3/4] items-center justify-center rounded-xl bg-muted p-6 text-center text-sm text-muted-foreground">{generating?"Gerando sua arte...":"Preencha os valores e as telas para gerar a prévia automaticamente."}</div>}
    <Button className="w-full gap-2" variant="outline" disabled={!ready||!preview} onClick={()=>{if(!ready||!preview)return;const a=document.createElement("a");a.href=preview;a.download=prepared!.file.name;a.click();}}><Download size={18}/>Baixar PNG · 2160 × 2880</Button>
   </Card>
  </div>
 </div>;
}
