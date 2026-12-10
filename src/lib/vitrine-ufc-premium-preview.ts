import type {FootballMatch} from "./vitrine-football.functions";
import {decode,opaqueBox,rr,fitText,whatsappBadge} from "./vitrine-football-cards-poster";
import {formatBrazilianWhatsApp} from "./vitrine-football-phone";

/** Only the provider-identified main event receives the main-event label. */
export function isUfcMainEvent(m:FootballMatch):boolean{
 return /(?:^|·)\s*luta principal\s*(?:·|$)/i.test(m.league);
}
export function groupUfcPreview(matches:FootballMatch[]):FootballMatch[][]{
 const byEvent=new Map<string,FootballMatch[]>();
 for(const m of matches){const key=[m.eventTitle||"UFC",m.eventVenue||"",m.day].join("|");const group=byEvent.get(key)||[];group.push(m);byEvent.set(key,group);}
 const result:FootballMatch[][]=[];
 for(const group of byEvent.values()){
  const main=group.filter(isUfcMainEvent),rest=group.filter(m=>!isUfcMainEvent(m));
  const ordered=[...main,...rest];
  const pages=Math.ceil(ordered.length/4);
  let offset=0;
  for(let p=0;p<pages;p++){
   // Balance the final pages, avoiding a lone fight when there is room elsewhere.
   const size=p===0&&main.length?Math.min(4,ordered.length-(pages-1)*Math.min(2,Math.floor(ordered.length/pages))):Math.ceil((ordered.length-offset)/(pages-p));
   result.push(ordered.slice(offset,offset+size));offset+=size;
  }
 }
 return result;
}
/** Fit the original portrait inside its own slot, with uniform bottom alignment.
 * The full visible image is preserved even for unusually wide or tall source files. */
export function fitUfcPortrait(b:{w:number;h:number},slot:{x:number;y:number;w:number;h:number},pad=7,bottomPad=pad){
 const scale=Math.min(Math.max(1,slot.w-2*pad)/Math.max(1,b.w),Math.max(1,slot.h-pad-bottomPad)/Math.max(1,b.h));
 const w=b.w*scale,h=b.h*scale;
 return {x:slot.x+(slot.w-w)/2,y:slot.y+slot.h-bottomPad-h,w,h};
}
type Opts={games:FootballMatch[];day:string;logo:string;contact:string;images:Record<string,string>;page:number;pages:number};

const divisionPt=(s:string)=>({"light heavyweight":"Meio-pesado","heavyweight":"Peso-pesado","catch weight":"Peso combinado","flyweight":"Peso-mosca","lightweight":"Peso-leve","welterweight":"Meio-médio","middleweight":"Peso-médio","bantamweight":"Peso-galo","featherweight":"Peso-pena","strawweight":"Peso-palha","w strawweight":"Peso-palha feminino","w flyweight":"Peso-mosca feminino","w bantamweight":"Peso-galo feminino"} as Record<string,string>)[s.toLowerCase()]||s;
export async function renderUfcPremiumPreview(o:Opts):Promise<File>{
 const W=1080,H=1440,c=document.createElement("canvas");c.width=W*2;c.height=H*2;
 const x=c.getContext("2d")!;x.scale(2,2);x.imageSmoothingQuality="high";
 if(document.fonts?.ready)await document.fonts.ready;
 const first=o.games[0];if(!first)throw Error("Nenhuma luta confirmada nesta data.");
 const load=async(src:string)=>{if(!src||!/^data:image\//i.test(src))return null;try{return await decode(src);}catch{return null;}};
 const photos=new Map<string,HTMLImageElement|null>();
 await Promise.all([...new Set(o.games.flatMap(m=>[m.homeBadge,m.awayBadge]).filter(Boolean))].map(async source=>{photos.set(source,await load(o.images[source]||source));}));
 const brand=await load(o.logo);
 const text=(v:string,cx:number,y:number,max:number,size:number,color:string|CanvasGradient="#f8f8ff",weight="900",italic=false,stroke=false)=>{
  const font=fitText(x,v,max,size,weight,italic?"italic":"");x.font=(italic?"italic ":"")+weight+" "+font+"px Arial, sans-serif";
  x.textAlign="center";x.textBaseline="middle";x.fillStyle=color;
  if(stroke){x.lineJoin="round";x.strokeStyle="#080809";x.lineWidth=5;x.strokeText(v,cx,y,max);}
  x.fillText(v,cx,y,max);
 };
 const gradient=(a:number,b:number,c:number,d:number,stops:[number,string][])=>{const g=x.createLinearGradient(a,b,c,d);for(const [at,col] of stops)g.addColorStop(at,col);return g;};
 const path=(a:number,b:number,w:number,h:number,cut:number)=>{x.beginPath();x.moveTo(a+cut,b);x.lineTo(a+w-cut,b);x.lineTo(a+w,b+cut);x.lineTo(a+w,b+h-cut);x.lineTo(a+w-cut,b+h);x.lineTo(a+cut,b+h);x.lineTo(a,b+h-cut);x.lineTo(a,b+cut);x.closePath();};
 const plate=(a:number,b:number,w:number,h:number,cut=18,bright=false)=>{
  rr(x,a,b,w,h,cut);x.fillStyle=gradient(a,b,a+w,b+h,[[0,"#29292c"],[.52,"#101012"],[1,"#211718"]]);x.fill();
  x.save();x.shadowColor=bright?"#dc262d":"#727277";x.shadowBlur=bright?12:0;x.lineWidth=bright?3:1.5;x.strokeStyle=bright?gradient(a,b,a+w,b+h,[[0,"#ff9a9d"],[.4,"#c92029"],[1,"#ed484e"]]):"#535356";x.stroke();x.restore();
 };
 const pill=(a:number,b:number,w:number,h:number,light=false)=>{rr(x,a,b,w,h,h/2);x.fillStyle=light?gradient(a,b,a,b+h,[[0,"#ffffff"],[.5,"#dedee0"],[1,"#96969b"]]):gradient(a,b,a,b+h,[[0,"#e12630"],[1,"#7a0d15"]]);x.fill();x.strokeStyle=light?"#e7e7e8":"#f15e64";x.lineWidth=1.5;x.stroke();};
 const portrait=(src:string,px:number,py:number,pw:number,ph:number,flush=false)=>{
  const pic=photos.get(src);if(!pic)return;
  // opaqueBox uses a downscaled alpha scan: expand horizontally so fine
  // shoulder edges and hair are never lost to its approximate bounds.
  const bounds=opaqueBox(pic);
  const extra=Math.max(3,Math.ceil(pic.naturalWidth*.025));
  const left=Math.max(0,Math.floor(bounds.x)-extra);
  const right=Math.min(pic.naturalWidth,Math.ceil(bounds.x+bounds.w)+extra);
  const top=Math.max(0,Math.floor(bounds.y)-extra);
  const bottom=Math.min(pic.naturalHeight,Math.ceil(bounds.y+bounds.h));
  const b={x:left,y:top,w:right-left,h:bottom-top};
  const d=fitUfcPortrait(b,{x:px,y:py,w:pw,h:ph},flush?4:7,flush?0:7);
  x.save();x.imageSmoothingQuality="high";
  x.drawImage(pic,b.x,b.y,b.w,b.h,d.x,d.y,d.w,d.h);
  x.restore();
 };
 // Deep arena, realistic projected floodlights and octagon fence, with restrained crimson accents.
 x.fillStyle=gradient(0,0,0,H,[[0,"#080809"],[.26,"#1a1a1d"],[.55,"#0c0c0e"],[1,"#181416"]]);x.fillRect(0,0,W,H);
 for(const cx of [75,1005]){
  const g=x.createRadialGradient(cx,90,4,cx,90,410);g.addColorStop(0,"rgba(245,245,245,.22)");g.addColorStop(.35,"rgba(160,25,30,.10)");g.addColorStop(1,"rgba(0,0,0,0)");x.fillStyle=g;x.fillRect(0,0,W,530);
  x.save();x.translate(cx,46);x.rotate(cx<540?-.3:.3);
  for(let i=0;i<4;i++)for(let j=0;j<2;j++){x.shadowColor="#efefef";x.shadowBlur=21;x.fillStyle="#ffffff";rr(x,-57+i*31,0+j*30,23,22,4);x.fill();}x.restore();
 }
 x.save();x.strokeStyle="rgba(180,180,180,.09)";x.lineWidth=3;for(let y=28;y<=100;y+=32){x.beginPath();x.moveTo(0,y);x.lineTo(W,y);x.stroke();}for(let i=0;i<W;i+=90){x.beginPath();x.moveTo(i,25);x.lineTo(i+45,100);x.lineTo(i+90,25);x.stroke();}x.restore();
 // Lower octagon platform and chain-link silhouette behind the cards.
 x.save();x.fillStyle=gradient(0,1180,0,H,[[0,"#0b0b0d"],[.5,"#28282b"],[1,"#151416"]]);path(-65,1180,1210,300,160);x.fill();
 x.strokeStyle="rgba(184,184,184,.22)";x.lineWidth=5;path(-35,1200,1150,240,125);x.stroke();
 x.beginPath();x.rect(0,1000,W,220);x.clip();x.lineWidth=1.5;x.strokeStyle="rgba(200,200,200,.08)";
 for(let i=-240;i<W+240;i+=35){x.beginPath();x.moveTo(i,1000);x.lineTo(i+220,1220);x.stroke();x.beginPath();x.moveTo(i,1220);x.lineTo(i+220,1000);x.stroke();}x.restore();
 const edge=x.createRadialGradient(540,590,310,540,590,900);edge.addColorStop(0,"rgba(0,0,0,0)");edge.addColorStop(1,"rgba(0,0,0,.54)");x.fillStyle=edge;x.fillRect(0,0,W,H);
 // A clean editorial header leaves the fighters in the cards, rather than repeating them.
 // Angular steel and crimson details, confined to the outer header corners.
 x.save();x.fillStyle=gradient(0,0,260,130,[[0,"#8c131a"],[1,"rgba(130,16,22,0)"]]);x.beginPath();x.moveTo(18,18);x.lineTo(205,18);x.lineTo(18,162);x.closePath();x.fill();x.restore();
 x.save();x.translate(W,0);x.scale(-1,1);x.fillStyle=gradient(0,0,260,130,[[0,"#8c131a"],[1,"rgba(130,16,22,0)"]]);x.beginPath();x.moveTo(18,18);x.lineTo(205,18);x.lineTo(18,162);x.closePath();x.fill();x.restore();
 // Wide metallic fight-night lettering with a restrained dark bevel.
 const silver=gradient(0,30,0,119,[[0,"#ffffff"],[.35,"#f8f8fa"],[.49,"#d4d4d8"],[.52,"#a1a1a6"],[.77,"#d7d7db"],[1,"#fefeff"]]);
 x.save();x.translate(540,77);x.scale(1.22,1);
 x.font='italic 900 110px "Arial Black", Arial, sans-serif';x.textAlign="center";x.textBaseline="middle";
 x.lineJoin="round";x.strokeStyle="#080809";x.lineWidth=10;
 x.shadowColor="rgba(0,0,0,.85)";x.shadowBlur=10;x.shadowOffsetY=5;x.strokeText("UFC",0,0);
 x.shadowBlur=0;x.shadowOffsetY=0;x.fillStyle=gradient(0,-52,0,46,[[0,"#fff"],[.40,"#f4f4f5"],[.51,"#a6a6ab"],[.75,"#dddde0"],[1,"#fff"]]);x.fillText("UFC",0,0);
 x.strokeStyle="rgba(255,255,255,.48)";x.lineWidth=1.3;x.strokeText("UFC",0,0);x.restore();
 x.save();x.fillStyle=gradient(365,123,715,123,[[0,"rgba(219,32,42,0)"],[.5,"#e32a34"],[1,"rgba(219,32,42,0)"]]);x.fillRect(365,122,350,3);x.restore();
 text("AGENDA DE LUTAS",540,146,740,35,"#f7f7f8","900",true);
 const date=new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Fortaleza",weekday:"long",day:"2-digit",month:"long"}).format(new Date(o.day+"T12:00:00-03:00")).toUpperCase();
 pill(326,173,428,35,true);text(date,540,191,405,22,"#141415","800");
 text(first.eventTitle||"EVENTO UFC",540,244,1000,38,"#fff","900");
 text(first.eventVenue||"Local a confirmar",540,280,960,26,"#dedee0","700");
 text((first.cardStartTime?"INÍCIO DO EVENTO "+first.cardStartTime:"HORÁRIO A CONFIRMAR")+"  ·  "+(first.broadcasts?.join(" / ")||"Canal a confirmar"),540,315,960,23,"#f1b4b7","700");
 const detail=(m:FootballMatch)=>[divisionPt(m.fightDivision||""),/^\d{2}:\d{2}$/.test(m.time||"")?m.time:""].filter(Boolean).join("  ·  ");
 const fighterName=(v:string,cx:number,y:number,max:number,size:number)=>{
  // Names stay in a separate line ABOVE each image; fit long surnames without overlap.
  const name=v.trim().toUpperCase();
  text(name,cx,y,max,size,"#fff","900",true,true);
 };
 const rows=o.games.slice(0,4);
 const hasMain=isUfcMainEvent(rows[0]);
 let top=354;
 if(hasMain){
  const m=rows[0],y=top;
  plate(44,y,992,414,26,true);
  const heroGlow=x.createRadialGradient(280,y+215,0,280,y+215,280);heroGlow.addColorStop(0,"rgba(195,27,36,.21)");heroGlow.addColorStop(1,"rgba(112,15,20,0)");x.fillStyle=heroGlow;x.fillRect(60,y+78,460,280);
  const heroGlow2=x.createRadialGradient(800,y+215,0,800,y+215,280);heroGlow2.addColorStop(0,"rgba(213,216,220,.10)");heroGlow2.addColorStop(1,"rgba(130,130,130,0)");x.fillStyle=heroGlow2;x.fillRect(560,y+78,460,280);
  pill(345,y+15,390,41);text("LUTA PRINCIPAL",540,y+36,365,25,"#fff","900",true);
  fighterName(m.home,277,y+87,420,39);fighterName(m.away,803,y+87,420,39);
  x.fillStyle="#d82730";x.fillRect(122,y+111,310,3);x.fillRect(648,y+111,310,3);
  // Same lower baseline for both fighters, with the full shoulders inside
  // their independent wide slots. Keep the central VS/category clear.
  x.save();rr(x,46,y+2,988,410,24);x.clip();
  portrait(m.homeBadge,58,y+122,430,290,true);
  portrait(m.awayBadge,592,y+122,430,290,true);
  x.restore();
  x.save();rr(x,44,y,992,414,26);x.lineWidth=2;x.strokeStyle="#d94a50";x.stroke();x.restore();
  text("VS",540,y+236,100,65,silver,"900",true,true);
  const d=detail(m);if(d){
   // The category remains in the centre, never over a shoulder.
   text(d,540,y+363,104,19,"#e3e3e5","800");
  }
  top=y+428;
 }
 const secondary=hasMain?rows.slice(1):rows;
 const gap=12;
 // Give the continuation cards the full available area, rather than a large
 // blank band above and below them. Keep the footer clear.
 const rowH=hasMain?148:Math.min(286,Math.floor((1240-top-gap*(secondary.length-1))/Math.max(1,secondary.length)));
 if(!hasMain)top+=Math.max(0,Math.floor((1240-top-(rowH+gap)*secondary.length+gap)/2));
 for(const [i,m] of secondary.entries()){
  const y=top+i*(rowH+gap),bottom=y+rowH;
  plate(44,y,992,rowH,19,false);
  const cx1=257,cx2=823;
  const nameY=y+(hasMain?22:33),fontSize=hasMain?26:37;
  // No name touches the center label or the other fighter's name.
  fighterName(m.home,cx1,nameY,374,fontSize);
  fighterName(m.away,cx2,nameY,374,fontSize);
  const stage=m.league.replace(/^UFC\s*·\s*/i,"").split("·")[0].trim().toUpperCase()||"UFC";
  if(stage==="CARD PRINCIPAL"&&!hasMain){
   text("CARD",540,y+24,176,19,"#f4787e","800");
   text("PRINCIPAL",540,y+46,176,19,"#f4787e","800");
  }else text(stage,540,nameY,172,hasMain?15:20,"#f4787e","800");
  const photoTop=y+(hasMain?38:60),photoW=hasMain?382:398;
  // Seat each original cutout directly on the lower inner border. Clip only
  // to the card silhouette, not to an estimated head or torso rectangle.
  x.save();rr(x,46,y+2,988,rowH-4,17);x.clip();
  portrait(m.homeBadge,cx1-photoW/2,photoTop,photoW,bottom-2-photoTop,true);
  portrait(m.awayBadge,cx2-photoW/2,photoTop,photoW,bottom-2-photoTop,true);
  x.restore();
  x.save();rr(x,44,y,992,rowH,19);x.strokeStyle="#535356";x.lineWidth=1.5;x.stroke();x.restore();
  text("VS",540,y+rowH*.54,104,hasMain?43:64,"#ec3e46","900",true,true);
  const d=detail(m);if(d)text(d,540,bottom-(hasMain?18:29),190,hasMain?17:23,"#e1e1e3","800");
 }
 x.save();x.shadowColor="#e32630";x.shadowBlur=7;x.lineWidth=2;x.strokeStyle=gradient(0,0,W,H,[[0,"#adadaf"],[.45,"#68191d"],[1,"#ed464e"]]);rr(x,16,16,W-32,H-32,27);x.stroke();x.restore();
 if(brand){const b=opaqueBox(brand),k=Math.min(330/b.w,124/b.h),ww=b.w*k,hh=b.h*k;x.drawImage(brand,b.x,b.y,b.w,b.h,818-ww/2,1328-hh/2,ww,hh);}
 const phone=formatBrazilianWhatsApp(o.contact||"");if(phone){plate(54,1274,575,92,30,true);whatsappBadge(x,108,1320,31);text("FALE PELO WHATSAPP",365,1297,445,20,"#eeeeef","700");text(phone,365,1336,445,38,"#ffffff","900");}
 text("PRÉVIA ADMINISTRATIVA  •  "+o.page+"/"+o.pages,540,1401,940,18,"#bdbdbf","700");
 const blob=await new Promise<Blob>((ok,fail)=>c.toBlob(v=>v?ok(v):fail(Error("PNG indisponível")),"image/png"));
 return new File([blob],"stream-monitor-ufc-previa-"+o.day+"-"+o.page+".png",{type:"image/png"});
}
