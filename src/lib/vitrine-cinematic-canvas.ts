export type CinematicFormat="portrait"|"square"|"story"|"landscape";
export type CinematicMode="banner"|"video";
export type CinematicOptions={
  mode:CinematicMode;
  template?:"classic"|"premium"|"showcase";
  showcase?:{rating:number|null;popularity:number|null;seasons:number|null;episodes:number|null;runtime:number|null;genres:string[];cast:{name:string;character:string;photo:CanvasImageSource|null}[]};
  mediaType?:"movie"|"tv";
  width:number;
  height:number;
  title:string;
  overview:string;
  year:string;
  genre:string;
  classification:string;
  label:string;
  brand:string;
  whatsapp:string;
  color:string;
  logoPosition:"left"|"right";
  lighting:"natural"|"blue"|"warm";
  posterVisible:boolean;
  background:CanvasImageSource|null;
  backgroundIsPoster:boolean;
  poster:CanvasImageSource|null;
  logo:CanvasImageSource|null;
  video:HTMLVideoElement|null;
  deviceBanner?:{enabled:boolean;title:string;background:string;accent:string;text:string;icons:string};
  /** Region captured from a user-shared browser tab, in source pixel coordinates. */
  videoCrop?:{sx:number;sy:number;sw:number;sh:number}|null;
};
export const cinematicFormats={
  portrait:{width:1080,height:1350,label:"Feed · 1080 × 1350"},
  square:{width:1080,height:1080,label:"Quadrado · 1080 × 1080"},
  story:{width:1080,height:1920,label:"Stories / Reels · 1080 × 1920"},
  landscape:{width:1920,height:1080,label:"Horizontal · 1920 × 1080"},
} as const;

function imageSize(image:CanvasImageSource){
  if(image instanceof HTMLVideoElement)return {width:image.videoWidth,height:image.videoHeight};
  if(image instanceof HTMLImageElement)return {width:image.naturalWidth,height:image.naturalHeight};
  if(image instanceof HTMLCanvasElement)return {width:image.width,height:image.height};
  return {width:0,height:0};
}
function cover(ctx:CanvasRenderingContext2D,img:CanvasImageSource,x:number,y:number,w:number,h:number){
  const {width:iw,height:ih}=imageSize(img);
  if(!iw||!ih)return;
  const scale=Math.max(w/iw,h/ih);
  const ww=iw*scale,hh=ih*scale;
  ctx.drawImage(img,x+(w-ww)/2,y+(h-hh)/2,ww,hh);
}
function contain(ctx:CanvasRenderingContext2D,img:CanvasImageSource,x:number,y:number,w:number,h:number){
  const {width:iw,height:ih}=imageSize(img);
  if(!iw||!ih)return;
  const scale=Math.min(w/iw,h/ih);
  const ww=iw*scale,hh=ih*scale;
  ctx.drawImage(img,x+(w-ww)/2,y+(h-hh)/2,ww,hh);
}
function roundRect(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number){
  ctx.beginPath();
  ctx.roundRect(x,y,w,h,Math.min(r,w/2,h/2));
}

/** Format Brazilian WhatsApp numbers without inventing a country code. */
export function formatCinematicWhatsApp(raw:string){
  const input=raw.replace(/\D/g,"");
  const digits=input.startsWith("55")&&(input.length===12||input.length===13)
    ?input.slice(2):input;
  if(digits.length===11)return `(${digits.slice(0,2)}) ${digits.slice(2,7)}-${digits.slice(7)}`;
  if(digits.length===10)return `(${digits.slice(0,2)}) ${digits.slice(2,6)}-${digits.slice(6)}`;
  return digits.slice(0,15);
}
/** WhatsApp-inspired contact badge, vector rendered directly in PNG and MP4. */
function drawContactBadge(ctx:CanvasRenderingContext2D,x:number,y:number,text:string,maxW:number,wide:boolean){
  ctx.save();
  const size=wide?32:29;
  ctx.font="800 "+size+"px Arial, Helvetica, sans-serif";
  let label=text;
  const padding=27,iconSize=56,gap=15,minimum=210;
  const allowed=Math.max(minimum,maxW);
  while(label.length>1&&ctx.measureText(label).width+padding*2+iconSize+gap>allowed){
    label=label.slice(0,-2).trimEnd()+"…";
  }
  const badgeW=Math.min(allowed,Math.max(minimum,ctx.measureText(label).width+padding*2+iconSize+gap));
  const h=76;
  ctx.fillStyle="rgba(7,22,28,0.91)";
  roundRect(ctx,x,y,badgeW,h,24);ctx.fill();
  ctx.strokeStyle="rgba(57,220,139,0.45)";ctx.lineWidth=2;
  roundRect(ctx,x+1,y+1,badgeW-2,h-2,23);ctx.stroke();
  const cx=x+padding+26,cy=y+h/2;
  // Green speech bubble, with a compact white handset symbol.
  ctx.fillStyle="#25D366";
  ctx.beginPath();ctx.arc(cx,cy,25,0,Math.PI*2);ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx-13,cy+17);ctx.lineTo(cx-18,cy+26);ctx.lineTo(cx-4,cy+19);
  ctx.fill();
  ctx.fillStyle="#fff";
  ctx.beginPath();
  ctx.moveTo(cx-10,cy-13);
  ctx.bezierCurveTo(cx-16,cy-12,cx-16,cy-1,cx-10,cy+8);
  ctx.bezierCurveTo(cx-4,cy+17,cx+7,cy+19,cx+12,cy+12);
  ctx.lineTo(cx+7,cy+5);ctx.lineTo(cx+2,cy+8);
  ctx.bezierCurveTo(cx-3,cy+5,cx-7,cy+1,cx-8,cy-4);
  ctx.lineTo(cx-4,cy-8);ctx.closePath();ctx.fill();
  ctx.textAlign="left";ctx.textBaseline="middle";
  ctx.fillStyle="#f5fff9";
  ctx.fillText(label,x+padding+iconSize+gap,y+h/2+1);
  ctx.restore();
}
function wrap(ctx:CanvasRenderingContext2D,text:string,x:number,y:number,maxWidth:number,lineHeight:number,maxLines:number){
  const words=text.replace(/\s+/g," ").trim().split(" ");
  let lines:string[]=[],line="";
  for(const word of words){
    const next=line?line+" "+word:word;
    if(ctx.measureText(next).width>maxWidth&&line){lines.push(line);line=word;}else line=next;
  }
  if(line)lines.push(line);
  if(lines.length>maxLines){
    lines=lines.slice(0,maxLines);
    let last=lines[maxLines-1];
    while(last.length>0&&ctx.measureText(last+"…").width>maxWidth)last=last.slice(0,-1);
    lines[maxLines-1]=last.trimEnd()+"…";
  }
  for(let i=0;i<lines.length;i++)ctx.fillText(lines[i],x,y+i*lineHeight);
  return y+lines.length*lineHeight;
}
/**
 * Summarize only the synopsis supplied by TMDB/editor. Favor complete
 * sentences and natural clause boundaries; never draw a trailing "...".
 * All variants use measured text rather than a fixed character count.
 */
function synopsisSentences(input:string):string[]{
  const trailingIncomplete=/(?:\.{3,}|…)\s*$/.test(input.trim());
  const text=input
    .replace(/\.{2,}|…/g,".")
    .replace(/\s+/g," ")
    .trim();
  if(!text)return [];
  // Protect initials in film-character names such as "Wile E. Coyote".
  const protectedText=text.replace(/\b([A-Z])\.\s+(?=[A-Z])/g,"$1\uE000 ");
  const sentences=protectedText
    .split(/(?<=[.!?])\s+(?=[A-ZÀ-Ú])/)
    .map(part=>part.replace(/\uE000/g,".").trim())
    .filter(Boolean)
    .map(part=>/[.!?]$/.test(part)?part:part+".");
  // The TMDB description may end with a syntactically incomplete "...,"
  // segment. Prefer the complete preceding sentences, never invent an end.
  if(trailingIncomplete&&sentences.length>1)sentences.pop();
  return sentences;
}
function measureSynopsisLines(
  ctx:CanvasRenderingContext2D,text:string,maxWidth:number,
):string[]{
  const words=text.trim().split(/\s+/).filter(Boolean);
  const lines:string[]=[];
  let current="";
  for(const word of words){
    const proposed=current?current+" "+word:word;
    if(current&&ctx.measureText(proposed).width>maxWidth){
      lines.push(current);
      current=word;
    }else current=proposed;
  }
  if(current)lines.push(current);
  return lines;
}
function renderAdaptiveSynopsis(
  ctx:CanvasRenderingContext2D,source:string,x:number,y:number,width:number,
  availableHeight:number,preferredSize:number,minimumSize:number,maxLines:number,
){
  const original=synopsisSentences(source);
  const fallback="Sinopse disponível em breve.";
  const sentences=original.length?original:[fallback];
  const full=sentences.join(" ");
  const candidates:string[]=[full];
  // Produce coherent summaries from the original TMDB prose.
  for(let count=sentences.length-1;count>=1;count--){
    candidates.push(sentences.slice(0,count).join(" "));
  }
  // A very long first sentence can have a shorter meaningful final clause.
  const first=sentences[0];
  const clauses=first.split(/,\s+/);
  if(clauses.length>1){
    for(let offset=1;offset<clauses.length;offset++){
      const remainder=clauses.slice(offset).join(", ").trim();
      if(remainder.length>=34&&remainder.length<first.length){
        candidates.push(remainder[0].toUpperCase()+remainder.slice(1).replace(/[,.!?]+$/,"")+".");
      }
    }
  }
  let chosen:string[]|null=null;
  let chosenSize=preferredSize;
  const limit=Math.max(1,Math.floor(availableHeight/((minimumSize)*1.32)));
  // Prefer a short, complete idea at a readable size over a tiny font.
  for(let font=preferredSize;font>=minimumSize;font-=2){
    const lineHeight=Math.ceil(font*1.38);
    const linesAllowed=Math.min(maxLines,Math.floor(availableHeight/lineHeight));
    if(linesAllowed<1)continue;
    ctx.font=`500 ${font}px Arial, Helvetica, sans-serif`;
    for(const candidate of candidates){
      const lines=measureSynopsisLines(ctx,candidate,width);
      if(lines.length<=linesAllowed&&lines.every(l=>ctx.measureText(l).width<=width)){
        chosen=lines;
        chosenSize=font;
        break;
      }
    }
    if(chosen)break;
  }
  if(!chosen){
    // Last resort: preserve a short clause, ending with a full stop.
    // There is never a single dangling word or an ellipsis.
    chosenSize=minimumSize;
    const lineHeight=Math.ceil(chosenSize*1.38);
    const maxTextLines=Math.max(1,Math.min(maxLines,Math.floor(availableHeight/lineHeight),limit));
    ctx.font=`500 ${chosenSize}px Arial, Helvetica, sans-serif`;
    const words=first.split(/\s+/).filter(Boolean);
    while(words.length>3){
      const candidate=words.join(" ").replace(/[,;:.!?]+$/,"")+".";
      const trial=measureSynopsisLines(ctx,candidate,width);
      if(trial.length<=maxTextLines&&trial.every(l=>ctx.measureText(l).width<=width)){
        chosen=trial;break;
      }
      words.pop();
    }
    chosen??=measureSynopsisLines(ctx,"Confira a história deste título.",width).slice(0,maxTextLines);
  }
  const lineHeight=Math.ceil(chosenSize*1.38);
  ctx.font=`500 ${chosenSize}px Arial, Helvetica, sans-serif`;
  for(let i=0;i<chosen.length;i++){
    ctx.fillText(chosen[i],x,y+i*lineHeight);
  }
}

/** Compact reseller device strip, shared by live preview and PNG/JPG exports. */
function drawDeviceStrip(ctx:CanvasRenderingContext2D,opt:CinematicOptions,x:number,y:number,w:number,h:number){
  const style=opt.deviceBanner;
  if(!style?.enabled||opt.mode!=="banner")return;
  const valid=(v:string,fallback:string)=>/^#[0-9a-f]{6}$/i.test(v)?v:fallback;
  const bg=valid(style.background,"#120c2b"),accent=valid(style.accent,"#a855f7");
  const ink=valid(style.text,"#ffffff"),iconInk=valid(style.icons,"#e9d5ff");
  ctx.save();
  ctx.shadowColor=accent;ctx.shadowBlur=20;
  roundRect(ctx,x,y,w,h,22);ctx.fillStyle=bg;ctx.globalAlpha=.94;ctx.fill();
  ctx.globalAlpha=1;ctx.shadowBlur=0;ctx.strokeStyle=accent;ctx.lineWidth=3;ctx.stroke();
  const leftWidth=w*.38;
  const shine=ctx.createLinearGradient(x,y,x+leftWidth,y);
  shine.addColorStop(0,accent);shine.addColorStop(1,bg);
  ctx.fillStyle=shine;roundRect(ctx,x+3,y+3,leftWidth-3,h-6,19);ctx.fill();
  ctx.fillStyle=ink;ctx.textAlign="center";ctx.textBaseline="middle";
  const compact=h<95;
  ctx.font="900 "+(compact?19:23)+"px Arial, sans-serif";
  const title=(style.title||"DISPONÍVEL EM").trim();
  const words=title.split(/\s+/);
  const lines:string[]=[];let line="";
  for(const word of words){
    const proposed=line?line+" "+word:word;
    if(line&&ctx.measureText(proposed).width>leftWidth-22){lines.push(line);line=word;}else line=proposed;
  }
  if(line)lines.push(line);
  const shown=lines.slice(0,3);
  shown.forEach((v,i)=>ctx.fillText(v,x+leftWidth/2,y+h/2+(i-(shown.length-1)/2)*(compact?21:26),leftWidth-20));
  const devices=[["TV Smart","tv"],["TV Box","box"],["Celular","phone"],["PC","pc"]] as const;
  const step=(w-leftWidth-16)/4;
  devices.forEach(([label,type],i)=>{
    const cx=x+leftWidth+8+step*(i+.5), cy=y+h*.38;
    ctx.save();ctx.strokeStyle=iconInk;ctx.lineWidth=3;ctx.lineJoin="round";ctx.lineCap="round";
    if(type==="tv"||type==="pc"){
      ctx.strokeRect(cx-16,cy-12,32,23);
      ctx.beginPath();ctx.moveTo(cx,cy+11);ctx.lineTo(cx,cy+18);ctx.moveTo(cx-10,cy+18);ctx.lineTo(cx+10,cy+18);ctx.stroke();
    }else if(type==="phone"){
      roundRect(ctx,cx-9,cy-16,18,33,4);ctx.stroke();
      ctx.beginPath();ctx.arc(cx,cy+12,1.3,0,Math.PI*2);ctx.fillStyle=iconInk;ctx.fill();
    }else{
      roundRect(ctx,cx-18,cy-7,36,23,5);ctx.stroke();
      ctx.beginPath();ctx.arc(cx-7,cy+4,1,0,Math.PI*2);ctx.arc(cx,cy+4,1,0,Math.PI*2);ctx.fillStyle=iconInk;ctx.fill();
      ctx.beginPath();ctx.arc(cx,cy-12,13,Math.PI*1.25,Math.PI*1.75);ctx.stroke();
    }
    ctx.fillStyle=ink;ctx.font="700 "+(compact?13:17)+"px Arial, sans-serif";
    ctx.fillText(label,cx,y+h*.78,step-6);ctx.restore();
  });
  ctx.restore();
}

export function cinematicVideoFrameRect(
  ctx:CanvasRenderingContext2D,opt:Omit<CinematicOptions,"video">
){
  const w=opt.width,h=opt.height,wide=w>h;
  const margin=wide?100:68;
  const fontSize=wide?82:h>=1900?78:60;
  const titleY=wide?250:h>=1900?420:275;
  const maxWidth=wide?w*.67:w-margin*2;
  ctx.save();ctx.font="900 "+fontSize+"px Arial, Helvetica, sans-serif";
  let lines:string[]=[],line="";
  for(const word of opt.title.replace(/\s+/g," ").trim().split(" ")){
    const joined=line?line+" "+word:word;
    if(ctx.measureText(joined).width>maxWidth&&line){lines.push(line);line=word;}else line=joined;
  }
  if(line)lines.push(line);
  ctx.restore();
  const count=Math.max(1,Math.min(2,lines.length));
  const metadataY=titleY+count*fontSize*1.11+16;
  const x=margin,y=Math.max(wide?330:h>=1900?720:430,metadataY+(h>=1900?70:45));
  const width=w-margin*2,height=Math.round(width*9/16);
  return {x,y,width,height};
}
/** Paint only the changing MP4 region. Static backdrop, text, logo and footer
 * are drawn once outside the recording loop to avoid dropped frames and stalls.
 * Call with the same transform as the full artwork (e.g. 2/3 for WhatsApp).
 */
export function paintCinematicVideoFrame(
  ctx:CanvasRenderingContext2D,
  artwork:Omit<CinematicOptions,"video">,
  video:HTMLVideoElement,
){
  if(video.readyState<2||!video.videoWidth||!video.videoHeight)return;
  const {x,y,width,height}=cinematicVideoFrameRect(ctx,artwork);
  ctx.save();
  roundRect(ctx,x,y,width,height,18);
  ctx.clip();
  ctx.fillStyle="#020611";
  ctx.fillRect(x,y,width,height);
  // Letterbox rather than crop or distort the original video.
  contain(ctx,video,x,y,width,height);
  ctx.restore();
}

/** Cinematic premium — official poster on the left, editorial details on the right. */
function renderPremiumBanner(ctx:CanvasRenderingContext2D,opt:CinematicOptions){
  const {width:w,height:h}=opt, W=1080,H=1350;
  const accent=/^#[0-9a-f]{6}$/i.test(opt.color)?opt.color:"#4f85ff";
  ctx.save();ctx.clearRect(0,0,w,h);ctx.scale(w/W,h/H);
  ctx.fillStyle="#080d1b";ctx.fillRect(0,0,W,H);
  const bg=opt.background??opt.poster;
  if(bg)cover(ctx,bg,0,0,W,H);
  const shade=ctx.createLinearGradient(0,0,0,H);shade.addColorStop(0,"#06102077");shade.addColorStop(.45,"#080e209c");shade.addColorStop(1,"#05091afc");ctx.fillStyle=shade;ctx.fillRect(0,0,W,H);
  const side=ctx.createLinearGradient(0,0,W,0);side.addColorStop(0,"#080e1c40");side.addColorStop(1,"#080e1ce0");ctx.fillStyle=side;ctx.fillRect(0,0,W,H);
  const glow=ctx.createRadialGradient(1050,800,0,1050,800,850);glow.addColorStop(0,accent+"66");glow.addColorStop(1,accent+"00");ctx.fillStyle=glow;ctx.fillRect(0,0,W,H);
  const gold="#ffcf63";
  const text=(s:string,x:number,y:number,size:number,color:string,weight=700,max=480)=>{ctx.textAlign="left";ctx.textBaseline="middle";ctx.fillStyle=color;ctx.font=weight+" "+size+"px Arial, sans-serif";ctx.fillText(s,x,y,max);};
  const lines=(s:string,max:number,size:number,weight=400,maxLines=6)=>{ctx.font=weight+" "+size+"px Arial,sans-serif";const result:string[]=[];let line="";for(const word of s.trim().split(/\s+/)){const next=line?line+" "+word:word;if(line&&ctx.measureText(next).width>max){result.push(line);line=word;}else line=next;}if(line)result.push(line);if(result.length>maxLines){const last=result[maxLines-1];result.splice(maxLines);let clipped=last;while(clipped&&ctx.measureText(clipped+"…").width>max)clipped=clipped.slice(0,-1);result[maxLines-1]=clipped+"…";}return result;};
  const pill=(x:number,y:number,pw:number,ph:number,fill:string,stroke:string)=>{ctx.fillStyle=fill;roundRect(ctx,x,y,pw,ph,ph/2);ctx.fill();ctx.strokeStyle=stroke;ctx.lineWidth=2;ctx.stroke();};
  // Align the logo and slogan on a shared centerline with a slim gold separator.
  if(opt.logo)contain(ctx,opt.logo,40,42,205,130);else text(opt.brand||"Stream Monitor",40,106,34,"#fff",900,205);
  const separator=ctx.createLinearGradient(0,70,0,142);separator.addColorStop(0,gold+"22");separator.addColorStop(.5,gold);separator.addColorStop(1,gold+"22");
  ctx.fillStyle=separator;ctx.fillRect(267,70,2,72);
  text("SEU CONTEÚDO",288,91,23,"#fff",800,330);text("EM UM SÓ LUGAR",288,121,23,"#f0e9d9",600,330);
  pill(697,47,346,63,"#080d1be6",gold);text("NOVIDADE NA GRADE",724,78,25,gold,900,292);
  const px=40,py=235,pw=490,ph=770;
  ctx.save();ctx.shadowColor=accent+"99";ctx.shadowBlur=24;ctx.fillStyle="#091322";roundRect(ctx,px,py,pw,ph,18);ctx.fill();ctx.restore();
  ctx.save();roundRect(ctx,px,py,pw,ph,18);ctx.clip();if(opt.poster)cover(ctx,opt.poster,px,py,pw,ph);else if(bg)cover(ctx,bg,px,py,pw,ph);ctx.restore();
  ctx.strokeStyle=gold;ctx.lineWidth=3;roundRect(ctx,px,py,pw,ph,18);ctx.stroke();
  const x=565,max=470;
  pill(x,314,174,46,gold,gold);text(opt.mediaType==="tv"?"SÉRIE":"FILME",x+30,337,24,"#121624",900,112);
  let titleSize=55;let titleLines=lines(opt.title.toUpperCase(),max,titleSize,900,3);
  if(titleLines.length>=3){titleSize=46;titleLines=lines(opt.title.toUpperCase(),max,titleSize,900,3);}
  titleLines.forEach((l,i)=>text(l,x,420+i*(titleSize+8),titleSize,"#fff",900,max));
  const metaY=Math.max(610,440+titleLines.length*(titleSize+8));
  if(opt.year){pill(x,metaY,122,48,"#0c1626",gold);text(opt.year,x+20,metaY+24,29,"#fff",900,84);}
  text(opt.genre.toUpperCase(),opt.year?x+142:x,metaY+24,20,gold,800,opt.year?max-142:max);
  ctx.strokeStyle=gold+"88";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,metaY+80);ctx.lineTo(1040,metaY+80);ctx.stroke();
  text("SINOPSE",x,metaY+119,29,gold,900,max);
  const sy=metaY+166,step=32,maxLines=Math.max(2,Math.floor((1055-sy)/step));
  lines(opt.overview||"Sinopse não disponível.",max,25,500,maxLines).forEach((l,i)=>text(l,x,sy+i*step,25,"#f1f4ff",500,max));
  ctx.strokeStyle=gold+"b0";ctx.beginPath();ctx.moveTo(40,1122);ctx.lineTo(1040,1122);ctx.stroke();
  text("DISPONÍVEL NO NOSSO APP",45,1163,32,gold,900,620);
  text("Filmes e séries para assistir onde quiser.",45,1203,24,"#f2f6ff",500,620);
  // Lower the CTA and align it with the contact badge; keep clear of the bottom edge.
  const ctaY=1244,ctaH=74;
  const cta=ctx.createLinearGradient(685,ctaY,1040,ctaY+ctaH);cta.addColorStop(0,"#dca52c");cta.addColorStop(.5,"#ffdd80");cta.addColorStop(1,"#f5bb40");
  ctx.save();ctx.shadowColor="#ffbd3850";ctx.shadowBlur=18;ctx.fillStyle=cta;roundRect(ctx,685,ctaY,355,ctaH,37);ctx.fill();ctx.restore();
  ctx.strokeStyle="#ffe6a0";ctx.lineWidth=2;roundRect(ctx,686,ctaY+1,353,ctaH-2,36);ctx.stroke();
  ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle="#131524";ctx.font="900 28px Arial, sans-serif";ctx.fillText("ASSINE AGORA  →",862.5,ctaY+ctaH/2,305);
  const phone=formatCinematicWhatsApp(opt.whatsapp);if(phone)drawContactBadge(ctx,45,1243,phone,610,true);
  ctx.restore();
}


/** Admin Showcase: same official title, distinct scene + cover, 1080x1350. */

function renderShowcaseBanner(ctx:CanvasRenderingContext2D,opt:CinematicOptions){
 const W=1080,H=1350,a=/^#[0-9a-f]{6}$/i.test(opt.color)?opt.color:"#ef4444",data=opt.showcase;
 const light="#f8f7ff",soft="#d5d9e5";ctx.save();ctx.scale(opt.width/W,opt.height/H);ctx.clearRect(0,0,W,H);
 ctx.fillStyle="#111520";ctx.fillRect(0,0,W,H);
 if(opt.background){ctx.save();ctx.beginPath();ctx.rect(0,0,W,750);ctx.clip();if(opt.backgroundIsPoster)ctx.filter="blur(12px)";cover(ctx,opt.background,0,0,W,720);ctx.restore();}
 // Keep the actual scene luminous; fade only around text and the lower information area.
 const shade=ctx.createLinearGradient(0,0,0,750);shade.addColorStop(0,"#070b1a8c");shade.addColorStop(.16,"#080d160d");shade.addColorStop(.45,"#080d1600");shade.addColorStop(.68,"#10152050");shade.addColorStop(.88,"#111520ec");shade.addColorStop(1,"#111520");ctx.fillStyle=shade;ctx.fillRect(0,0,W,750);
 const base=ctx.createLinearGradient(0,670,W,H);base.addColorStop(0,"#111520");base.addColorStop(.55,"#202632");base.addColorStop(1,"#151827");ctx.fillStyle=base;ctx.fillRect(0,750,W,H-750);
 const glow=ctx.createRadialGradient(1030,1050,0,1030,1050,800);glow.addColorStop(0,a+"65");glow.addColorStop(.45,a+"24");glow.addColorStop(1,a+"00");ctx.fillStyle=glow;ctx.fillRect(0,550,W,H-550);
 const rim=ctx.createLinearGradient(0,0,W,0);rim.addColorStop(0,a+"00");rim.addColorStop(.42,a);rim.addColorStop(.6,"#ffffffd0");rim.addColorStop(1,a+"00");ctx.fillStyle=rim;ctx.fillRect(32,20,1016,3);
 // Soft light trails confined to the edge so the reading area remains clear.
 ctx.save();ctx.strokeStyle=a+"45";ctx.lineWidth=2;ctx.shadowColor=a;ctx.shadowBlur=12;for(let i=0;i<3;i++){ctx.beginPath();ctx.moveTo(710,1350+i*15);ctx.bezierCurveTo(900,1270+i*15,1000,1120+i*15,1100,1130+i*15);ctx.stroke();}ctx.restore();
 const text=(v:string,x:number,y:number,size:number,ink=light,weight=600,max=1000,align:CanvasTextAlign="left",family="Arial, sans-serif")=>{ctx.textAlign=align;ctx.textBaseline="middle";ctx.font=weight+" "+size+"px "+family;ctx.fillStyle=ink;ctx.fillText(v,x,y,max);};
 const glass=(x:number,y:number,w:number,h:number,r:number,stroke="#ffffff35")=>{const g=ctx.createLinearGradient(x,y,x,y+h);g.addColorStop(0,"#252c40cf");g.addColorStop(1,"#111727dc");roundRect(ctx,x,y,w,h,r);ctx.fillStyle=g;ctx.fill();ctx.strokeStyle=stroke;ctx.lineWidth=1.5;ctx.stroke();};
 const pill=(x:number,y:number,w:number,h:number,fill:string,stroke:string)=>{roundRect(ctx,x,y,w,h,h/2);ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=stroke;ctx.lineWidth=1.5;ctx.stroke();};
 // Header and badge, leaving the hero unobstructed.
 if(opt.logo)contain(ctx,opt.logo,38,32,202,84);else text(opt.brand||"STREAM MONITOR",38,73,29,light,900,204);
 ctx.fillStyle="#ffffff60";ctx.fillRect(253,45,2,58);text("FILMES E SÉRIES",274,62,22,light,800,440);text("QUE CONECTAM EMOÇÕES",274,89,18,soft,500,450);
 ctx.save();ctx.shadowColor=a;ctx.shadowBlur=18;roundRect(ctx,38,137,292,52,26);ctx.fillStyle=a;ctx.fill();ctx.restore();pill(38,137,292,52,a+"e8","#ffffff70");text("★  SUPER DESTAQUE",184,163,23,"#ffffff",900,260,"center");pill(343,137,119,52,"#151827bd","#ffffff60");text(opt.mediaType==="tv"?"SÉRIE":"FILME",402.5,163,23,light,800,100,"center");
 const px=38,py=472,pw=188,ph=282,tx=opt.poster?252:38;
 glass(240,488,802,266,24);
 if(opt.poster){ctx.save();ctx.shadowColor=a;ctx.shadowBlur=26;roundRect(ctx,px,py,pw,ph,17);ctx.fillStyle="#202536";ctx.fill();ctx.shadowBlur=0;ctx.clip();cover(ctx,opt.poster,px,py,pw,ph);ctx.restore();roundRect(ctx,px,py,pw,ph,17);ctx.strokeStyle="#ffffffb0";ctx.lineWidth=2;ctx.stroke();}
 const score=typeof data?.rating==="number"&&data.rating>0&&data.rating<=10,tw=(score?840:1018)-tx-10,title=(opt.title||"Selecione um título").trim();
 let fs=52,lines:string[]=[];for(;fs>=30;fs-=2){ctx.font="800 "+fs+"px Arial, sans-serif";lines=measureSynopsisLines(ctx,title,tw);if(lines.length<=3&&lines.every(l=>ctx.measureText(l).width<=tw))break;}
 const titleLines=lines.slice(0,3);if(lines.length>3)titleLines[2]=titleLines[2].replace(/[.…]+$/,"")+"…";const titleGradient=ctx.createLinearGradient(0,505,0,640);titleGradient.addColorStop(0,"#ffffff");titleGradient.addColorStop(1,"#e3e6f2");ctx.textAlign="left";ctx.textBaseline="middle";ctx.font="800 "+Math.max(30,fs)+"px Arial, sans-serif";ctx.fillStyle=titleGradient;ctx.shadowColor="#0007";ctx.shadowBlur=6;titleLines.forEach((v,i)=>ctx.fillText(v,tx+12,521+i*50,tw));ctx.shadowBlur=0;
 if(score){const cx=947,cy=566,r=59;ctx.lineWidth=9;ctx.strokeStyle="#ffffff22";ctx.beginPath();ctx.arc(cx,cy,r,0,2*Math.PI);ctx.stroke();ctx.strokeStyle="#43e9b0";ctx.lineCap="round";ctx.shadowColor="#43e9b0";ctx.shadowBlur=12;ctx.beginPath();ctx.arc(cx,cy,r,-Math.PI/2,-Math.PI/2+2*Math.PI*data!.rating!/10);ctx.stroke();ctx.shadowBlur=0;ctx.lineCap="butt";text(Math.round(data!.rating!*10)+"%",cx,560,35,"#72ffcb",900,108,"center");text("NOTA",cx,589,15,light,700,90,"center");}
 const meta=[opt.year,data?.seasons!=null?data.seasons+" temp.":"",data?.episodes!=null?data.episodes+" episódios":"",data?.runtime?data.runtime+" min":"",score?data!.rating!.toFixed(1)+" ★":""].filter(Boolean).join("   ·   ");text(meta,tx+12,665,23,soft,700,1018-tx-12);
 let gx=tx+12;for(const genre of (data?.genres??[]).slice(0,3)){ctx.font="700 20px Arial";const gw=Math.min(1018-gx,ctx.measureText(genre.toUpperCase()).width+34);if(gw<65)break;pill(gx,696,gw,38,"#ffffff0e",a+"99");text(genre.toUpperCase(),gx+gw/2,715,20,light,700,gw-15,"center");gx+=gw+9;}
 const cast=data?.cast??[],pop=data?.popularity,hasPop=typeof pop==="number"&&Number.isFinite(pop);
 const sy=777;ctx.fillStyle=a;roundRect(ctx,39,sy,4,113,2);ctx.fill();text("SINOPSE",54,sy+10,22,light,900,950);ctx.fillStyle=light;ctx.textAlign="left";ctx.textBaseline="top";renderAdaptiveSynopsis(ctx,opt.overview,54,sy+33,980,cast.length||hasPop?84:190,25,22,cast.length||hasPop?3:5);
 let castY=921;
 if(hasPop){const y=908;text("↗  POPULARIDADE",42,y,20,soft,800,310);const g=ctx.createLinearGradient(325,0,790,0);g.addColorStop(0,a+"00");g.addColorStop(.6,a);g.addColorStop(1,"#ffffffb0");ctx.fillStyle=g;roundRect(ctx,325,y-2,465,4,2);ctx.fill();text(pop.toLocaleString("pt-BR",{maximumFractionDigits:1}),1036,y,24,light,900,220,"right");castY=949;}
 if(cast.length){text("ELENCO PRINCIPAL",42,castY,22,light,900,400);ctx.strokeStyle="#ffffff35";ctx.beginPath();ctx.moveTo(311,castY);ctx.lineTo(1037,castY);ctx.stroke();const step=996/cast.length;cast.forEach((p,i)=>{const cx=42+step*(i+.5),cy=castY+65,r=42;ctx.save();ctx.shadowColor=a;ctx.shadowBlur=10;ctx.beginPath();ctx.arc(cx,cy,r+2,0,2*Math.PI);ctx.fillStyle=a;ctx.fill();ctx.shadowBlur=0;ctx.beginPath();ctx.arc(cx,cy,r,0,2*Math.PI);ctx.clip();ctx.fillStyle="#252b3a";ctx.fillRect(cx-r,cy-r,2*r,2*r);if(p.photo)cover(ctx,p.photo,cx-r,cy-r,2*r,2*r);else text(p.name.split(/\s+/).slice(0,2).map(n=>n[0]).join(""),cx,cy,27,light,800,r*1.8,"center");ctx.restore();text(p.name,cx,castY+124,20,light,800,step-12,"center");if(p.character)text(p.character,cx,castY+148,16,soft,500,step-12,"center");});}
 const fy=1135;glass(38,fy,1004,181,26,a+"a0");ctx.fillStyle=a;roundRect(ctx,38,fy+22,5,137,2);ctx.fill();text("DISPONÍVEL NO",64,fy+39,21,soft,700,440);text("SEU APP FAVORITO",64,fy+72,30,light,900,478);
 const phone=formatCinematicWhatsApp(opt.whatsapp);if(phone){ctx.save();ctx.translate(63,fy+97);ctx.scale(.83,.83);drawContactBadge(ctx,0,0,phone,560,true);ctx.restore();}
 ctx.fillStyle="#ffffff24";ctx.fillRect(600,fy+25,1,131);if(opt.logo)contain(ctx,opt.logo,632,fy+18,376,146);else text(opt.brand||"Minha revenda",819,fy+91,33,light,900,358,"center");
 ctx.restore();
}

export function renderCinematic(ctx:CanvasRenderingContext2D,opt:CinematicOptions){
  if(opt.mode==="banner"&&opt.template==="showcase"){renderShowcaseBanner(ctx,opt);return;}
  if(opt.mode==="banner"&&opt.template==="premium"){renderPremiumBanner(ctx,opt);return;}
  const {width:w,height:h}=opt;
  const wide=w>h;
  const accent=/^#[0-9a-f]{6}$/i.test(opt.color)?opt.color:"#60a5fa";
  ctx.clearRect(0,0,w,h);
  ctx.fillStyle="#070c18";ctx.fillRect(0,0,w,h);
  const bg=opt.background??opt.poster;
  if(bg){
    if(opt.backgroundIsPoster)contain(ctx,bg,0,0,w,h);
    else cover(ctx,bg,0,0,w,h);
  }
  // Original TMDB imagery is only cropped, not distorted or synthesized.
  const shade=ctx.createLinearGradient(0,0,0,h);
  shade.addColorStop(0,"rgba(3,9,23,0.52)");
  shade.addColorStop(.22,"rgba(3,9,23,0.32)");
  shade.addColorStop(.5,opt.mode==="video"?"rgba(2,7,19,.74)":"rgba(3,9,23,.22)");
  shade.addColorStop(.78,"rgba(2,6,17,.89)");
  shade.addColorStop(1,"rgba(1,5,14,.98)");
  ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
  const side=ctx.createLinearGradient(0,0,w,0);
  side.addColorStop(0,"rgba(2,7,20,.42)");
  side.addColorStop(.57,"rgba(2,7,20,0)");
  side.addColorStop(1,"rgba(2,7,20,.28)");
  ctx.fillStyle=side;ctx.fillRect(0,0,w,h);
  if(opt.lighting!=="natural"){
    const glow=ctx.createRadialGradient(w*.7,h*.42,0,w*.7,h*.42,w*.74);
    glow.addColorStop(0,opt.lighting==="warm"?"rgba(239,140,55,.18)":"rgba(37,99,235,.19)");
    glow.addColorStop(1,"rgba(0,0,0,0)");
    ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
  }
  // Cinematic border plus safe outer margin
  ctx.strokeStyle="rgba(255,255,255,.14)";ctx.lineWidth=2;
  ctx.strokeRect(20,20,w-40,h-40);
  const margin=wide?100:68;
  ctx.textBaseline="alphabetic";
  // Logo-only branding for both static Banner and Video: no printed
  // "Minha Revenda", no Stream Monitor default watermark or name.
  // Preserve PNG transparency and original proportions in every format.
  const story=h>=1800&&!wide;
  const logoW=opt.mode==="banner"?w*.25:wide?286:story?322:278;
  // Size the complete reseller artwork, not just a short fixed-height slot.
  // Keep its top anchor and contain tall logos without cropping or a matte.
  const logoSize=opt.logo?imageSize(opt.logo):null;
  const logoH=opt.mode==="banner"
    ?logoSize?.width?Math.min(logoW,logoW*logoSize.height/logoSize.width):logoW
    :wide?128:story?190:146;
  const logoY=story?68:49;
  const logoX=opt.logoPosition==="left"?margin:w-margin-logoW;
  if(opt.logo){
    ctx.save();
    ctx.shadowColor="rgba(0,0,0,.45)";
    ctx.shadowBlur=20;
    contain(ctx,opt.logo,logoX,logoY,logoW,logoH);
    ctx.restore();
  }
  const badgeText=opt.label.toUpperCase().slice(0,30);
  ctx.font="900 25px Arial, sans-serif";
  const badgeW=Math.min(w*.44,Math.max(166,ctx.measureText(badgeText).width+52));
  const badgeX=opt.logoPosition==="left"?w-margin-badgeW:margin;
  ctx.save();ctx.shadowColor=accent;ctx.shadowBlur=22;
  ctx.fillStyle=accent;roundRect(ctx,badgeX,72,badgeW,52,17);ctx.fill();ctx.restore();
  ctx.fillStyle="#fff";ctx.textAlign="center";ctx.fillText(badgeText,badgeX+badgeW/2,107);ctx.textAlign="left";
  const titleFont=wide?82:h>=1900?78:opt.mode==="video"?60:64;
  ctx.font="900 "+titleFont+"px Arial, Helvetica, sans-serif";
  ctx.fillStyle="#fff";ctx.shadowColor="rgba(0,0,0,.74)";ctx.shadowBlur=26;
  let titleY:number;
  if(opt.mode==="video")titleY=wide?250:h>=1900?420:275;
  else titleY=wide?h*.53:story?h*.51:h*.53;
  const titleLimit=opt.mode==="video"?2:3;
  const titleWidth=wide?w*.67:opt.mode==="banner"&&opt.posterVisible&&opt.poster?w-margin*2-245:w-margin*2;
  const lastTitle=wrap(ctx,opt.title,margin,titleY,titleWidth,titleFont*1.11,titleLimit);
  ctx.shadowBlur=0;
  const meta=[opt.year,opt.genre,opt.classification].filter(Boolean).join("  •  ");
  ctx.font="700 "+(wide?28:26)+"px Arial, sans-serif";
  ctx.fillStyle="rgba(230,240,255,.9)";
  const metadataY=opt.mode==="video"?lastTitle+16:Math.min(h-265,lastTitle+10);
  wrap(ctx,meta,margin,metadataY,wide?w*.72:w-margin*2,34,2);
  let textY:number;
  if(opt.mode==="video"){
    const {x,y,width:vw,height:vh}=cinematicVideoFrameRect(ctx,opt);
    ctx.save();ctx.shadowColor=accent;ctx.shadowBlur=38;
    ctx.fillStyle="#030713";roundRect(ctx,x-8,y-8,vw+16,vh+16,25);ctx.fill();
    ctx.shadowBlur=0;ctx.strokeStyle=accent;ctx.lineWidth=4;ctx.stroke();ctx.restore();
    ctx.save();roundRect(ctx,x,y,vw,vh,18);ctx.clip();
    ctx.fillStyle="#020611";ctx.fillRect(x,y,vw,vh);
    if(opt.video&&opt.video.readyState>=2&&opt.video.videoWidth>0){
      // Explicit browser-granted tab capture may need to crop the source
      // viewport to its video iframe. Preserve that region's aspect ratio.
      const crop=opt.videoCrop;
      if(crop&&crop.sw>0&&crop.sh>0){
        const scale=Math.min(vw/crop.sw,vh/crop.sh);
        const dw=crop.sw*scale,dh=crop.sh*scale;
        ctx.drawImage(opt.video,crop.sx,crop.sy,crop.sw,crop.sh,
          x+(vw-dw)/2,y+(vh-dh)/2,dw,dh);
      }else{
        contain(ctx,opt.video,x,y,vw,vh);
      }
    }else{
      ctx.textAlign="center";ctx.fillStyle="#e2e8f0";
      ctx.font="700 27px Arial, sans-serif";
      ctx.fillText("PRÉVIA DO VÍDEO",x+vw/2,y+vh/2);
      ctx.font="23px Arial, sans-serif";
      ctx.fillStyle="#94a3b8";
      ctx.fillText("O trailer do YouTube não é exportado",x+vw/2,y+vh/2+43);
      ctx.textAlign="left";
    }
    ctx.restore();
    textY=y+vh+(h>=1800?83:62);
  }else{
    textY=Math.max(opt.deviceBanner?.enabled?(wide?h*.62:story?h*.67:h*.67):(wide?h*.76:story?h*.69:h*.76),metadataY+54);
    if(opt.posterVisible&&opt.poster){
      const pw=wide?235:225,ph=wide?330:322;
      const x=w-margin-pw,y=wide?280:h*.28;
      ctx.save();ctx.shadowColor="rgba(0,0,0,.85)";ctx.shadowBlur=32;
      ctx.fillStyle="rgba(0,0,0,.45)";roundRect(ctx,x-8,y-8,pw+16,ph+16,15);ctx.fill();
      ctx.restore();
      ctx.save();roundRect(ctx,x,y,pw,ph,11);ctx.clip();
      contain(ctx,opt.poster,x,y,pw,ph);ctx.restore();
      ctx.strokeStyle="rgba(255,255,255,.55)";ctx.lineWidth=2;roundRect(ctx,x,y,pw,ph,11);ctx.stroke();
    }
  }
  const storyPost=story;
  const footerTop=storyPost?h-325:h-145;
  const contactTop=storyPost?h-292:h-121;
  const preferredFont=storyPost?38:wide?30:28;
  const minFont=storyPost?26:22;
  const deviceVisible=opt.mode==="banner"&&!!opt.deviceBanner?.enabled;
  const deviceTop=storyPost?h-465:footerTop-135;
  const deviceHeight=storyPost?105:wide?92:105;
  const textRoom=Math.max(0,(deviceVisible?deviceTop-30:footerTop-37)-textY);
  // Adapt the synopsis to actual available space instead of silently
  // chopping words or appending ellipses in any export format.
  if(textRoom>=32){
    ctx.fillStyle=accent;
    ctx.fillRect(margin,textY-34,104,5);
    ctx.fillStyle="rgba(247,250,255,.93)";
    renderAdaptiveSynopsis(ctx,opt.overview||"Sinopse não disponível na TMDB.",
      margin,textY,w-margin*2,textRoom,preferredFont,minFont,
      storyPost?6:wide?3:4);
  }
  if(deviceVisible)drawDeviceStrip(ctx,opt,margin,deviceTop,w-margin*2,deviceHeight);
  // Original reseller-only footer. Story placement respects app UI overlays.
  ctx.fillStyle="rgba(255,255,255,.21)";
  ctx.fillRect(margin,footerTop,w-margin*2,1);
  const formattedPhone=formatCinematicWhatsApp(opt.whatsapp);
  const contact=formattedPhone||"WhatsApp";
  drawContactBadge(ctx,margin,contactTop,contact,w-margin*2,wide);
}
