import {formatBrazilianWhatsApp} from "@/lib/vitrine-football-phone";
export const PRICE_PLANS=["Trimestral","Semestral","Anual"] as const;
export type PricePlan={price:string;screens:number};
export function parsePriceCents(raw:string):number|null{
 const value=raw.trim().replace(/^R\$\s*/,"");
 if(!/^\d{1,6}(?:[,.]\d{1,2})?$/.test(value))return null;
 const cents=Math.round(Number(value.replace(",","."))*100);
 return Number.isSafeInteger(cents)&&cents>0?cents:null;
}
export function priceLabel(raw:string){const cents=parsePriceCents(raw);return cents===null?"":(cents/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});}
export function validPricePlans(plans:PricePlan[]){return plans.length===3&&plans.every(p=>parsePriceCents(p.price)!==null&&Number.isInteger(p.screens)&&p.screens>=1&&p.screens<=99);}
export function screenLabel(screens:number){return screens+(screens===1?" tela":" telas");}
function image(src:string):Promise<HTMLImageElement>{
 return new Promise((resolve,reject)=>{const img=new Image();if(/^https?:/i.test(src))img.crossOrigin="anonymous";const timer=setTimeout(()=>reject(Error("Imagem demorou a carregar.")),10000);img.onload=()=>{clearTimeout(timer);resolve(img)};img.onerror=()=>{clearTimeout(timer);reject(Error("Não foi possível carregar a imagem."))};img.src=src;});
}
/** Exact original Christmas poster proportions. Only empty dynamic fields are drawn. */
export async function drawPriceTable(data:{background:string;logo:string;name:string;phone:string;plans:PricePlan[]}){
 if(!validPricePlans(data.plans))throw Error("Preencha todos os preços e telas.");
 const phone=formatBrazilianWhatsApp(data.phone);if(!phone)throw Error("Informe um WhatsApp válido.");
 const [bg,logo]=await Promise.all([image(data.background),data.logo?image(data.logo):Promise.resolve(null)]);
 const canvas=document.createElement("canvas");canvas.width=2160;canvas.height=2880;
 const context=canvas.getContext("2d");if(!context)throw Error("Canvas indisponível.");const ctx:CanvasRenderingContext2D=context;
 ctx.scale(2,2);ctx.drawImage(bg,0,0,1080,1440);
 function label(text:string,x:number,y:number,w:number,size:number,color:string,weight=800){
  ctx.save();ctx.textBaseline="middle";ctx.textAlign="center";ctx.fillStyle=color;ctx.font=weight+" "+size+"px Arial, sans-serif";
  const measured=ctx.measureText(text).width;if(measured>w)ctx.font=weight+" "+Math.max(12,Math.floor(size*w/measured))+"px Arial, sans-serif";ctx.fillText(text,x,y,w);ctx.restore();
 }
 if(logo){const s=Math.min(430/logo.naturalWidth,245/logo.naturalHeight);const w=logo.naturalWidth*s,h=logo.naturalHeight*s;ctx.drawImage(logo,285-w/2,156-h/2,w,h);}
 else if(data.name)label(data.name,285,160,465,50,"#fff");
 // Original reference: empty space below each plan title, separated by a gold rule.
 data.plans.forEach((p,i)=>{
  const y=710+i*166;
  label(priceLabel(p.price),285,y,190,40,"#ffe08a",900);
  label(screenLabel(p.screens),500,y,210,38,"#fff",900);
 });
 // Original lower-right empty area beside the CTA.
 label("WHATSAPP",833,1311,360,26,"#fff",800);
 label(phone,833,1352,385,37,"#ffe08a",900);
 try{const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("PNG indisponível.")),"image/png"));return new File([blob],"stream-monitor-tabela-precos-natal.png",{type:"image/png"});}finally{canvas.width=canvas.height=0;}
}
