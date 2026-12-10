import type {FootballMatch} from "./vitrine-football.functions";
import {decode,opaqueBox,rr,fitText,whatsappBadge} from "./vitrine-football-cards-poster";
import {formatBrazilianWhatsApp} from "./vitrine-football-phone";

export function groupUfcPreview(matches:FootballMatch[]):FootballMatch[][]{
 const byEvent=new Map<string,FootballMatch[]>();
 for(const m of matches){const key=[m.eventTitle||"UFC",m.eventVenue||"",m.day].join("|");const group=byEvent.get(key)||[];group.push(m);byEvent.set(key,group);}
 return [...byEvent.values()].flatMap(group=>Array.from({length:Math.ceil(group.length/4)},(_,i)=>group.slice(i*4,i*4+4)));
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
  if(stroke){x.lineJoin="round";x.strokeStyle="#0a0b17";x.lineWidth=5;x.strokeText(v,cx,y,max);}
  x.fillText(v,cx,y,max);
 };
 const gradient=(a:number,b:number,c:number,d:number,stops:[number,string][])=>{const g=x.createLinearGradient(a,b,c,d);for(const [at,col] of stops)g.addColorStop(at,col);return g;};
 const path=(a:number,b:number,w:number,h:number,cut:number)=>{x.beginPath();x.moveTo(a+cut,b);x.lineTo(a+w-cut,b);x.lineTo(a+w,b+cut);x.lineTo(a+w,b+h-cut);x.lineTo(a+w-cut,b+h);x.lineTo(a+cut,b+h);x.lineTo(a,b+h-cut);x.lineTo(a,b+cut);x.closePath();};
 const plate=(a:number,b:number,w:number,h:number,cut=18,bright=false)=>{
  path(a,b,w,h,cut);x.fillStyle=gradient(a,b,a+w,b+h,[[0,"#1e2540"],[.42,"#080e1d"],[.72,"#111827"],[1,"#1d1833"]]);x.fill();
  x.save();x.shadowColor=bright?"#aa79ff":"#5f7ad4";x.shadowBlur=bright?13:7;x.lineWidth=bright?3:2;x.strokeStyle=gradient(a,b,a+w,b+h,[[0,"#e0d3ff"],[.3,"#8162d0"],[.7,"#5366b5"],[1,"#d2b5ff"]]);x.stroke();x.restore();
  x.save();x.globalAlpha=.5;x.strokeStyle="#8a92b9";x.lineWidth=1;path(a+6,b+6,w-12,h-12,Math.max(7,cut-3));x.stroke();x.restore();
 };
 const pill=(a:number,b:number,w:number,h:number,light=false)=>{rr(x,a,b,w,h,h/2);x.fillStyle=light?gradient(a,b,a,b+h,[[0,"#fafbff"],[.5,"#dce2ef"],[1,"#8f9dbb"]]):gradient(a,b,a,b+h,[[0,"#8062c6"],[1,"#38236d"]]);x.fill();x.strokeStyle=light?"#dae1ff":"#bca2fb";x.lineWidth=1.5;x.stroke();};
 const portrait=(src:string,px:number,py:number,pw:number,ph:number,hero=false)=>{
  const pic=photos.get(src);if(!pic)return;
  const b=opaqueBox(pic);
  const k=Math.min(pw/b.w,ph/b.h),ww=b.w*k,hh=b.h*k;
  x.save();rr(x,px,py,pw,ph,hero?6:12);x.clip();x.shadowColor="#070b15";x.shadowBlur=hero?18:8;x.drawImage(pic,b.x,b.y,b.w,b.h,px+(pw-ww)/2,py+ph-hh,ww,hh);x.restore();
 };
 // Deep arena, realistic projected floodlights and octagon fence, with calm violet accents.
 x.fillStyle=gradient(0,0,0,H,[[0,"#070b16"],[.26,"#111a2e"],[.55,"#080f1d"],[1,"#111324"]]);x.fillRect(0,0,W,H);
 for(const cx of [75,1005]){
  const g=x.createRadialGradient(cx,90,4,cx,90,410);g.addColorStop(0,"rgba(183,197,255,.5)");g.addColorStop(.35,"rgba(88,105,189,.16)");g.addColorStop(1,"rgba(0,0,0,0)");x.fillStyle=g;x.fillRect(0,0,W,530);
  x.save();x.translate(cx,46);x.rotate(cx<540?-.3:.3);
  for(let i=0;i<4;i++)for(let j=0;j<2;j++){x.shadowColor="#d0d8ff";x.shadowBlur=21;x.fillStyle="#f5f7ff";rr(x,-57+i*31,0+j*30,23,22,4);x.fill();}x.restore();
 }
 x.save();x.strokeStyle="rgba(144,160,201,.19)";x.lineWidth=3;for(let y=28;y<=100;y+=32){x.beginPath();x.moveTo(0,y);x.lineTo(W,y);x.stroke();}for(let i=0;i<W;i+=90){x.beginPath();x.moveTo(i,25);x.lineTo(i+45,100);x.lineTo(i+90,25);x.stroke();}x.restore();
 // Lower octagon platform and chain-link silhouette behind the cards.
 x.save();x.fillStyle=gradient(0,1180,0,H,[[0,"#080c17"],[.5,"#242c46"],[1,"#101724"]]);path(-65,1180,1210,300,160);x.fill();
 x.strokeStyle="rgba(136,152,198,.32)";x.lineWidth=5;path(-35,1200,1150,240,125);x.stroke();
 x.beginPath();x.rect(0,1000,W,220);x.clip();x.lineWidth=1.5;x.strokeStyle="rgba(169,178,214,.13)";
 for(let i=-240;i<W+240;i+=35){x.beginPath();x.moveTo(i,1000);x.lineTo(i+220,1220);x.stroke();x.beginPath();x.moveTo(i,1220);x.lineTo(i+220,1000);x.stroke();}x.restore();
 const edge=x.createRadialGradient(540,590,310,540,590,900);edge.addColorStop(0,"rgba(0,0,0,0)");edge.addColorStop(1,"rgba(0,0,0,.54)");x.fillStyle=edge;x.fillRect(0,0,W,H);
 // Two large portraits from the first fight of each artwork. No fixed or generated athletes.
 portrait(first.homeBadge,15,10,325,360,true);portrait(first.awayBadge,740,10,325,360,true);
 const fade=gradient(0,245,0,407,[[0,"rgba(8,13,25,0)"],[1,"#080d19"]]);x.fillStyle=fade;x.fillRect(0,245,W,162);
 plate(319,27,442,214,35,true);
 const silver=gradient(0,44,0,155,[[0,"#ffffff"],[.42,"#e9effd"],[.55,"#8796b5"],[.75,"#c5cce3"],[1,"#ffffff"]]);
 x.save();x.shadowColor="#000";x.shadowBlur=10;text("UFC",540,101,390,120,silver,"900",true);x.restore();
 text("AGENDA DE LUTAS",540,179,404,34,"#f4f5fa","900",true);
 const date=new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Fortaleza",weekday:"long",day:"2-digit",month:"long"}).format(new Date(o.day+"T12:00:00-03:00")).toUpperCase();
 pill(266,257,548,45,true);text(date,540,280,516,26,"#101525","900",true);
 text(first.eventTitle||"EVENTO UFC",540,333,1010,40,"#ffffff","900",false,true);
 text(first.eventVenue||"Local a confirmar",540,374,960,28,"#e1e3ee","700",false,true);
 pill(140,396,800,43);text((first.cardStartTime?"INÍCIO DO EVENTO "+first.cardStartTime:"HORÁRIO A CONFIRMAR")+"  •  "+(first.broadcasts?.join(" / ")||"Canal a confirmar"),540,418,760,24,"#ffffff","800");
 const rows=o.games.slice(0,4),rowH=184,gap=13,top=458+Math.round((4-rows.length)*(rowH+gap)/2);
 for(const [i,m] of rows.entries()){
  const y=top+i*(rowH+gap);plate(43,y,994,rowH,24,i===0);
  const h=!!photos.get(m.homeBadge),a=!!photos.get(m.awayBadge);
  portrait(m.homeBadge,49,y+9,176,rowH-16);portrait(m.awayBadge,855,y+9,176,rowH-16);
  const stage=m.league.replace(/^UFC\s*·\s*/i,"").split("·")[0].trim().toUpperCase()||"UFC";
  pill(355,y+10,370,38);text(stage,540,y+29,344,23,"#ffffff","800",true);
  const name=(v:string,cx:number,max:number)=>{const parts=v.trim().toUpperCase().split(/\s+/);const last=parts.pop()||"";const given=parts.join(" ");if(given){text(given,cx,y+83,max,28,"#e8eaf4","800",true);text(last,cx,y+119,max,39,"#fff","900",true);}else text(last,cx,y+101,max,39,"#fff","900",true);};
  name(m.home,h?356:282,h?250:380);name(m.away,a?724:798,a?250:380);
  const vs=gradient(0,y+64,0,y+132,[[0,"#f7edff"],[.48,"#c4b3ff"],[1,"#8c6ad5"]]);text("VS",540,y+103,78,54,vs,"900",true,true);
  const d=[divisionPt(m.fightDivision||""),/^\d{2}:\d{2}$/.test(m.time||"")?m.time:""].filter(Boolean).join("  •  ");
  if(d){pill(365,y+146,350,30,true);text(d,540,y+161,330,20,"#161b2d","800");}
 }
 x.save();x.shadowColor="#8b65ff";x.shadowBlur=15;x.lineWidth=3;x.strokeStyle=gradient(0,0,W,H,[[0,"#c9d2ff"],[.45,"#5b6db2"],[1,"#c9a3ff"]]);rr(x,16,16,W-32,H-32,27);x.stroke();x.restore();
 if(brand){const b=opaqueBox(brand),k=Math.min(330/b.w,124/b.h),ww=b.w*k,hh=b.h*k;x.drawImage(brand,b.x,b.y,b.w,b.h,818-ww/2,1328-hh/2,ww,hh);}
 const phone=formatBrazilianWhatsApp(o.contact||"");if(phone){plate(54,1274,575,92,30,true);whatsappBadge(x,108,1320,31);text("FALE PELO WHATSAPP",365,1297,445,20,"#e6e9f7","700");text(phone,365,1336,445,38,"#ffffff","900");}
 text("PRÉVIA ADMINISTRATIVA  •  "+o.page+"/"+o.pages,540,1401,940,18,"#b4bad0","700");
 const blob=await new Promise<Blob>((ok,fail)=>c.toBlob(v=>v?ok(v):fail(Error("PNG indisponível")),"image/png"));
 return new File([blob],"stream-monitor-ufc-previa-"+o.day+"-"+o.page+".png",{type:"image/png"});
}
