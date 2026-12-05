import type { FootballMatch } from "@/lib/vitrine-football.functions";
import { formatBrazilianWhatsApp } from "@/lib/vitrine-football-phone";
import { footballBackgroundStyle } from "@/lib/vitrine-football-color";
import { footballTeamNamePtBR, nationalTeamFlagEmoji, nationalTeamFlagFallback } from "@/lib/vitrine-football-ptbr";
import { offlineFootballFlag } from "@/lib/vitrine-football-offline-flags";
import { isVerifiedFinishedFootballMatch, parseFootballFinalScore } from "@/lib/vitrine-football-results";

/**
 * ONE renderer used by PNG download, Telegram and on-screen preview.
 * Native canvas paints fonts and actual badge pixels, bypassing Safari's
 * fragile SVG/foreignObject screenshots and any mobile CSS / layout clipping.
 * Logical art = 1080×1350; backing canvas = 2160×2700 (true 2× rendering).
 */
export const FOOTBALL_PNG_WIDTH=2160;
export const FOOTBALL_PNG_HEIGHT=2700;
export const FOOTBALL_LAYOUT_WIDTH=1080;
export const FOOTBALL_LAYOUT_HEIGHT=1350;
const SCALE=2;

export type FootballCanvasData={
  matches:FootballMatch[];day:string;accent:string;logo:string;contact:string;
  name:string;filename:string;playerPhoto?:string;finalBackground?:string;basketballBackground?:string;kind?:"today"|"finished"|"grid";arenaTheme?:"blue"|"purple"|"red";
};

const guard=(src:string)=>src?.trim()||"";
function rounded(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number){
  const rad=Math.max(0,Math.min(r,w/2,h/2));
  ctx.beginPath();ctx.moveTo(x+rad,y);
  ctx.arcTo(x+w,y,x+w,y+h,rad);ctx.arcTo(x+w,y+h,x,y+h,rad);
  ctx.arcTo(x,y+h,x,y,rad);ctx.arcTo(x,y,x+w,y,rad);ctx.closePath();
}
async function loadImage(src:string,description:string,essential=true):Promise<HTMLImageElement|null>{
  if(!guard(src)){
    if(essential)throw new Error("Imagem obrigatória não disponível: "+description+".");
    return null;
  }
  const image=new Image();
  image.decoding="async";
  if(/^https?:/i.test(src))image.crossOrigin="anonymous";
  let t:ReturnType<typeof setTimeout>|undefined;
  try{
    await Promise.race([
      new Promise<void>((resolve,reject)=>{
        image.onload=()=>resolve();
        image.onerror=()=>reject(new Error("A imagem não carregou"));
        image.src=src;
      }),
      new Promise<void>((_,reject)=>{
        t=setTimeout(()=>reject(new Error("Tempo limite ao carregar imagem")),9000);
      }),
    ]);
    if(!image.naturalWidth||!image.naturalHeight)throw new Error("Imagem vazia");
    if(typeof image.decode==="function")await image.decode().catch(()=>{});
    return image;
  }catch(error){
    if(essential)throw new Error("Não foi possível carregar "+description+"; o PNG não foi gerado incompleto. "+
      (error instanceof Error?error.message:""));
    return null;
  }finally{
    if(t)clearTimeout(t);
  }
}
/** A genuine bundled circular flag is the fallback when a national crest CDN fails. */
async function loadTeamBadge(src:string,team:string,league:string):Promise<HTMLImageElement|null>{
  const description="escudo ou bandeira de "+footballTeamNamePtBR(team);
  const original=await loadImage(src,description,false);
  if(original)return original;
  const url=nationalTeamFlagFallback(team,league);
  const code=url.match(/\/([\w-]+)\.png$/)?.[1]||"";
  const local=offlineFootballFlag(code);
  return local?loadImage(local,description,false):null;
}
function contain(ctx:CanvasRenderingContext2D,image:HTMLImageElement,
 x:number,y:number,w:number,h:number){
  const factor=Math.min(w/image.naturalWidth,h/image.naturalHeight);
  const dw=image.naturalWidth*factor,dh=image.naturalHeight*factor;
  ctx.drawImage(image,x+(w-dw)/2,y+(h-dh)/2,dw,dh);
}
function cover(ctx:CanvasRenderingContext2D,image:HTMLImageElement,
 x:number,y:number,w:number,h:number){
  const factor=Math.max(w/image.naturalWidth,h/image.naturalHeight);
  const dw=image.naturalWidth*factor,dh=image.naturalHeight*factor;
  ctx.drawImage(image,x+(w-dw)/2,y+(h-dh)/2,dw,dh);
}
function setFont(ctx:CanvasRenderingContext2D,size:number,weight=900){
  ctx.font=weight+" "+size+"px Arial, Helvetica, sans-serif";
}
function textLine(ctx:CanvasRenderingContext2D,text:string,x:number,y:number,
 size:number,color:string,align:CanvasTextAlign="left",weight=900){
  ctx.save();ctx.textBaseline="middle";ctx.textAlign=align;ctx.fillStyle=color;
  setFont(ctx,size,weight);ctx.fillText(text,x,y);ctx.restore();
}
/** Shrink typography only within reasonable bounds; never use ellipsis for a team. */
function fitText(ctx:CanvasRenderingContext2D,text:string,x:number,y:number,
 maxWidth:number,size:number,min=14,align:CanvasTextAlign="left",
 color="#15213b",weight=900){
  ctx.save();ctx.textAlign=align;ctx.textBaseline="middle";ctx.fillStyle=color;
  let current=size;setFont(ctx,current,weight);
  while(ctx.measureText(text).width>maxWidth&&current>min){
    current--;setFont(ctx,current,weight);
  }
  if(ctx.measureText(text).width>maxWidth){
    ctx.restore();
    throw new Error("Texto muito comprido para caber no banner: "+text);
  }
  ctx.fillText(text,x,y);ctx.restore();
}
function fitTwoLines(ctx:CanvasRenderingContext2D,name:string,x:number,y:number,
 maxWidth:number,align:CanvasTextAlign){
  let font=24,lines:string[]=[];
  const words=name.trim().split(/\s+/);
  for(;font>=17;font--){
    setFont(ctx,font,950);
    lines=[];let current="";
    for(const word of words){
      const test=current?current+" "+word:word;
      if(ctx.measureText(test).width<=maxWidth)current=test;
      else if(current){lines.push(current);current=word;}else{lines.push(word);current="";}
    }
    if(current)lines.push(current);
    if(lines.length<=2&&lines.every(part=>ctx.measureText(part).width<=maxWidth))break;
  }
  if(font<17||lines.length>2)throw new Error("Não foi possível acomodar o nome do time: "+name);
  const dy=lines.length===1?0:13;
  lines.forEach((line,i)=>textLine(ctx,line,x,y-dy+i*26,font,"#17223b",align,950));
}
function channels(ctx:CanvasRenderingContext2D,entries:string[],y:number){
  const labels=entries.filter(Boolean).slice(0,3);
  if(!labels.length)labels.push("Transmissão não informada");
  const joined=labels.join(" • ");
  ctx.save();ctx.fillStyle="#23334e";ctx.textAlign="center";ctx.textBaseline="middle";
  for(let font=18;font>=13;font--){
    setFont(ctx,font,850);
    if(ctx.measureText(joined).width<=565){
      ctx.fillText(joined,350,y);ctx.restore();return;
    }
  }
  // Two rows if several broadcasters cannot fit as a single line.
  const lines:string[]=[];let line="";
  setFont(ctx,15,850);
  for(const label of labels){
    const trial=line?line+" • "+label:label;
    if(line&&ctx.measureText(trial).width>565){lines.push(line);line=label;}
    else line=trial;
  }
  if(line)lines.push(line);
  if(lines.length>2)throw new Error("Canais de transmissão muito longos para o banner.");
  lines.forEach((part,i)=>fitText(ctx,part,350,y-(lines.length===2?12:0)+i*24,
    565,15,12,"center","#23334e",850));
  ctx.restore();
}
function stampDate(day:string){
  const value=new Date(day+"T12:00:00-03:00");
  if(!Number.isFinite(value.getTime()))return day;
  return new Intl.DateTimeFormat("pt-BR",{
    timeZone:"America/Fortaleza",weekday:"long",day:"2-digit",month:"long",
  }).format(value).replace("-feira","").toUpperCase();
}
function torn(ctx:CanvasRenderingContext2D){
  ctx.save();ctx.fillStyle="#f8f8f7";
  ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(1080,0);
  for(let x=1080;x>=0;x-=27)ctx.lineTo(x,24+(Math.round(x/27)%2?8:0));
  ctx.closePath();ctx.fill();
  ctx.beginPath();ctx.moveTo(0,1350);ctx.lineTo(1080,1350);
  for(let x=1080;x>=0;x-=27)ctx.lineTo(x,1325+(Math.round(x/27)%2?10:-5));
  ctx.closePath();ctx.fill();ctx.restore();
}
/**
 * External logos are best-effort assets, not a reason to blank out the entire
 * poster. When an upstream image is missing, paint a visible, honest badge:
 * the country's actual flag emoji for national teams, or team initials.
 * Both preview and downloaded file come from these exact canvas pixels.
 */
export function fallbackBadgeLabel(team:string,league:string):string{
  const flag=nationalTeamFlagEmoji(team,league);
  if(flag)return flag;
  const letters=footballTeamNamePtBR(team).split(/\s+/)
    .filter(word=>word&&!/^(de|da|do|dos|das|e)$/i.test(word))
    .slice(0,2).map(word=>word[0]||"").join("").toUpperCase();
  return letters.slice(0,2)||"FC";
}
function paintFallbackBadge(ctx:CanvasRenderingContext2D,x:number,y:number,
  team:string,league:string,size=62){
  const label=fallbackBadgeLabel(team,league);
  ctx.save();
  ctx.shadowColor="rgba(0,0,0,.20)";ctx.shadowBlur=7;ctx.shadowOffsetY=2;
  ctx.fillStyle="#eef4fc";rounded(ctx,x,y,size,size,size/2);ctx.fill();
  ctx.restore();
  ctx.save();ctx.strokeStyle="#9bb7df";ctx.lineWidth=2;
  rounded(ctx,x+1,y+1,size-2,size-2,size/2);ctx.stroke();
  ctx.fillStyle="#14345d";ctx.textAlign="center";ctx.textBaseline="middle";
  ctx.font=label.length>2
    ? "42px 'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif"
    : "900 23px Arial,Helvetica,sans-serif";
  ctx.fillText(label,x+size/2,y+size/2+1);
  ctx.restore();
}
function whatsappIcon(ctx:CanvasRenderingContext2D,x:number,y:number,round=false){
  ctx.save();ctx.fillStyle=round?"#25D366":"#11b96d";if(round){ctx.shadowColor="#25d366";ctx.shadowBlur=10;ctx.beginPath();ctx.arc(x+24,y+24,23,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;}else{rounded(ctx,x,y,48,48,12);ctx.fill();}
  try{
    const svgPath="M16 3C8.82 3 3 8.78 3 15.94c0 2.28.6 4.5 1.72 6.47L3 29l6.77-1.77a13.06 13.06 0 0 0 6.23 1.57c7.18 0 13-5.79 13-12.94S23.18 3 16 3Zm0 23.44c-1.94 0-3.84-.52-5.49-1.5l-.39-.23-4.02 1.05 1.07-3.9-.25-.4a10.47 10.47 0 0 1-1.6-5.52c0-5.84 4.8-10.59 10.7-10.59 5.9 0 10.7 4.75 10.7 10.59S21.9 26.44 16 26.44Zm5.88-7.94c-.32-.16-1.88-.92-2.18-1.02-.29-.11-.5-.16-.71.16-.21.32-.82 1.02-1.22.18-.21-.37-.24-.69-.08-.32.16-1.35.49-2.58-1.57-.95-.84-1.59-1.87-1.77-2.19-.18-.31-.02-.48.14-.64.15-.14.32-.37.48-.55.16-.19.21-.32.32-.53.11-.21.05-.4-.03-.56-.08-.16-.71-1.71-.97-2.34-.26-.61-.52-.52-.72-.53h-.61c-.21 0-.55.08-.84.4-.29.32-1.1 1.07-1.1 2.62s1.13 3.05 1.29 3.26c.16.21 2.23 3.39 5.41 4.75.76.32 1.35.52 1.81.66.76.24 1.46.2 2.01.12.61-.09 1.88-.77 2.14-1.52.26-.75.26-1.39.18-1.53-.08-.13-.29-.21-.61-.37Z";
    ctx.save();ctx.translate(x+(round?2:3),y+(round?2:3));ctx.scale(round?1.375:1.3,round?1.375:1.3);ctx.fillStyle="#fff";
    ctx.fill(new Path2D(svgPath));ctx.restore();
  }catch{
    ctx.strokeStyle="#fff";ctx.lineWidth=3;ctx.beginPath();
    ctx.arc(x+24,y+23,14,0,Math.PI*2);ctx.stroke();
    ctx.fillStyle="#fff";ctx.font="900 23px Arial";ctx.fillText("☎",x+17,y+30);
  }
  ctx.restore();
}
/** Dedicated finished-match composition using the approved poster's
 * stadium, flags, slanted headline, blue accents and WhatsApp footer.
 * The scoreboard is drawn natively, not layered over a mobile screenshot.
 */
function drawFinalNeon(ctx:CanvasRenderingContext2D,data:FootballCanvasData,match:FootballMatch,stadium:HTMLImageElement|null,background:HTMLImageElement|null,brand:HTMLImageElement|null,homeBadge:HTMLImageElement|null,awayBadge:HTMLImageElement|null,homeGoals:number,awayGoals:number){
  // Coordinates reproduce the approved portrait template at 1080 × 1350.
  const blue="#32dcff",white="#f8fbff",gold="#ffd044";
  const write=(value:string,x:number,y:number,w:number,size:number,color=white,weight=900)=>{
    ctx.save();ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle=color;setFont(ctx,size,weight);ctx.fillText(value,x,y,w);ctx.restore();
  };
  const panel=(points:number[][],edge=blue,whitePanel=false)=>{
    ctx.save();ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
    const grad=ctx.createLinearGradient(0,points[0][1],0,Math.max(...points.map(p=>p[1])));
    grad.addColorStop(0,whitePanel?"#ffffff":"#123c7a");grad.addColorStop(.55,whitePanel?"#f7f9ff":"#051329");grad.addColorStop(1,whitePanel?"#e1e8f2":"#020b1b");
    ctx.fillStyle=grad;ctx.fill();ctx.shadowColor=edge;ctx.shadowBlur=17;ctx.strokeStyle=edge;ctx.lineWidth=4;ctx.stroke();ctx.shadowBlur=0;ctx.strokeStyle="#d6faff";ctx.lineWidth=1;ctx.stroke();ctx.restore();
  };
  const hex=(x:number,y:number,w:number,h:number,cut=30)=>[[x+cut,y],[x+w-cut,y],[x+w,y+h/2],[x+w-cut,y+h],[x+cut,y+h],[x,y+h/2]];
  if(background)ctx.drawImage(background,0,0,1080,1350);
  else{
    ctx.fillStyle="#020a19";ctx.fillRect(0,0,1080,1350);
    if(stadium){ctx.save();ctx.globalAlpha=.65;cover(ctx,stadium,0,0,1080,1350);ctx.restore();}
    const glow=ctx.createRadialGradient(540,590,60,540,590,730);glow.addColorStop(0,"#0745a155");glow.addColorStop(.7,"#071b38cc");glow.addColorStop(1,"#020916");ctx.fillStyle=glow;ctx.fillRect(0,0,1080,1350);
    panel(hex(153,216,774,134,62));write("FIM DE",398,283,410,68);write("JOGO",744,283,275,68,blue);
    write("◈",540,171,90,64,blue);
    panel(hex(255,391,570,90,42),gold);write("🏆",350,435,65,48,gold);
    panel(hex(28,533,425,285,84));panel(hex(627,533,425,285,84));panel(hex(354,595,372,174,58));
    panel(hex(113,866,854,92,36));ctx.strokeStyle=blue;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(540,878);ctx.lineTo(540,946);ctx.stroke();
    panel(hex(20,1005,1040,92,38),blue,true);
    const brands=[["prime video","#0878c8"],["ESPN","#c81921"],["Disney+","#164180"],["HBOmax","#4b139e"],["PREMIERE","#148d45"],["NETFLIX","#d61220"],["sportv","#182666"],["UFC","#cc1515"]];
    brands.forEach(([label,color],i)=>write(label,84+i*130,1051,117,24,color));
    panel(hex(56,1138,968,111,48));
  }
  if(brand)contain(ctx,brand,385,14,310,122);
  else write(data.name||"Stream Monitor",540,78,440,30);
  // Keep the competition inside the usable space to the right of the trophy.
  // Fit font size naturally rather than horizontally compressing the lettering.
  const league=match.league.trim().toUpperCase();
  const round=league.match(/^(.*?)\s*[·•–-]\s*(\d+[ªº°]?\s*(?:RODADA|ROUND))$/u);
  const leagueWidth=400,leagueCenter=584;
  const fit=(value:string,max:number,size:number)=>{ctx.save();setFont(ctx,size,900);const w=ctx.measureText(value).width;ctx.restore();return Math.max(17,Math.min(size,Math.floor(size*max/Math.max(w,1))));};
  if(round){write(round[1],leagueCenter,421,leagueWidth,fit(round[1],leagueWidth,31));write(round[2],leagueCenter,453,leagueWidth,23,gold);}
  else write(league,leagueCenter,437,leagueWidth,fit(league,leagueWidth,32));
  const teams=[{team:match.home,badge:homeBadge,cx:224},{team:match.away,badge:awayBadge,cx:856}];
  teams.forEach(({team,badge,cx})=>{
    if(badge)contain(ctx,badge,cx-94,556,188,177);
    else paintFallbackBadge(ctx,cx-74,570,team,match.league,148);
    write(footballTeamNamePtBR(team),cx,779,272,36);
  });
  write(String(homeGoals),445,680,116,116);write("×",540,680,65,72,gold);write(String(awayGoals),635,680,116,116);
  write(stampDate(data.day),324,912,362,28);write("PARTIDA ENCERRADA",756,912,363,29,blue);
  const phone=formatBrazilianWhatsApp(data.contact);
  if(phone){write("ASSINE AGORA PELO",298,1178,370,23);write("WHATSAPP",298,1212,370,35,blue);ctx.save();ctx.translate(548,1161);ctx.scale(1.34,1.34);whatsappIcon(ctx,0,0,true);ctx.restore();write(phone,793,1194,343,37);}
  else write("RESULTADO FINAL",540,1195,700,35);
}

function validatedPng(blob:Blob,width=FOOTBALL_PNG_WIDTH,height=FOOTBALL_PNG_HEIGHT):Promise<void>{
  return blob.slice(0,24).arrayBuffer().then(header=>{
    if(header.byteLength!==24)throw new Error("PNG inválido: cabeçalho incompleto.");
    const d=new DataView(header);
    if(d.getUint32(0)!==0x89504e47||d.getUint32(4)!==0x0d0a1a0a||
      d.getUint32(16)!==width||d.getUint32(20)!==height)
      throw new Error("O PNG não tem os "+width+" × "+height+" pixels esperados.");
  });
}

/** Branded stadium backdrop: every hue is calculated from the selected swatch.
 * Stadium texture is desaturated before colorization so green grass / blue
 * floodlights never leak into the red, purple, golden or custom-color art.
 * Canvas-only rendering keeps preview, downloaded PNG and Telegram identical.
 */
function gridRgb(accent:string):[number,number,number]{
  const match=/^#([0-9a-f]{6})$/i.exec(accent);
  if(!match)return [20,109,242];
  const hex=match[1];
  return [0,2,4].map(i=>parseInt(hex.slice(i,i+2),16)) as [number,number,number];
}
function gridMix(a:[number,number,number],b:[number,number,number],mix:number){
  const t=Math.max(0,Math.min(1,mix));
  const values=a.map((value,i)=>Math.round(value*(1-t)+b[i]*t));
  return "rgb("+values.join(",")+")";
}
function gridAlpha(rgb:[number,number,number],alpha:number){
  return "rgba("+rgb.join(",")+","+Math.max(0,Math.min(1,alpha))+")";
}
export function gridBackdropSwatches(accent:string){
  const rgb=gridRgb(accent),ink:[number,number,number]=[3,8,22];
  return {
    base:gridMix(rgb,ink,.72),
    shadow:gridMix(rgb,ink,.90),
    mid:gridMix(rgb,ink,.38),
    highlight:gridMix(rgb,[255,255,255],.29),
    glow:gridAlpha(rgb,.72),
    haze:gridAlpha(rgb,.27),
    rgb
  };
}
function drawAdaptiveGridBackdrop(ctx:CanvasRenderingContext2D,
  stadium:HTMLImageElement|null,accent:string){
  const palette=gridBackdropSwatches(accent);
  const base=ctx.createLinearGradient(0,0,1080,1350);
  base.addColorStop(0,palette.shadow);
  base.addColorStop(.36,palette.base);
  base.addColorStop(.74,palette.mid);
  base.addColorStop(1,palette.shadow);
  ctx.fillStyle=base;ctx.fillRect(0,0,1080,1350);
  if(stadium){
    ctx.save();
    ctx.filter="grayscale(1) contrast(1.16) brightness(.72)";
    ctx.globalAlpha=.66;
    cover(ctx,stadium,0,0,1080,1350);
    ctx.restore();
    // The *entire* stadium, including the pitch, follows the swatch.
    ctx.save();
    ctx.globalCompositeOperation="color";
    ctx.fillStyle=accent;
    ctx.fillRect(0,0,1080,1350);
    ctx.restore();
  }
  const dark=ctx.createLinearGradient(0,0,0,1350);
  dark.addColorStop(0,"rgba(1,3,15,.52)");
  dark.addColorStop(.22,"rgba(1,3,15,.32)");
  dark.addColorStop(.52,"rgba(1,3,15,.39)");
  dark.addColorStop(.77,"rgba(1,3,15,.24)");
  dark.addColorStop(1,"rgba(1,3,15,.65)");
  ctx.fillStyle=dark;ctx.fillRect(0,0,1080,1350);
  const lights=[
    {x:165,y:48,r:530,opacity:.51},
    {x:910,y:63,r:550,opacity:.44},
    {x:575,y:630,r:760,opacity:.20},
    {x:180,y:1180,r:420,opacity:.24},
    {x:925,y:1135,r:440,opacity:.21},
  ];
  for(const light of lights){
    const glow=ctx.createRadialGradient(light.x,light.y,0,
      light.x,light.y,light.r);
    glow.addColorStop(0,gridAlpha(palette.rgb,light.opacity));
    glow.addColorStop(.32,gridAlpha(palette.rgb,light.opacity*.46));
    glow.addColorStop(1,gridAlpha(palette.rgb,0));
    ctx.fillStyle=glow;ctx.fillRect(0,0,1080,1350);
  }
  // Subtle stadium floodlight cones with the SAME chosen hue.
  for(const [x,y,dx] of [[112,32,240],[976,32,-265]] as const){
    const beam=ctx.createLinearGradient(x,y,x+dx,630);
    beam.addColorStop(0,gridAlpha(palette.rgb,.39));
    beam.addColorStop(.43,gridAlpha(palette.rgb,.12));
    beam.addColorStop(1,gridAlpha(palette.rgb,0));
    ctx.fillStyle=beam;
    ctx.beginPath();ctx.moveTo(x-17,y);ctx.lineTo(x+17,y);
    ctx.lineTo(x+dx+195,650);ctx.lineTo(x+dx-195,650);
    ctx.closePath();ctx.fill();
  }
  // Discrete perimeter strokes add polish without fighting with the cards.
  ctx.save();ctx.strokeStyle=gridAlpha(palette.rgb,.33);
  ctx.lineWidth=2;
  for(const y of [288,1159]){
    ctx.beginPath();ctx.moveTo(40,y);ctx.lineTo(1040,y);ctx.stroke();
  }
  ctx.restore();
}
type BadgeCrop={x:number;y:number;width:number;height:number};
/** Strip transparent padding from provider logos (which can occupy only 20%
 * of their image box). Never trim opaque/white portions of national flags.
 */
const badgeCropCache=new WeakMap<HTMLImageElement,BadgeCrop|null>();
function trimmedBadgeCrop(image:HTMLImageElement,
  exportCanvas:HTMLCanvasElement):BadgeCrop|null{
  if(badgeCropCache.has(image))return badgeCropCache.get(image)??null;
  let result:BadgeCrop|null=null;
  try{
    const test=document.createElement("canvas");
    // Unit-test DOM mocks sometimes reuse the target canvas for all elements.
    if(test===exportCanvas) return null;
    test.width=test.height=112;
    const probe=test.getContext("2d",{willReadFrequently:true});
    if(!probe?.getImageData)return null;
    probe.clearRect(0,0,112,112);
    probe.drawImage(image,0,0,112,112);
    const pixels=probe.getImageData(0,0,112,112).data;
    let minX=112,minY=112,maxX=-1,maxY=-1,anyTransparent=false;
    for(let y=0;y<112;y++){
      for(let x=0;x<112;x++){
        const alpha=pixels[(y*112+x)*4+3];
        if(alpha<8)anyTransparent=true;
        if(alpha<28)continue;
        minX=Math.min(x,minX);maxX=Math.max(x,maxX);
        minY=Math.min(y,minY);maxY=Math.max(y,maxY);
      }
    }
    if(anyTransparent&&maxX>=minX&&maxY>=minY){
      const minRatio=.18;
      const visibleW=(maxX-minX+1)/112,visibleH=(maxY-minY+1)/112;
      // Tighten and center any image whose visible bounds include external
      // transparent padding. Fully visible circular flags stay untouched.
      if(visibleW>=minRatio&&visibleH>=minRatio &&
        (visibleW<.98||visibleH<.98)){
        const pad=2;
        const x=Math.max(0,minX-pad),y=Math.max(0,minY-pad);
        const w=Math.min(112-x,maxX+pad-x+1);
        const h=Math.min(112-y,maxY+pad-y+1);
        result={
          x:x/112*image.naturalWidth,y:y/112*image.naturalHeight,
          width:w/112*image.naturalWidth,height:h/112*image.naturalHeight
        };
      }
    }
    test.width=test.height=0;
  }catch{/* Cross-origin or unsupported canvas: render the original image. */}
  badgeCropCache.set(image,result);
  return result;
}
function containGridBadge(ctx:CanvasRenderingContext2D,
  image:HTMLImageElement,x:number,y:number,size:number,
  exportCanvas:HTMLCanvasElement){
  const crop=trimmedBadgeCrop(image,exportCanvas);
  if(!crop){contain(ctx,image,x,y,size,size);return;}
  const ratio=Math.min(size/crop.width,size/crop.height);
  const width=crop.width*ratio,height=crop.height*ratio;
  ctx.drawImage(image,crop.x,crop.y,crop.width,crop.height,
    x+(size-width)/2,y+(size-height)/2,width,height);
}
/** Exact second Stream Monitor template: two columns of real fixtures.
 * Shares the same source match data, renderer, reseller brand, downloaded file
 * and Telegram document. All coordinates are logical 1080×1350, x2 output.
 */
function gridTitleColor(accent:string):string{
  if(/^#146df2$/i.test(accent))return "#ffcf3e";
  const code=/^#([0-9a-f]{6})$/i.exec(accent)?.[1];
  if(!code)return "#ffcf3e";
  const r=parseInt(code.slice(0,2),16),g=parseInt(code.slice(2,4),16),b=parseInt(code.slice(4,6),16);
  return "rgb("+Math.min(255,Math.round(r*.58+255*.42))+","+
    Math.min(255,Math.round(g*.58+255*.42))+","+
    Math.min(255,Math.round(b*.58+255*.42))+")";
}
function gridBroadcast(ctx:CanvasRenderingContext2D,list:string[],x:number,y:number,width:number){
  const channelsList=list.filter(s=>!!s?.trim());
  const msg=channelsList.length?channelsList.join(" • "):"Transmissão não informada";
  ctx.save();ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle="#18345a";
  for(let size=15;size>=10;size--){
    setFont(ctx,size,880);
    if(ctx.measureText(msg).width<=width){
      ctx.fillText(msg,x,y);ctx.restore();return;
    }
  }
  // Do not silently truncate channels; at most two centred lines.
  const lines:string[]=[];
  let active="";
  setFont(ctx,11,880);
  for(const name of channelsList.length?channelsList:["Transmissão não informada"]){
    const proposed=active?active+" • "+name:name;
    if(active&&ctx.measureText(proposed).width>width){
      lines.push(active);active=name;
    }else active=proposed;
  }
  if(active)lines.push(active);
  if(lines.length>2||lines.some(line=>ctx.measureText(line).width>width)){
    ctx.restore();throw new Error("Canais não cabem na grade com 2 colunas: "+msg);
  }
  lines.forEach((line,i)=>ctx.fillText(line,x,y-(lines.length===2?6:0)+i*12));
  ctx.restore();
}
/**
 * Approved FIXED poster templates. Do not scale, recenter or redistribute
 * cards based on how many matches have verified images. Empty slots stay
 * background, exactly as the user-approved screenshots.
 */
export function gridCardGeometry(count:number){
  const lines=Math.ceil(Math.max(1,Math.min(10,count))/2);
  return {lines,cardHeight:154,gapY:13,rowTop:322,badgeSize:109,badgeOffset:39};
}
export function classicCardGeometry(_count:number){
  return {cardHeight:153,gap:18,rowTop:367,badgeSize:54,badgeOffset:48};
}
function drawTwoColumnGrid(ctx:CanvasRenderingContext2D,rows:FootballMatch[],
  badges:(HTMLImageElement|null)[],accent:string,day:string,
  brand:HTMLImageElement|null,exportCanvas:HTMLCanvasElement){
  const titleColor=gridTitleColor(accent);
  // Reseller mark on top, never hardcoded or duplicated over the fixtures.
  if(brand)contain(ctx,brand,385,39,310,81);
  ctx.save();ctx.shadowColor="rgba(3,8,25,.62)";ctx.shadowBlur=14;
  ctx.textBaseline="middle";ctx.font="italic 1000 71px Arial,Helvetica,sans-serif";
  ctx.fillStyle=titleColor;ctx.textAlign="right";ctx.fillText("JOGOS",551,163);
  ctx.fillStyle="#ffffff";ctx.textAlign="left";ctx.fillText("DO DIA",560,163);
  ctx.restore();
  ctx.save();
  ctx.fillStyle="#ffffff";
  ctx.beginPath();ctx.moveTo(258,212);ctx.lineTo(837,210);
  ctx.lineTo(822,272);ctx.lineTo(272,275);ctx.closePath();ctx.fill();
  ctx.restore();
  fitText(ctx,stampDate(day),548,241,505,26,17,"center","#112440",1000);
  ctx.save();ctx.shadowColor=accent;ctx.shadowBlur=15;
  ctx.fillStyle=accent;rounded(ctx,42,298,996,5,2);ctx.fill();ctx.restore();

  const left=43,gapX=18,cardWidth=488;
  const {cardHeight,gapY,rowTop,badgeSize,badgeOffset}=gridCardGeometry(rows.length);
  if(rows.length>10)throw new Error("O Modelo 2 permite até 10 jogos por arte, mantendo o layout fixo.");
  for(let i=0;i<rows.length;i++){
    const row=Math.floor(i/2),col=i%2,m=rows[i];
    // Last unmatched game stays LEFT, as in the approved 9-game screenshot.
    const x=left+col*(cardWidth+gapX);
    const y=rowTop+row*(cardHeight+gapY);
    const cx=x+cardWidth/2;
    ctx.save();ctx.shadowColor="rgba(0,0,0,.30)";ctx.shadowBlur=10;ctx.shadowOffsetY=4;
    ctx.fillStyle="#ffffff";rounded(ctx,x,y,cardWidth,cardHeight,23);ctx.fill();ctx.restore();
    const background=ctx.createLinearGradient(0,y,0,y+cardHeight);
    background.addColorStop(0,"#fff");background.addColorStop(.8,"#f6f9ff");
    background.addColorStop(1,"#f1f6ff");
    ctx.save();rounded(ctx,x,y,cardWidth,cardHeight,23);ctx.clip();
    ctx.fillStyle=background;ctx.fillRect(x,y,cardWidth,cardHeight);ctx.restore();
    ctx.strokeStyle=accent;ctx.lineWidth=3;rounded(ctx,x+1.5,y+1.5,cardWidth-3,cardHeight-3,23);ctx.stroke();
    // Both team names are shown in full, in Brazilian Portuguese.
    const title=footballTeamNamePtBR(m.home)+" × "+footballTeamNamePtBR(m.away);
    fitText(ctx,title,cx,y+19,cardWidth-22,21,11,"center","#132342",950);
    fitText(ctx,(m.league||"FUTEBOL").toUpperCase(),cx,y+39,cardWidth-32,12,9,"center","#58749d",850);
    // Larger matched emblems, with transparent padding removed when present.
    // Leave the centre of the card clear for the kickoff time & broadcaster.
    // Use a common vertical CENTER rather than a shared image top.
    // Teams with asymmetric transparent padding are trimmed and re-centered.
    // The old .62 multiplier left circles tiny on the two-column layout.
    // Fit team emblems into nearly the entire side zones, without ever
    // intruding into the central kickoff/channel column.
    const badgeTop=y+badgeOffset;
    const homeX=x+15,awayX=x+cardWidth-badgeSize-15;
    ctx.save();ctx.shadowColor="rgba(15,40,90,.16)";
    ctx.shadowBlur=7;ctx.shadowOffsetY=1;
    if(badges[i*2])containGridBadge(ctx,badges[i*2]!,homeX,badgeTop,badgeSize,exportCanvas);
    else paintFallbackBadge(ctx,homeX,badgeTop,m.home,m.league,badgeSize);
    if(badges[i*2+1])containGridBadge(ctx,badges[i*2+1]!,awayX,badgeTop,badgeSize,exportCanvas);
    else paintFallbackBadge(ctx,awayX,badgeTop,m.away,m.league,badgeSize);
    ctx.restore();
    const clock=/^\d{2}:\d{2}$/.test(m.time||"")?(m.time||"").replace(":","H"):"A CONFIRMAR";
    const clockW=clock==="A CONFIRMAR"?175:150;
    const top=y+Math.max(54,Math.round(cardHeight*.41));
    const gradient=ctx.createLinearGradient(cx-clockW/2,0,cx+clockW/2,0);
    gradient.addColorStop(0,"#092d64");gradient.addColorStop(.95,accent);
    ctx.fillStyle=gradient;rounded(ctx,cx-clockW/2,top,clockW,41,14);ctx.fill();
    fitText(ctx,clock,cx,top+21,clockW-10,29,16,"center","#ffffff",950);
    gridBroadcast(ctx,m.broadcasts||[],cx,y+cardHeight-18,234);
  }
}
/** Native full-resolution artwork, never scaled from a mobile screenshot. */
/** Original basketball composition: arena, orange luminous panels and hardwood. */
/** Place the logo using its visible pixels, ignoring transparent padding. */
function arenaLogo(ctx:CanvasRenderingContext2D,image:HTMLImageElement,x:number,y:number,w:number,h:number){
 try{
  const factor=Math.min(1,512/Math.max(image.naturalWidth,image.naturalHeight));
  const sample=document.createElement("canvas");sample.width=Math.max(1,Math.round(image.naturalWidth*factor));sample.height=Math.max(1,Math.round(image.naturalHeight*factor));
  const sc=sample.getContext("2d",{willReadFrequently:true});if(!sc)throw Error("canvas");
  sc.drawImage(image,0,0,sample.width,sample.height);const pixels=sc.getImageData(0,0,sample.width,sample.height).data;
  let l=sample.width,t=sample.height,r=-1,b=-1;
  for(let j=0;j<sample.height;j++)for(let i=0;i<sample.width;i++)if(pixels[(j*sample.width+i)*4+3]>28){l=Math.min(l,i);t=Math.min(t,j);r=Math.max(r,i);b=Math.max(b,j);}
  if(r<l||b<t)throw Error("empty");
  const sx=l*image.naturalWidth/sample.width,sy=t*image.naturalHeight/sample.height,sw=(r-l+1)*image.naturalWidth/sample.width,sh=(b-t+1)*image.naturalHeight/sample.height;
  const s=Math.min(w/sw,h/sh);ctx.drawImage(image,sx,sy,sw,sh,x+(w-sw*s)/2,y+(h-sh*s)/2,sw*s,sh*s);
  sample.width=sample.height=0;
 }catch{contain(ctx,image,x,y,w,h);}
}
export async function drawBasketballPng(data:FootballCanvasData,thumbnail=false):Promise<File>{
 if(typeof document!=="undefined"&&document.fonts?.ready)await document.fonts.ready;
 const canvas=document.createElement("canvas");const renderScale=thumbnail ? 0.5 : 3;canvas.width=1080*renderScale;canvas.height=1080*renderScale;
 const ctx=canvas.getContext("2d",{alpha:false});if(!ctx)throw Error("Canvas indisponível.");
 ctx.scale(renderScale,renderScale);
 const rows=data.matches.slice(0,3);
 const [background,brand,...badges]=await Promise.all([loadImage(data.basketballBackground||"","fundo oficial do basquete"),loadImage(data.logo,"logo",!!data.logo),...rows.flatMap(m=>[loadImage(m.homeBadge,"escudo",false),loadImage(m.awayBadge,"escudo",false)])]);
 if(!background)throw Error("O administrador precisa cadastrar o fundo oficial.");
 ctx.fillStyle="#031023";ctx.fillRect(0,0,1080,1080);
 ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high";
 const scale=Math.min(1080/background.naturalWidth,1080/background.naturalHeight);
 const bw=background.naturalWidth*scale,bh=background.naturalHeight*scale,bx=(1080-bw)/2,by=(1080-bh)/2;
 ctx.drawImage(background,bx,by,bw,bh);
 // All overlays live within the artwork itself. Square reference fills canvas edge to edge.
 ctx.save();ctx.translate(bx,by);ctx.scale(bw/1080,bh/1080);
 if(brand){ctx.save();ctx.shadowColor="#000";ctx.shadowBlur=10;arenaLogo(ctx,brand,355,13,370,70);ctx.restore();}
 
 fitText(ctx,stampDate(data.day),594,332,337,19,12,"center","#101116",900);
 const color="#ff8a00",h=142,gap=14,y0=405;
 if(!rows.length){
  ctx.save();ctx.shadowColor="#000";ctx.shadowBlur=20;
  textLine(ctx,"SEM EVENTOS HOJE",540,637,51,"#ffffff","center",950);ctx.restore();
 }else for(let i=0;i<rows.length;i++){
  const m=rows[i],y=y0+i*(h+gap);
  ctx.save();ctx.shadowColor=color;ctx.shadowBlur=14;ctx.strokeStyle=color;ctx.lineWidth=3;ctx.fillStyle="#07101ef2";rounded(ctx,45,y,990,h,24);ctx.fill();ctx.stroke();ctx.restore();
  ctx.fillStyle="#111e30";rounded(ctx,389,y-8,302,31,14);ctx.fill();ctx.strokeStyle=color;ctx.lineWidth=1.7;rounded(ctx,389,y-8,302,31,14);ctx.stroke();fitText(ctx,m.league.toUpperCase(),540,y+7,280,17,11,"center","#ffffff");
  if(badges[i*2])contain(ctx,badges[i*2]!,66,y+24,104,78);else paintFallbackBadge(ctx,81,y+27,m.home,m.league,72);
  if(badges[i*2+1])contain(ctx,badges[i*2+1]!,910,y+24,104,78);else paintFallbackBadge(ctx,927,y+27,m.away,m.league,72);
  fitText(ctx,m.home.toUpperCase(),185,y+63,313,26,12,"left","#fff");fitText(ctx,m.away.toUpperCase(),895,y+63,313,26,12,"right","#fff");
  textLine(ctx,"×",540,y+62,43,color,"center",950);
  ctx.fillStyle="#1c293b";rounded(ctx,245,y+105,570,30,12);ctx.fill();ctx.fillStyle=color;rounded(ctx,795,y+105,217,30,12);ctx.fill();
  fitText(ctx,(m.broadcasts||[]).slice(0,3).join(" | ")||"Transmissão não informada",520,y+120,530,18,10,"center","#fff");fitText(ctx,m.time||"A confirmar",904,y+120,200,22,12,"center","#fff");
 }
 const phone=formatBrazilianWhatsApp(data.contact);
 if(phone){
  const x=42,y=984,w=528,h=73;
  ctx.save();ctx.shadowColor="#000";ctx.shadowBlur=18;ctx.fillStyle="#063320ed";rounded(ctx,x,y,w,h,26);ctx.fill();ctx.strokeStyle="#36e96b";ctx.lineWidth=3;rounded(ctx,x,y,w,h,26);ctx.stroke();ctx.restore();
  whatsappIcon(ctx,x+16,y+14);textLine(ctx,"FALE PELO WHATSAPP",x+80,y+21,15,"#baffd0");fitText(ctx,phone,x+80,y+49,w-105,32,18,"left","#fff");
 }
 ctx.restore();
 try{
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(v=>v?resolve(v):reject(Error("PNG indisponível")),"image/png"));
  await validatedPng(blob,1080*renderScale,1080*renderScale);return new File([blob],data.filename,{type:"image/png"});
 }finally{canvas.width=canvas.height=0;}
}

/** UFC original template: keep background untouched, integrate all dynamic elements. */
export async function drawUfcPng(data:FootballCanvasData,thumbnail=false):Promise<File>{
 const [background,brand]=await Promise.all([loadImage(data.basketballBackground||"","fundo oficial do UFC"),loadImage(data.logo,"logo",!!data.logo)]);
 if(!background)throw Error("O administrador precisa cadastrar o fundo oficial.");
 if(document.fonts?.ready)await document.fonts.ready;
 const canvas=document.createElement("canvas");const renderScale=thumbnail ? 0.5 : 3;canvas.width=1080*renderScale;canvas.height=1080*renderScale;
 const ctx=canvas.getContext("2d",{alpha:false});if(!ctx)throw Error("Canvas indisponível.");
 try{
 ctx.scale(renderScale,renderScale);ctx.fillStyle="#100609";ctx.fillRect(0,0,1080,1080);
 ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high";
 const scale=Math.min(1080/background.naturalWidth,1080/background.naturalHeight);
 const bw=background.naturalWidth*scale,bh=background.naturalHeight*scale,bx=(1080-bw)/2,by=(1080-bh)/2;
 ctx.drawImage(background,bx,by,bw,bh);ctx.save();ctx.translate(bx,by);ctx.scale(bw/1080,bh/1080);
 const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Fortaleza",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const future=data.day!==today;
 if(future){
 ctx.fillStyle="#100609";rounded(ctx,315,207,450,71,10);ctx.fill();textLine(ctx,"AMANHÃ",540,241,62,"#ff3434","center",1000);
 ctx.fillStyle="#100609";rounded(ctx,425,310,350,37,6);ctx.fill();fitText(ctx,"LUTAS DE AMANHÃ",600,329,330,29,17,"center","#fff");
 }
 fitText(ctx,stampDate(data.day),594,374,340,22,12,"center","#151015");
 const rows=data.matches.slice(0,3);
 if(!rows.length){
 ctx.save();ctx.shadowColor="#000";ctx.shadowBlur=20;textLine(ctx,future?"SEM EVENTOS AMANHÃ":"SEM EVENTOS HOJE",540,601,48,"#fff","center",950);ctx.restore();
 }else for(let i=0;i<rows.length;i++){
 const m=rows[i],y=455+i*112;
 ctx.save();ctx.shadowColor="#ff2020";ctx.shadowBlur=12;ctx.fillStyle="#100a10ed";ctx.strokeStyle="#ff3c32";ctx.lineWidth=3;rounded(ctx,64,y,952,102,20);ctx.fill();ctx.stroke();ctx.restore();
 fitText(ctx,m.league.toUpperCase(),540,y+15,860,15,10,"center","#ffb2a9");
 if(m.away){fitText(ctx,m.home.toUpperCase(),495,y+49,385,27,13,"right","#fff");textLine(ctx,"×",540,y+49,36,"#ff4545","center",950);fitText(ctx,m.away.toUpperCase(),585,y+49,385,27,13,"left","#fff");}
 else fitText(ctx,m.home.toUpperCase(),540,y+49,875,27,12,"center","#fff");
 ctx.fillStyle="#352027";rounded(ctx,185,y+73,710,23,10);ctx.fill();
 const channel=(m.broadcasts||[]).slice(0,3).join(" | ")||"Transmissão não informada";
 const timing=m.cardStartTime?"Início do card: "+m.cardStartTime:/^\d{2}:\d{2}$/.test(m.time)?m.time:"";
 fitText(ctx,channel+(timing?"  •  "+timing:""),540,y+84,685,16,10,"center","#fff");
 }
 const phone=formatBrazilianWhatsApp(data.contact);
 if(phone){const x=35,y=982,w=525,h=73;ctx.save();ctx.shadowColor="#000";ctx.shadowBlur=12;ctx.fillStyle="#063320ed";rounded(ctx,x,y,w,h,24);ctx.fill();ctx.strokeStyle="#36e96b";ctx.lineWidth=3;rounded(ctx,x,y,w,h,24);ctx.stroke();ctx.restore();whatsappIcon(ctx,x+16,y+14);textLine(ctx,"FALE PELO WHATSAPP",x+80,y+21,15,"#baffd0");fitText(ctx,phone,x+80,y+49,w-105,31,18,"left","#fff");}
 if(brand){ctx.save();ctx.shadowColor="#000";ctx.shadowBlur=8;arenaLogo(ctx,brand,700,951,345,110);ctx.restore();}
 
 ctx.restore();
 const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(v=>v?resolve(v):reject(Error("PNG indisponível")),"image/png"));
 await validatedPng(blob,1080*renderScale,1080*renderScale);return new File([blob],data.filename,{type:"image/png"});
 }finally{canvas.width=canvas.height=0;}
}

/** Square football model: original gold stadium with dynamic fixtures and brand. */
/** Official Arena reference shared by Premium, Roxa and Vermelha: eight fixtures in two equal columns. */
export const ARENA_PREMIUM_WIDTH=3240;
export const ARENA_PREMIUM_HEIGHT=3546;
export function arenaPremiumCardGeometry(index:number){
 const column=index%2,row=Math.floor(index/2);
 return {x:22+column*524,y:400+row*174,w:512,h:158};
}
export const ARENA_THEME_PALETTES={
 blue:{accent:"#37a9ff",glass:["#102c49","#030c1d","#071428","#122f50"],caps:["#143657","#061223"],strip:["#142c49","#071323"],title:["#0b295b","#03132d"],ink:"#0a193b",light:"#b7dbff",gold:"#f8cb58"},
 purple:{accent:"#d65bff",glass:["#34114e","#12051e","#200b35","#421759"],caps:["#50226e","#1c092c"],strip:["#351449","#180925"],title:["#46126d","#1b0732"],ink:"#35104f",light:"#e7b9ff",gold:"#e2b3ff"},
 red:{accent:"#ff404c",glass:["#49131b","#190507","#2b080d","#591920"],caps:["#65202a","#27090d"],strip:["#49151c","#21080c"],title:["#630c18","#290406"],ink:"#650d19",light:"#ffd0d1",gold:"#f8cb58"},
} as const;
/** Normalize blue, purple and red accents, preserving green grass and warm gold. */
function drawArenaThemedBackground(ctx:CanvasRenderingContext2D,background:HTMLImageElement,theme:"blue"|"purple"|"red"){
 if(theme==="blue"){ctx.drawImage(background,0,0,1080,1182);return;}
 const layer=document.createElement("canvas");layer.width=1080;layer.height=1182;
 try{
  const lc=layer.getContext("2d",{willReadFrequently:true});if(!lc)throw Error("Canvas indisponível.");
  lc.drawImage(background,0,0,1080,1182);const image=lc.getImageData(0,0,1080,1182),p=image.data;
  for(let i=0;i<p.length;i+=4){
   const r=p[i],g=p[i+1],b=p[i+2],max=Math.max(r,g,b),min=Math.min(r,g,b),delta=max-min;
   if(delta<7||max===0)continue;
   let h=max===r?(g-b)/delta:max===g?2+(b-r)/delta:4+(r-g)/delta;h=(h*60+360)%360;
   // Recolor blue/cyan/purple lights and surfaces only; retain the gold title/crown, grass and neutral white.
   const weight=Math.max(0,Math.min(1,(h-155)/25,(285-h)/25));
   if(weight===0)continue;
   const nr=theme==="purple"?min+delta*.72:max;
   const ng=min;
   const nb=theme==="red"?min+delta*.13:max;
   p[i]=Math.round(r*(1-weight)+nr*weight);p[i+1]=Math.round(g*(1-weight)+ng*weight);p[i+2]=Math.round(b*(1-weight)+nb*weight);
  }
  lc.putImageData(image,0,0);ctx.drawImage(layer,0,0,1080,1182);
 }finally{layer.width=layer.height=0;}
}
/** Remove only a near-white matte attached to the outside of an opaque crest. */
function arenaCleanCrest(ctx:CanvasRenderingContext2D,img:HTMLImageElement,x:number,y:number,w:number,h:number){
 const c=document.createElement("canvas");if(c===ctx.canvas){contain(ctx,img,x,y,w,h);return;}
 const scale=Math.min(1,320/Math.max(img.naturalWidth,img.naturalHeight));
 c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));
 try{
  const pc=c.getContext("2d",{willReadFrequently:true});if(!pc){contain(ctx,img,x,y,w,h);return;}
  const cw=c.width,ch=c.height;pc.drawImage(img,0,0,cw,ch);
  const data=pc.getImageData(0,0,cw,ch),p=data.data;
  const white=(i:number)=>{const k=i*4;return p[k+3]>=245&&Math.min(p[k],p[k+1],p[k+2])>=238;};
  let transparent=false;for(let i=3;i<p.length;i+=4)if(p[i]<230){transparent=true;break;}
  if(!transparent&&[0,cw-1,(ch-1)*cw,cw*ch-1].filter(white).length>=3){
   const seen=new Uint8Array(cw*ch),queue=new Int32Array(cw*ch);let head=0,tail=0;
   const push=(i:number)=>{if(i<0||i>=seen.length||seen[i]||!white(i))return;seen[i]=1;queue[tail++]=i;};
   for(let xx=0;xx<cw;xx++){push(xx);push((ch-1)*cw+xx);}
   for(let yy=0;yy<ch;yy++){push(yy*cw);push(yy*cw+cw-1);}
   while(head<tail){const i=queue[head++];p[i*4+3]=0;const xx=i%cw;if(xx>0)push(i-1);if(xx<cw-1)push(i+1);if(i>=cw)push(i-cw);if(i<cw*(ch-1))push(i+cw);}
   if(tail<cw*ch*.95)pc.putImageData(data,0,0);else{contain(ctx,img,x,y,w,h);return;}
  }
  let l=cw,t=ch,r=-1,b=-1;for(let yy=0;yy<ch;yy++)for(let xx=0;xx<cw;xx++)if(p[(yy*cw+xx)*4+3]>=28){l=Math.min(l,xx);t=Math.min(t,yy);r=Math.max(r,xx);b=Math.max(b,yy);}
  if(r<l||b<t){contain(ctx,img,x,y,w,h);return;}
  const sw=r-l+1,sh=b-t+1,k=Math.min(w/sw,h/sh),dw=sw*k,dh=sh*k;
  ctx.drawImage(c,l,t,sw,sh,x+(w-dw)/2,y+(h-dh)/2,dw,dh);
 }catch{contain(ctx,img,x,y,w,h);}finally{c.width=c.height=0;}
}
export async function drawFootballArenaPng(data:FootballCanvasData,thumbnail=false):Promise<File>{
 if(document.fonts?.ready)await document.fonts.ready;
 if(data.matches.length>8)throw Error("O Modelo Arena Premium permite oito jogos por arte.");
 const rows=data.matches;
 const [background,brand,...badges]=await Promise.all([loadImage(data.basketballBackground||"","fundo oficial do futebol"),loadImage(data.logo,"logo",!!data.logo),...rows.flatMap(m=>[loadTeamBadge(m.homeBadge,m.home,m.league),loadTeamBadge(m.awayBadge,m.away,m.league)])]);
 if(!background)throw Error("O administrador precisa cadastrar o fundo oficial.");
 const canvas=document.createElement("canvas");const renderScale=thumbnail ? 0.5 : 3;canvas.width=1080*renderScale;canvas.height=1182*renderScale;
 const ctxOrNull=canvas.getContext("2d",{alpha:false});if(!ctxOrNull)throw Error("Canvas indisponível.");
 const ctx:CanvasRenderingContext2D=ctxOrNull;
 try{
  ctx.scale(renderScale,renderScale);ctx.fillStyle="#031023";ctx.fillRect(0,0,1080,1182);
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high";
  const theme=data.arenaTheme??"blue",palette=ARENA_THEME_PALETTES[theme];
  drawArenaThemedBackground(ctx,background,theme);
  const color=palette.accent;
  const write=(value:string,x:number,y:number,width:number,size:number,fill:string,weight=800,align:CanvasTextAlign="center")=>{
   ctx.save();ctx.textBaseline="middle";ctx.textAlign=align;ctx.fillStyle=fill;
   let font=size;setFont(ctx,font,weight);
   while(ctx.measureText(value).width>width&&font>11)setFont(ctx,--font,weight);
   ctx.fillText(value,x,y,width);ctx.restore();
  };
  // Reference background already contains the metallic title, ball, crown, date frame and neon heading.
  // Never paint over the artwork; replace only the date's printed interior.
  const dateFill=ctx.createLinearGradient(0,235,0,287);
  dateFill.addColorStop(0,"#ffffff");dateFill.addColorStop(.5,"#edf2fb");dateFill.addColorStop(1,"#ffffff");
  ctx.fillStyle=dateFill;rounded(ctx,325,235,497,52,24);ctx.fill();
  write(stampDate(data.day),573.5,261,474,33,palette.ink,950);
  const now=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Fortaleza",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  if(data.day!==now){
   // Change the label inside its existing neon outline only for dates other than today.
   const tomorrow=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Fortaleza",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(Date.now()+86400000));
   const title=ctx.createLinearGradient(0,320,0,369);
   title.addColorStop(0,palette.title[0]);title.addColorStop(1,palette.title[1]);
   ctx.fillStyle=title;rounded(ctx,329,320,420,49,22);ctx.fill();
   write(data.day===tomorrow?"JOGOS DE AMANHÃ":"JOGOS DO DIA",539,344.5,397,34,"#ffffff",950);
  }
  if(brand){ctx.save();ctx.shadowColor="#001024";ctx.shadowBlur=10;arenaLogo(ctx,brand,35,119,225,86);ctx.restore();}
  // Shared Arena Premium / Roxa / Vermelha renderer: split match panel,
  // silver competition + kickoff capsule, dedicated dark broadcast column.
  const team=(value:string,x:number,y:number,width:number)=>{
   const label=value.toUpperCase();setFont(ctx,23,900);
   const single=ctx.measureText(label).width;
   if(single<=width){write(label,x,y,width,23,"#fff",900);return;}
   const words=label.split(/\s+/);let best:[string,string]|null=null,score=Infinity;
   for(let i=1;i<words.length;i++){const first=words.slice(0,i).join(" "),second=words.slice(i).join(" ");const max=Math.max(ctx.measureText(first).width,ctx.measureText(second).width);if(max<score){score=max;best=[first,second];}}
   if(best&&score<single*.9){write(best[0],x,y-10,width,22,"#fff",900);write(best[1],x,y+11,width,22,"#fff",900);}
   else write(label,x,y,width,23,"#fff",900);
  };
  const cardColors=theme==="red"?["#ff353d","#b50918","#59040c"]:theme==="purple"?["#ae38f4","#6810ab","#30054f"]:["#208bfa","#0847a5","#041d4b"];
  if(!rows.length)write("SEM JOGOS CONFIRMADOS",540,700,960,46,"#fff",950);
  for(let i=0;i<rows.length;i++){
   const m=rows[i],{x,y,w,h}=arenaPremiumCardGeometry(i),cx=x+w/2;
   const panelY=y+18,panelH=h-18,splitTop=x+350,splitBottom=x+313;
   // Outer chrome and full-width dark substrate.
   const dark=ctx.createLinearGradient(0,panelY,0,panelY+panelH);dark.addColorStop(0,"#53565d");dark.addColorStop(.42,"#25272d");dark.addColorStop(1,"#07080b");
   ctx.save();ctx.shadowColor=color;ctx.shadowBlur=11;ctx.fillStyle=dark;rounded(ctx,x,panelY,w,panelH,18);ctx.fill();ctx.restore();
   ctx.save();rounded(ctx,x,panelY,w,panelH,18);ctx.clip();
   const colored=ctx.createLinearGradient(x,panelY,x+325,panelY+panelH);
   colored.addColorStop(0,cardColors[0]);colored.addColorStop(.48,cardColors[1]);colored.addColorStop(1,cardColors[2]);
   ctx.beginPath();ctx.moveTo(x,panelY);ctx.lineTo(splitTop,panelY);ctx.lineTo(splitBottom,panelY+panelH);ctx.lineTo(x,panelY+panelH);ctx.closePath();ctx.fillStyle=colored;ctx.fill();
   ctx.beginPath();ctx.moveTo(splitTop,panelY);ctx.lineTo(splitBottom,panelY+panelH);ctx.strokeStyle="#f4f4ff";ctx.lineWidth=4;ctx.stroke();
   const highlight=ctx.createLinearGradient(x,panelY,x+w,panelY);highlight.addColorStop(0,"#ffffff00");highlight.addColorStop(.45,"#ffffffb0");highlight.addColorStop(1,"#ffffff00");
   ctx.fillStyle=highlight;ctx.fillRect(x,panelY+2,w,2);
   ctx.restore();rounded(ctx,x,panelY,w,panelH,18);ctx.strokeStyle=color;ctx.lineWidth=2.4;ctx.stroke();rounded(ctx,x+1,panelY+1,w-2,panelH-2,17);ctx.strokeStyle="#e8e8f6";ctx.globalAlpha=.8;ctx.lineWidth=1;ctx.stroke();ctx.globalAlpha=1;
   // Compact white capsule, with full league and time on the same line.
   const pillW=426,px=cx-pillW/2,py=y-9;
   const cap=ctx.createLinearGradient(0,py,0,py+32);cap.addColorStop(0,"#ffffff");cap.addColorStop(.58,"#f4f5fa");cap.addColorStop(1,"#c5cad8");
   ctx.save();ctx.shadowColor="#000";ctx.shadowBlur=4;ctx.fillStyle=cap;rounded(ctx,px,py,pillW,32,16);ctx.fill();ctx.restore();
   write((m.league||"Campeonato").toUpperCase()+"  ·  "+(m.time||"A confirmar"),cx,py+16,pillW-20,22,"#111827",950);
   // Real crests above each team name; fixed central X.
   const left=x+82,right=x+235,crestY=y+31,crestSize=76;
   if(badges[i*2])arenaCleanCrest(ctx,badges[i*2]!,left-crestSize/2,crestY,crestSize,crestSize);else paintFallbackBadge(ctx,left-33,crestY+5,m.home,m.league,66);
   if(badges[i*2+1])arenaCleanCrest(ctx,badges[i*2+1]!,right-crestSize/2,crestY,crestSize,crestSize);else paintFallbackBadge(ctx,right-33,crestY+5,m.away,m.league,66);
   write("X",x+158,y+68,34,31,"#fff",950);
   team(footballTeamNamePtBR(m.home),left,y+130,142);
   team(footballTeamNamePtBR(m.away),right,y+130,139);
   // Broadcasters are separated from the match and use all available height.
   const channelX=x+426,channelW=142;
   const broadcasters=[...new Set((m.broadcasts||[]).map(v=>String(v).trim()).filter(Boolean))];
   const labels=broadcasters.length?broadcasters.slice(0,4).map(v=>v.toUpperCase()):["TRANSMISSÃO","NÃO INFORMADA"];
   if(broadcasters.length>4)labels.push("+"+(broadcasters.length-4));
   const lineCount=labels.length;
   const gap=lineCount===1?0:lineCount===2?35:lineCount===3?29:22;
   const firstY=y+89-(lineCount-1)*gap/2;
   labels.forEach((label,j)=>write(label,channelX,firstY+j*gap,channelW,lineCount===1?29:lineCount<=3?23:18,"#fff",900));
  }
  // Clean stadium reference has no contact placeholder. Draw only the reseller's contact badge.
  const phone=formatBrazilianWhatsApp(data.contact);
  if(phone){
   ctx.save();ctx.fillStyle="#052d22";rounded(ctx,34,1100,528,68,16);ctx.fill();
   ctx.strokeStyle="#58ce88";ctx.lineWidth=1.6;ctx.stroke();ctx.restore();
   whatsappIcon(ctx,47,1110);
   write("FALE PELO WHATSAPP",111,1116,430,15,"#baffd0",850,"left");
   write(phone,111,1144,430,30,"#ffffff",950,"left");
  }
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(v=>v?resolve(v):reject(Error("PNG indisponível")),"image/png"));
  await validatedPng(blob,1080*renderScale,1182*renderScale);return new File([blob],data.filename,{type:"image/png"});
 }finally{canvas.width=canvas.height=0;}
}

export async function drawFootballPngFallback(data:FootballCanvasData,thumbnail=false):Promise<File>{
  if(typeof document!=="undefined"&&document.fonts?.ready)await document.fonts.ready;
  const canvas=document.createElement("canvas");
  const renderScale=thumbnail ? 0.5 : SCALE;
  canvas.width=1080*renderScale;
  canvas.height=1350*renderScale;
  const ctx=canvas.getContext("2d",{alpha:false});
  if(!ctx)throw new Error("Canvas indisponível para renderizar o banner em alta resolução.");
  ctx.scale(renderScale,renderScale);
  const {matches,day,accent,logo,contact,filename,playerPhoto}=data;
  const kind=data.kind||"today";
  let rows=matches.slice(0,kind==="finished"?1:kind==="grid"?10:4);
  if(rows.length===0)throw new Error("Nenhum confronto encontrado para gerar a arte.");
  const finalScore=kind==="finished"&&isVerifiedFinishedFootballMatch(rows[0])
    ?parseFootballFinalScore(rows[0].scoreLabel):null;
  if(kind==="finished"&&!finalScore)
    throw new Error("O resultado ainda não foi confirmado pela fonte de jogos.");
  if(kind==="finished"&&finalScore){
    const match=rows[0];
    const [stadium,background,brand,homeBadge,awayBadge]=await Promise.all([
      loadImage("/assets/vitrine-futebol-estadio.webp","fundo do estádio",false),
      loadImage(data.finalBackground||"","fundo oficial de fim de jogo",!!data.finalBackground),
      loadImage(logo,"logo do revendedor",!!logo),
      loadTeamBadge(match.homeBadge||"",match.home,match.league),loadTeamBadge(match.awayBadge||"",match.away,match.league),
    ]);
    drawFinalNeon(ctx,data,match,stadium,background,brand,homeBadge,awayBadge,finalScore.home,finalScore.away);
    const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("Canvas não gerou PNG.")),"image/png"));
    await validatedPng(blob,1080*renderScale,1350*renderScale);canvas.width=canvas.height=0;
    return new File([blob],filename,{type:"image/png"});
  }
  const [stadium,brand,player,...badges]=await Promise.all([
    loadImage("/assets/vitrine-futebol-estadio.webp","fundo do estádio"),
    loadImage(logo,"logo do revendedor",!!logo),
    loadImage(playerPhoto||"","foto opcional do jogador",!!playerPhoto),
    ...rows.flatMap(m=>[
      loadTeamBadge(m.homeBadge||"",m.home,m.league),
      loadTeamBadge(m.awayBadge||"",m.away,m.league)
    ])
  ]);
  // A missing or blocked official image is not a reason to omit an actual
  // fixture. Both classic and 2-column layouts already paint a neutral badge
  // with team initials if loadTeamBadge returns null. This is visibly NOT an
  // official shield and preserves the real teams, dates and card dimensions.
  // RESTORED: the original user-approved "EVENTOS DE HOJE" sports poster
  // design. Native logical 1080×1350, rendered sharply at 2160×2700.
  // Keep the approved classic cards and typography, but share the exact same
  // color-reactive stadium as Modelo 2. Fim de Jogo retains its own backdrop.
  if(kind==="today"||kind==="grid"){
    drawAdaptiveGridBackdrop(ctx,stadium,accent);
  }else{
    const bg=ctx.createRadialGradient(905,350,20,480,650,1160);
    bg.addColorStop(0,accent);bg.addColorStop(.45,"#092451");bg.addColorStop(1,"#040e22");
    ctx.fillStyle=bg;ctx.fillRect(0,0,1080,1350);
    if(stadium){
      ctx.save();ctx.globalAlpha=.95;
      const tint=footballBackgroundStyle(accent);
      ctx.filter="hue-rotate("+tint.rotate+"deg) saturate("+tint.saturation+")";
      cover(ctx,stadium,0,0,1080,1350);ctx.restore();
    }
    const shade=ctx.createLinearGradient(0,0,0,1350);
    shade.addColorStop(0,"rgba(2,7,22,.50)");
    shade.addColorStop(.36,"rgba(2,7,22,.30)");
    shade.addColorStop(.73,"rgba(4,13,36,.39)");
    shade.addColorStop(1,"rgba(2,6,18,.66)");
    ctx.fillStyle=shade;ctx.fillRect(0,0,1080,1350);
    const glow=ctx.createRadialGradient(850,380,12,770,410,650);
    glow.addColorStop(0,accent+"22");glow.addColorStop(1,"rgba(0,0,0,0)");
    ctx.fillStyle=glow;ctx.fillRect(0,0,1080,1350);
  }
  if(kind!=="grid"&&player){
    ctx.save();ctx.globalAlpha=.40;contain(ctx,player,615,275,460,850);ctx.restore();
  }

  if(kind!=="grid"){
  // Original composition: logo upper-left; italic yellow/white two-line title.
  if(brand)contain(ctx,brand,52,83,332,155);
  ctx.save();
  ctx.shadowColor="rgba(0,0,0,.35)";ctx.shadowBlur=10;
  ctx.fillStyle="#ffcf3e";ctx.textAlign="left";ctx.textBaseline="middle";
  ctx.font="italic 1000 77px Arial,Helvetica,sans-serif";
  ctx.fillText(kind==="finished"?"FIM DE":"EVENTOS",430,118);
  ctx.fillStyle="#ffffff";
  ctx.font="italic 1000 61px Arial,Helvetica,sans-serif";
  ctx.fillText(kind==="finished"?"JOGO":"DE HOJE",430,184);
  ctx.restore();
  // Slightly torn and angled date strip, rather than a plain square label.
  ctx.save();ctx.fillStyle="#fffafa";
  ctx.beginPath();ctx.moveTo(435,221);ctx.lineTo(908,218);
  ctx.lineTo(928,268);ctx.lineTo(438,272);ctx.lineTo(427,226);
  ctx.closePath();ctx.fill();ctx.restore();
  fitText(ctx,stampDate(day),680,246,440,21,16,"center","#101116",1000);
  ctx.save();ctx.shadowColor="rgba(167,218,255,.65)";ctx.shadowBlur=13;
  ctx.fillStyle=accent;rounded(ctx,48,342,981,5,3);ctx.fill();ctx.restore();

  }
  if(kind==="grid"){
    drawTwoColumnGrid(ctx,rows,badges,accent,day,brand,canvas);
  }else{
  // Compact, curved fixture ribbons reproduce the APPROVED layout.
  const {cardHeight:rowHeight,gap,rowTop,badgeSize:flagSize,badgeOffset}=classicCardGeometry(rows.length);
  const cardLeft=48, cardWidth=984;
  for(let i=0;i<rows.length;i++){
    const m=rows[i], y=rowTop+i*(rowHeight+gap);
    ctx.save();ctx.shadowColor="rgba(0,0,0,.30)";
    ctx.shadowBlur=20;ctx.shadowOffsetY=7;
    ctx.fillStyle="#ffffff";rounded(ctx,cardLeft,y,cardWidth,rowHeight,23);ctx.fill();
    ctx.restore();
    ctx.save();rounded(ctx,cardLeft,y,cardWidth,rowHeight,23);ctx.clip();
    const panel=ctx.createLinearGradient(0,y,0,y+rowHeight);
    panel.addColorStop(0,"#ffffff");panel.addColorStop(.68,"#f4f7ff");panel.addColorStop(1,"#fff");
    ctx.fillStyle=panel;ctx.fillRect(cardLeft,y,cardWidth,rowHeight);
    ctx.restore();
    ctx.save();ctx.strokeStyle=accent;ctx.lineWidth=3;
    rounded(ctx,cardLeft+1,y+1,cardWidth-2,rowHeight-2,23);ctx.stroke();ctx.restore();

    const league=String(m.league||"FUTEBOL").toUpperCase();
    fitText(ctx,league,540,y+15,875,12,10,"center","#607087",900);
    // True circular flag/club crests: NO white ring, blue circles or 'K/PG'.
    const badgeY=y+badgeOffset,leftBadge=73,rightBadge=1031-flagSize-24;
    const midY=badgeY+flagSize/2;
    ctx.save();ctx.shadowColor="rgba(0,0,0,.18)";ctx.shadowBlur=5;ctx.shadowOffsetY=2;
    if(badges[i*2])contain(ctx,badges[i*2]!,leftBadge,badgeY,flagSize,flagSize);
    else paintFallbackBadge(ctx,leftBadge,badgeY,m.home,m.league,flagSize);
    if(badges[i*2+1])contain(ctx,badges[i*2+1]!,rightBadge,badgeY,flagSize,flagSize);
    else paintFallbackBadge(ctx,rightBadge,badgeY,m.away,m.league,flagSize);
    ctx.restore();
    fitTwoLines(ctx,footballTeamNamePtBR(m.home),leftBadge+flagSize+14,midY,316,"left");
    fitTwoLines(ctx,footballTeamNamePtBR(m.away),rightBadge-14,midY,316,"right");
    textLine(ctx,"X",540,midY,21,accent,"center",1000);

    const ribbonHeight=38, ribbonY=y+rowHeight-ribbonHeight;
    ctx.save();rounded(ctx,51,ribbonY,978,ribbonHeight,13);ctx.clip();
    ctx.fillStyle="#f1f5fa";ctx.fillRect(51,ribbonY,978*.62,ribbonHeight);
    const timeGradient=ctx.createLinearGradient(650,0,1030,0);
    timeGradient.addColorStop(0,"#063b84");timeGradient.addColorStop(.92,accent);
    ctx.fillStyle=timeGradient;ctx.fillRect(51+978*.62,ribbonY,978*.38,ribbonHeight);
    ctx.restore();
    channels(ctx,m.broadcasts||[],ribbonY+ribbonHeight/2);
    const clock=/^\d{2}:\d{2}$/.test(m.time||"")?m.time:"Horário indisponível";
    fitText(ctx,clock,849,ribbonY+ribbonHeight/2,322,23,16,"center","#ffffff",1000);
  }

  }
  // The original compact green WhatsApp strip AND a separate discreet footer
  // brand mark. Two deliberate placements, not repeated overlapping logos.
  const phone=formatBrazilianWhatsApp(contact);
  if(phone){
    ctx.save();ctx.shadowColor="rgba(0,0,0,.46)";ctx.shadowBlur=21;ctx.shadowOffsetY=8;
    const strip=ctx.createLinearGradient(54,0,464,0);
    strip.addColorStop(0,"#071f29");strip.addColorStop(.6,"#0b3440");
    strip.addColorStop(1,"#10483d");
    ctx.fillStyle=strip;rounded(ctx,54,1187,410,76,22);ctx.fill();ctx.restore();
    ctx.strokeStyle="#30e796";ctx.lineWidth=2;
    rounded(ctx,54,1187,410,76,22);ctx.stroke();
    whatsappIcon(ctx,73,1201);
    textLine(ctx,"FALE PELO WHATSAPP",138,1213,13,"#71edb1","left",900);
    fitText(ctx,phone,138,1241,300,28,21,"left","#ffffff",1000);
  }
  if(kind==="grid"){
    // Footer follows the Stream Monitor identity, but is not a second logo.
    const x=580,y=1187,w=455,h=76;
    const footer=ctx.createLinearGradient(x,0,x+w,0);
    footer.addColorStop(0,"#0a2650");footer.addColorStop(1,accent);
    ctx.fillStyle=footer;rounded(ctx,x,y,w,h,20);ctx.fill();
    ctx.strokeStyle=gridTitleColor(accent);ctx.lineWidth=2;
    rounded(ctx,x,y,w,h,20);ctx.stroke();
    textLine(ctx,"ASSISTA EM",x+w/2,y+27,19,"#ffffff","center",900);
    textLine(ctx,"QUALQUER DISPOSITIVO",x+w/2,y+53,18,"#ffffff","center",900);
  }else if(brand)contain(ctx,brand,817,1188,210,76);
  // White torn-paper top and bottom borders are applied LAST, as in the CSS.
  torn(ctx);
  const blob=await new Promise<Blob>((resolve,reject)=>
    canvas.toBlob(b=>b?resolve(b):reject(new Error("Canvas não gerou PNG.")),"image/png"));
  if(blob.size<1000)throw new Error("A imagem final está vazia.");
  await validatedPng(blob,1080*renderScale,1350*renderScale);
  canvas.width=canvas.height=0; // release ~24 MB on Safari
  return new File([blob],filename,{type:"image/png"});
}
