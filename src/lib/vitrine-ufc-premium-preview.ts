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
 const portrait=(src:string,px:number,py:number,pw:number,ph:number)=>{
  const pic=photos.get(src);if(!pic)return;
  const b=opaqueBox(pic);
  // Fit the entire visible portrait within the allotted box. Keep aspect ratio,
  // a shared top line and breathing room; never crop at an estimated face position.
  const pad=5,scale=Math.min((pw-pad*2)/b.w,(ph-pad*2)/b.h);
  const ww=b.w*scale,hh=b.h*scale;
  x.save();
  x.imageSmoothingQuality="high";
  x.drawImage(pic,b.x,b.y,b.w,b.h,px+(pw-ww)/2,py+pad,ww,hh);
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
 const silver=gradient(0,25,0,112,[[0,"#fff"],[.55,"#a5a5aa"],[1,"#ffffff"]]);
 text("UFC",540,77,390,104,silver,"900",true);
 text("AGENDA DE LUTAS",540,142,740,36,"#f3f3f3","800");
 const date=new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Fortaleza",weekday:"long",day:"2-digit",month:"long"}).format(new Date(o.day+"T12:00:00-03:00")).toUpperCase();
 pill(326,173,428,35,true);text(date,540,191,405,22,"#141415","800");
 text(first.eventTitle||"EVENTO UFC",540,244,1000,38,"#fff","900");
 text(first.eventVenue||"Local a confirmar",540,280,960,26,"#dedee0","700");
 text((first.cardStartTime?"INÍCIO DO EVENTO "+first.cardStartTime:"HORÁRIO A CONFIRMAR")+"  ·  "+(first.broadcasts?.join(" / ")||"Canal a confirmar"),540,315,960,23,"#f1b4b7","700");
 const detail=(m:FootballMatch)=>[divisionPt(m.fightDivision||""),/^\d{2}:\d{2}$/.test(m.time||"")?m.time:""].filter(Boolean).join("  ·  ");
 const fighterName=(v:string,cx:number,y:number,max:number,size:number)=>{
  const words=v.trim().toUpperCase().split(/\s+/),last=words.pop()||"",given=words.join(" ");
  if(given){text(given,cx,y-size*.38,max,Math.round(size*.67),"#e9e9eb","700");text(last,cx,y+size*.41,max,size,"#fff","900",true);}
  else text(last,cx,y,max,size,"#fff","900",true);
 };
 const rows=o.games.slice(0,4);
 const hasMain=isUfcMainEvent(rows[0]);
 let top=354;
 if(hasMain){
  const m=rows[0],y=top,ph=254;
  plate(44,y,992,438,26,true);
  // Portraits on separate sides of one main-event card, no duplicated athletes.
  const heroGlow=x.createRadialGradient(280,y+162,0,280,y+162,280);heroGlow.addColorStop(0,"rgba(195,27,36,.21)");heroGlow.addColorStop(1,"rgba(112,15,20,0)");x.fillStyle=heroGlow;x.fillRect(60,y+42,460,280);
  const heroGlow2=x.createRadialGradient(800,y+162,0,800,y+162,280);heroGlow2.addColorStop(0,"rgba(213,216,220,.10)");heroGlow2.addColorStop(1,"rgba(130,130,130,0)");x.fillStyle=heroGlow2;x.fillRect(560,y+42,460,280);
  portrait(m.homeBadge,78,y+67,398,ph);portrait(m.awayBadge,604,y+67,398,ph);
  pill(345,y+17,390,41);text("LUTA PRINCIPAL",540,y+38,365,25,"#fff","900");
  text("VS",540,y+187,118,75,"#ed3038","900",true,true);
  fighterName(m.home,277,y+354,420,48);fighterName(m.away,803,y+354,420,48);
  const d=detail(m);if(d){pill(330,y+395,420,29,true);text(d,540,y+410,396,20,"#141415","800");}
  top=y+454;
 }
 const secondary=hasMain?rows.slice(1):rows;
 const gap=12;
 // Later pages are continuation cards, not falsely-labelled new main fights.
 const rowH=hasMain?136:Math.min(210,Math.floor((1226-top-gap*(secondary.length-1))/Math.max(1,secondary.length)));
 if(!hasMain)top+=Math.max(0,Math.floor((1226-top-(rowH+gap)*secondary.length+gap)/2));
 for(const [i,m] of secondary.entries()){
  const y=top+i*(rowH+gap);plate(44,y,992,rowH,19,false);
  const home=!!photos.get(m.homeBadge),away=!!photos.get(m.awayBadge);
  const photoW=hasMain?142:190;
  portrait(m.homeBadge,54,y+8,photoW,rowH-16);portrait(m.awayBadge,1026-photoW,y+8,photoW,rowH-16);
  const stage=m.league.replace(/^UFC\s*·\s*/i,"").split("·")[0].trim().toUpperCase()||"UFC";
  text(stage,540,y+18,430,17,"#f4787e","800");
  const cy=y+rowH*.48;
  fighterName(m.home,home?(hasMain?333:350):285,cy,home?(hasMain?252:228):390,hasMain?30:37);
  fighterName(m.away,away?(hasMain?747:730):795,cy,away?(hasMain?252:228):390,hasMain?30:37);
  text("VS",540,cy,76,hasMain?35:43,"#ec3e46","900",true);
  const d=detail(m);if(d)text(d,540,y+rowH-18,395,hasMain?18:21,"#d5d5d7","700");
 }
 x.save();x.shadowColor="#e32630";x.shadowBlur=7;x.lineWidth=2;x.strokeStyle=gradient(0,0,W,H,[[0,"#adadaf"],[.45,"#68191d"],[1,"#ed464e"]]);rr(x,16,16,W-32,H-32,27);x.stroke();x.restore();
 if(brand){const b=opaqueBox(brand),k=Math.min(330/b.w,124/b.h),ww=b.w*k,hh=b.h*k;x.drawImage(brand,b.x,b.y,b.w,b.h,818-ww/2,1328-hh/2,ww,hh);}
 const phone=formatBrazilianWhatsApp(o.contact||"");if(phone){plate(54,1274,575,92,30,true);whatsappBadge(x,108,1320,31);text("FALE PELO WHATSAPP",365,1297,445,20,"#eeeeef","700");text(phone,365,1336,445,38,"#ffffff","900");}
 text("PRÉVIA ADMINISTRATIVA  •  "+o.page+"/"+o.pages,540,1401,940,18,"#bdbdbf","700");
 const blob=await new Promise<Blob>((ok,fail)=>c.toBlob(v=>v?ok(v):fail(Error("PNG indisponível")),"image/png"));
 return new File([blob],"stream-monitor-ufc-previa-"+o.day+"-"+o.page+".png",{type:"image/png"});
}
