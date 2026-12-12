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
/** Fit the entire original synopsis in the available area, without shortening it. */
function fullSynopsisLayout(ctx:CanvasRenderingContext2D,source:string,width:number,height:number,preferred:number){
  const value=source.trim()||"Sinopse não disponível.";
  const measure=(size:number)=>{
    ctx.font="500 "+size+"px Arial, Helvetica, sans-serif";
    const lines=measureSynopsisLines(ctx,value,width);
    // Split unusually long unbroken words only where necessary to preserve every character.
    const fitted:string[]=[];
    for(const line of lines){
      if(ctx.measureText(line).width<=width){fitted.push(line);continue;}
      let part="";for(const ch of Array.from(line)){if(part&&ctx.measureText(part+ch).width>width){fitted.push(part);part=ch;}else part+=ch;}if(part)fitted.push(part);
    }
    const lineHeight=size*1.34;return {lines:fitted,size,lineHeight,height:fitted.length*lineHeight};
  };
  let lo=1,hi=preferred,chosen=measure(1);
  for(let i=0;i<16;i++){const size=(lo+hi)/2,layout=measure(size);if(layout.height<=height){lo=size;chosen=layout;}else hi=size;}
  const ideal=measure(preferred);return ideal.height<=height?ideal:chosen;
}
function drawFullSynopsis(ctx:CanvasRenderingContext2D,source:string,x:number,y:number,width:number,height:number,preferred:number,ink:string){
  const layout=fullSynopsisLayout(ctx,source,width,height,preferred);
  ctx.font="500 "+layout.size+"px Arial, Helvetica, sans-serif";ctx.textAlign="left";ctx.textBaseline="top";ctx.fillStyle=ink;
  layout.lines.forEach((line,i)=>ctx.fillText(line,x,y+i*layout.lineHeight,width));
  return layout.height;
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
  const longSynopsis=fullSynopsisLayout(ctx,opt.overview,max,320,25).size<24.5;
  const lift=longSynopsis?92:0;
  pill(x,314-lift,174,46,gold,gold);text(opt.mediaType==="tv"?"SÉRIE":"FILME",x+30,337-lift,24,"#121624",900,112);
  let titleSize=55;let titleLines=lines(opt.title.toUpperCase(),max,titleSize,900,3);
  if(titleLines.length>=3){titleSize=46;titleLines=lines(opt.title.toUpperCase(),max,titleSize,900,3);}
  titleLines.forEach((l,i)=>text(l,x,420-lift+i*(titleSize+8),titleSize,"#fff",900,max));
  const metaY=Math.max(610,440+titleLines.length*(titleSize+8))-lift;
  if(opt.year){pill(x,metaY,122,48,"#0c1626",gold);text(opt.year,x+20,metaY+24,29,"#fff",900,84);}
  text(opt.genre.toUpperCase(),opt.year?x+142:x,metaY+24,20,gold,800,opt.year?max-142:max);
  ctx.strokeStyle=gold+"88";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,metaY+80);ctx.lineTo(1040,metaY+80);ctx.stroke();
  text("SINOPSE",x,metaY+119,29,gold,900,max);
  const sy=metaY+153;
  drawFullSynopsis(ctx,opt.overview,x,sy,max,1093-sy,25,"#f1f4ff");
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


/** Admin Showcase: same official title, distinct scene + cover, 1080x1920. */

function renderShowcaseBanner(ctx:CanvasRenderingContext2D,opt:CinematicOptions){
 const W=1080,H=1920,a=/^#[0-9a-f]{6}$/i.test(opt.color)?opt.color:"#ef4444",gold="#f7d48c",data=opt.showcase;
 ctx.save();ctx.scale(opt.width/W,opt.height/H);ctx.clearRect(0,0,W,H);
 // Measure the whole composition before painting: the synopsis is the final section.
 const ideal=fullSynopsisLayout(ctx,opt.overview,965,5000,29);
 const tx=opt.poster?340:42,cast=(data?.cast??[]).filter(person=>person.name.trim()).slice(0,5);
 ctx.font="700 22px Arial";
 const genres:{name:string;x:number;y:number;w:number}[]=[];
 let gx=tx,gy=976;
 for(const name of data?.genres??[]){const w=Math.min(1038-tx,ctx.measureText(name.toUpperCase()).width+38);if(gx+w>1038){gx=tx;gy+=49;}if(gy>1030)break;genres.push({name,x:gx,y:gy,w});gx+=w+10;}
 const genreEnd=genres.length?genres[genres.length-1].y+41:976;
 const actorY=genreEnd+22,actorEnd=cast.length?actorY+112:genreEnd;
 const baseSynopsisY=Math.max(1125,actorEnd+25);
 const shift=Math.max(0,Math.min(680,Math.floor(H-48-baseSynopsisY-45-ideal.height)));
 ctx.fillStyle="#08070d";ctx.fillRect(0,0,W,H);
 if(opt.background){ctx.save();ctx.beginPath();ctx.rect(0,0,W,1120+shift);ctx.clip();ctx.filter=opt.backgroundIsPoster?"blur(14px) brightness(1.08)":"brightness(1.08) contrast(1.04) saturate(1.10)";cover(ctx,opt.background,0,0,W,1110+shift);ctx.restore();}
 const veil=ctx.createLinearGradient(0,0,0,1110+shift);veil.addColorStop(0,"#08070d88");veil.addColorStop(.16,"#08070d08");veil.addColorStop(.49,"#08070d00");veil.addColorStop(.78,"#08070dbb");veil.addColorStop(1,"#08070d");ctx.fillStyle=veil;ctx.fillRect(0,0,W,1110+shift);
 const tint=ctx.createLinearGradient(0,650,0,H);tint.addColorStop(0,a+"00");tint.addColorStop(.55,a+"24");tint.addColorStop(1,a+"75");ctx.fillStyle=tint;ctx.fillRect(0,650,W,H-650);
 const glow=ctx.createRadialGradient(970,1620,0,970,1620,900);glow.addColorStop(0,a+"42");glow.addColorStop(1,a+"00");ctx.fillStyle=glow;ctx.fillRect(0,800,W,1120);
 // Subtle optical flares and warm rim light leave the original scene recognizable.
 ctx.save();ctx.globalCompositeOperation="screen";
 for(const [x,y,r,color] of [[1010,360,470,a],[55,645,245,"#ffcf86"],[1080,1735,550,a]] as const){const flare=ctx.createRadialGradient(x,y,0,x,y,r);flare.addColorStop(0,color+"30");flare.addColorStop(.3,color+"13");flare.addColorStop(1,color+"00");ctx.fillStyle=flare;ctx.fillRect(0,0,W,H);}
 ctx.restore();
 // Film-like colored ribbons and small deterministic highlights around the edges.
 ctx.save();for(let i=0;i<4;i++){const beam=ctx.createLinearGradient(0,1600,W,1890);beam.addColorStop(0,a+"00");beam.addColorStop(.42,a+"65");beam.addColorStop(.73,"#ffdc9a55");beam.addColorStop(1,a+"00");ctx.strokeStyle=beam;ctx.lineWidth=i===0?3:1.4;ctx.shadowColor=a;ctx.shadowBlur=i===0?18:7;ctx.beginPath();ctx.moveTo(-45,1810+i*24);ctx.bezierCurveTo(300,1590+i*24,780,2000+i*20,1120,1510+i*28);ctx.stroke();}
 ctx.shadowBlur=0;for(let i=0;i<28;i++){const x=(i*137+41)%W,y=1120+(i*83)%770;if(x>190&&x<900)continue;ctx.globalAlpha=.12+(i%4)*.045;ctx.fillStyle=i%3===0?"#ffe3b5":a;ctx.beginPath();ctx.arc(x,y,1+(i%4)*.6,0,2*Math.PI);ctx.fill();}ctx.restore();
 const text=(v:string,x:number,y:number,size:number,ink="#fff",weight=600,max=1000,align:CanvasTextAlign="left",family="Arial, sans-serif")=>{ctx.textAlign=align;ctx.textBaseline="middle";ctx.font=weight+" "+size+"px "+family;ctx.fillStyle=ink;ctx.fillText(v,x,y,max);};
 const pill=(x:number,y:number,w:number,h:number,fill:string,stroke:string)=>{roundRect(ctx,x,y,w,h,h/2);ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=stroke;ctx.lineWidth=2;ctx.stroke();};
 if(opt.logo)contain(ctx,opt.logo,42,36,224,100);
 else text(opt.brand||"STREAM MONITOR",42,86,34,"#fff",900,245);
 ctx.fillStyle=gold+"88";ctx.fillRect(294,51,2,72);
 text("FILMES E SÉRIES",317,72,25,"#fff",800,665);text("QUE CONECTAM EMOÇÕES",317,106,23,"#f8e7cf",500,665);
 ctx.save();ctx.shadowColor=a;ctx.shadowBlur=26;const chip=ctx.createLinearGradient(42,168,366,229);chip.addColorStop(0,a);chip.addColorStop(1,"#12111d");roundRect(ctx,42,168,324,61,31);ctx.fillStyle=chip;ctx.fill();ctx.restore();roundRect(ctx,42,168,324,61,31);ctx.strokeStyle="#ffe8bbaa";ctx.lineWidth=2;ctx.stroke();text("★  SUPER DESTAQUE",204,198,25,"#fff",900,290,"center");
 pill(383,168,155,61,"#08070d99",gold);text(opt.mediaType==="tv"?"SÉRIE":"FILME",460,198,26,"#fff",800,135,"center");
 const px=42,py=690+shift,pw=268,ph=402;
 if(opt.poster){ctx.save();ctx.shadowColor=a;ctx.shadowBlur=24;roundRect(ctx,px,py,pw,ph,20);ctx.fillStyle="#101018";ctx.fill();ctx.shadowBlur=0;ctx.clip();cover(ctx,opt.poster,px,py,pw,ph);ctx.restore();roundRect(ctx,px,py,pw,ph,20);const frame=ctx.createLinearGradient(px,py,px+pw,py+ph);frame.addColorStop(0,"#fff3cf");frame.addColorStop(.45,a);frame.addColorStop(1,gold);ctx.strokeStyle=frame;ctx.lineWidth=3;ctx.stroke();}
 const score=typeof data?.rating==="number"&&data.rating>0&&data.rating<=10;
 const titleW=(score?825:1038)-tx-12;
 ctx.textBaseline="middle";ctx.textAlign="left";ctx.fillStyle="#fff3d3";
 const title=(opt.title||"Selecione um título").trim();
 let titleSize=59,lines:string[]=[];
 for(;titleSize>=34;titleSize-=3){ctx.font="700 "+titleSize+"px Georgia, serif";lines=measureSynopsisLines(ctx,title,titleW);if(lines.length<=3&&lines.every(l=>ctx.measureText(l).width<=titleW))break;}
 ctx.font="700 "+Math.max(34,titleSize)+"px Georgia, serif";const titleInk=ctx.createLinearGradient(0,700+shift,0,905+shift);titleInk.addColorStop(0,"#fffef5");titleInk.addColorStop(.44,"#ffe6ae");titleInk.addColorStop(.78,"#e4b76c");titleInk.addColorStop(1,"#fff4d8");ctx.fillStyle=titleInk;ctx.shadowColor="#000";ctx.shadowBlur=15;ctx.shadowOffsetY=4;const shown=lines.slice(0,3);if(lines.length>3)shown[2]+="…";shown.forEach((v,i)=>ctx.fillText(v,tx,733+shift+i*66,titleW));ctx.shadowBlur=0;ctx.shadowOffsetY=0;const underline=ctx.createLinearGradient(tx,0,1038,0);underline.addColorStop(0,gold+"00");underline.addColorStop(.45,gold);underline.addColorStop(1,a+"00");ctx.fillStyle=underline;ctx.fillRect(tx,916+shift,1038-tx,2);
 if(score){const cx=932,cy=797+shift,r=77;ctx.lineWidth=12;ctx.strokeStyle="#ffffff26";ctx.beginPath();ctx.arc(cx,cy,r,0,2*Math.PI);ctx.stroke();ctx.strokeStyle="#34e58b";ctx.lineCap="round";ctx.shadowColor="#34e58b";ctx.shadowBlur=18;ctx.beginPath();ctx.arc(cx,cy,r,-Math.PI/2,-Math.PI/2+2*Math.PI*data!.rating!/10);ctx.stroke();ctx.shadowBlur=0;ctx.lineCap="butt";text(Math.round(data!.rating!*10)+"%",cx,786+shift,45,"#42ef9a",900,135,"center");text("AVALIAÇÃO",cx,829+shift,17,"#fff",700,140,"center");}
 const metadata=[opt.year,data?.seasons!=null?data.seasons+" temp.":"",data?.episodes!=null?data.episodes+" episódios":"",data?.runtime?data.runtime+" min":"",score?data!.rating!.toFixed(1)+" ★":""].filter(Boolean).join("  ·  ");
 text(metadata,tx,944+shift,25,"#f8ebd5",700,1038-tx);
 // Small real cast portraits immediately below genre labels; no separate cast section.
 for(const g of genres){pill(g.x,g.y+shift,g.w,41,"#08070daa",gold+"99");text(g.name.toUpperCase(),g.x+g.w/2,g.y+shift+20,22,"#fff",700,g.w-16,"center");}
 if(cast.length){
   const step=Math.min(142,(1038-tx)/cast.length),r=Math.min(37,step*.32),cy=actorY+shift+r;
   cast.forEach((person,i)=>{
     const cx=tx+step*(i+.5);
     ctx.save();ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.clip();ctx.fillStyle="#181421";ctx.fillRect(cx-r,cy-r,r*2,r*2);
     if(person.photo)cover(ctx,person.photo,cx-r,cy-r,r*2,r*2);
     else text(person.name.split(/\s+/).slice(0,2).map(n=>n[0]).join(""),cx,cy,23,gold,800,r*1.7,"center");
     ctx.restore();ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.strokeStyle=gold;ctx.lineWidth=1.6;ctx.shadowColor=a;ctx.shadowBlur=7;ctx.stroke();ctx.shadowBlur=0;
     const name=person.name.trim();ctx.font="600 17px Arial";const nameLines=measureSynopsisLines(ctx,name,step-8);const shown=nameLines.slice(0,2);if(nameLines.length>2)shown[1]+="…";shown.forEach((line,j)=>text(line,cx,cy+r+14+j*19,17,"#f7e9e9",600,step-8,"center"));
   });
 }
 const synopsisY=baseSynopsisY+shift,synopsisHeight=H-48-(synopsisY+45);
 ctx.fillStyle=a;ctx.fillRect(42,synopsisY,4,Math.max(60,Math.min(synopsisHeight+38,ideal.height+45)));
 text("SINOPSE",62,synopsisY+18,26,gold,900,960);
 drawFullSynopsis(ctx,opt.overview,62,synopsisY+45,965,synopsisHeight,29,"#f4f0ef");
 // No bottom promotional footer: keep the original top brand only.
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
