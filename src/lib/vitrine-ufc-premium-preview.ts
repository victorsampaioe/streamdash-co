import type {FootballMatch} from "./vitrine-football.functions";
import {decode,drawContain,opaqueBox,rr,fitText,whatsappBadge} from "./vitrine-football-cards-poster";
import {formatBrazilianWhatsApp} from "./vitrine-football-phone";

export function groupUfcPreview(matches:FootballMatch[]):FootballMatch[][]{
 const byEvent=new Map<string,FootballMatch[]>();
 for(const m of matches){const key=[m.eventTitle||"UFC",m.eventVenue||"",m.day].join("|");const group=byEvent.get(key)||[];group.push(m);byEvent.set(key,group);}
 return [...byEvent.values()].flatMap(group=>Array.from({length:Math.ceil(group.length/4)},(_,i)=>group.slice(i*4,i*4+4)));
}
type Opts={games:FootballMatch[];day:string;logo:string;contact:string;images:Record<string,string>;page:number;pages:number};
export async function renderUfcPremiumPreview(o:Opts):Promise<File>{
 const W=1080,H=1440,c=document.createElement("canvas");c.width=W*2;c.height=H*2;
 const x=c.getContext("2d")!;x.scale(2,2);x.imageSmoothingQuality="high";
 const bg=x.createLinearGradient(0,0,W,H);bg.addColorStop(0,"#111a30");bg.addColorStop(.45,"#080d19");bg.addColorStop(1,"#160f27");x.fillStyle=bg;x.fillRect(0,0,W,H);
 const glow=x.createRadialGradient(530,175,0,530,175,620);glow.addColorStop(0,"rgba(132,96,205,.29)");glow.addColorStop(1,"rgba(60,30,100,0)");x.fillStyle=glow;x.fillRect(0,0,W,H);
 // Discreet arena framing, not a pre-rendered poster: all labels and photos are dynamic.
 x.save();x.strokeStyle="rgba(171,151,223,.12)";x.lineWidth=2;for(let i=-900;i<1800;i+=80){x.beginPath();x.moveTo(i,0);x.lineTo(i+780,1440);x.stroke();}x.restore();
 const oct=(cx:number,cy:number,r:number)=>{x.beginPath();for(let i=0;i<8;i++){const a=Math.PI/8+i*Math.PI/4;const px=cx+Math.cos(a)*r,py=cy+Math.sin(a)*r*.36;if(i===0)x.moveTo(px,py);else x.lineTo(px,py);}x.closePath();};
 x.save();x.strokeStyle="rgba(143,118,211,.18)";x.lineWidth=5;oct(540,1330,530);x.stroke();oct(540,1330,430);x.stroke();x.restore();
 const panel=(a:number,b:number,w:number,h:number,r=18)=>{const g=x.createLinearGradient(a,b,a+w,b+h);g.addColorStop(0,"#22283b");g.addColorStop(.55,"#111625");g.addColorStop(1,"#211933");rr(x,a,b,w,h,r);x.fillStyle=g;x.fill();x.lineWidth=2;x.strokeStyle="#67558b";x.stroke();};
 const text=(v:string,cx:number,y:number,max:number,size:number,color="#f6f5fb",weight="900",align:CanvasTextAlign="center")=>{x.font=weight+" "+fitText(x,v,max,size,weight)+"px Arial, sans-serif";x.textAlign=align;x.textBaseline="middle";x.fillStyle=color;x.fillText(v,cx,y,max);};
 const img=async(src:string)=>{if(!src||!/^data:image\//i.test(src))return null;try{return await decode(src);}catch{return null;}};
 const photo=async(m:FootballMatch,side:"home"|"away",px:number,py:number,pw:number,ph:number)=>{
  const source=side==="home"?m.homeBadge:m.awayBadge;
  const pic=await img(o.images[source]||source);
  x.save();rr(x,px,py,pw,ph,12);x.clip();
  if(pic){const b=opaqueBox(pic),k=Math.min(pw/b.w,ph/b.h),w=b.w*k,h=b.h*k;x.drawImage(pic,b.x,b.y,b.w,b.h,px+(pw-w)/2,py+ph-h,w,h);}
  else {x.fillStyle="#171d2c";x.fillRect(px,py,pw,ph);text("SEM FOTO",px+pw/2,py+ph/2,pw-12,19,"#9da6b7","700");}
  x.restore();
 };
 const first=o.games[0];if(!first)throw Error("Nenhuma luta confirmada nesta data.");
 const silver=x.createLinearGradient(0,40,0,173);silver.addColorStop(0,"#ffffff");silver.addColorStop(.55,"#a7afc3");silver.addColorStop(1,"#f3f5ff");
 x.font="900 italic 128px Arial, sans-serif";x.fillStyle=silver;x.textAlign="center";x.textBaseline="middle";x.fillText("UFC",540,100);
 text("AGENDA DE LUTAS",540,190,960,49);
 const day=new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Fortaleza",weekday:"long",day:"2-digit",month:"long"}).format(new Date(o.day+"T12:00:00-03:00")).toUpperCase();
 panel(230,230,620,56,20);text(day,540,258,585,29,"#ded5ff");
 text(first.eventTitle||"EVENTO UFC",540,326,990,37);
 text(first.eventVenue||"Local a confirmar",540,372,960,29,"#cbd2e2","700");
 text((first.cardStartTime?"INÍCIO DO EVENTO  "+first.cardStartTime:"HORÁRIO DO EVENTO A CONFIRMAR")+"  •  "+(first.broadcasts?.join(" / ")||"Transmissão a confirmar"),540,413,970,25,"#d8caff","700");
 for(const [i,m] of o.games.slice(0,4).entries()){
  const y=457+i*195;panel(46,y,988,179);await Promise.all([photo(m,"home",58,y+9,166,160),photo(m,"away",856,y+9,166,160)]);
  text(m.league.replace(/^UFC\s*·\s*/i,"").toUpperCase(),540,y+24,606,22,"#c9bbef","700");
  text(m.home.toUpperCase(),375,y+84,278,31);
  text(m.away.toUpperCase(),705,y+84,278,31);
  panel(505,y+58,70,53,12);text("VS",540,y+84,62,29);
  text([m.fightDivision,m.time!=="A confirmar"?m.time:""].filter(Boolean).join("  •  ")||"Horário da luta a confirmar",540,y+141,608,22,"#bdc5d7","700");
 }
 x.save();x.strokeStyle="#5d4b81";x.lineWidth=3;rr(x,18,18,W-36,H-36,28);x.stroke();x.restore();
 const brand=await img(o.logo);if(brand){const b=opaqueBox(brand),k=Math.min(310/b.w,132/b.h),w=b.w*k,h=b.h*k;x.drawImage(brand,b.x,b.y,b.w,b.h,825-w/2,1320-h/2,w,h);}
 const phone=formatBrazilianWhatsApp(o.contact||"");if(phone){panel(66,1284,560,72,36);whatsappBadge(x,108,1320,25);text(phone,350,1320,430,39);}
 text("PRÉVIA ADMINISTRATIVA  •  "+o.page+"/"+o.pages,540,1400,940,20,"#a3a7ba","700");
 const blob=await new Promise<Blob>((ok,fail)=>c.toBlob(v=>v?ok(v):fail(Error("PNG indisponível")),"image/png"));
 return new File([blob],"stream-monitor-ufc-previa-"+o.day+"-"+o.page+".png",{type:"image/png"});
}
