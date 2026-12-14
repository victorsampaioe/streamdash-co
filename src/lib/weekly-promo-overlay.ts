import {formatNatalWhatsApp,type NatalMovie} from "./natal-promo-overlay";
export type WeeklyBrand={logo:HTMLImageElement|null;whatsapp:string;movies:readonly (NatalMovie|null)[]};
export function weeklyScene(t:number){
 // Measured on the 31.6s "Destaques com Sinopse" master, 1080x1920.
 if(t>=4.7&&t<9.9)return 0;
 if(t>=11.2&&t<16.2)return 1;
 if(t>=17.8&&t<22.9)return 2;
 if(t>=24.4&&t<26.9)return 3;
 if(t>=28.7&&t<=31.7)return 4;
 return -1;
}
type Rect={x:number;y:number;w:number;h:number};
export const WEEKLY_POSTER={x:173,y:246,w:194,h:308};
export const WEEKLY_SYNOPSIS={x:61,y:704,w:418,h:74};
export const WEEKLY_TRIO=[{x:33,y:340,w:139,h:221},{x:201,y:360,w:138,h:220},{x:368,y:340,w:139,h:221}];
export const WEEKLY_LOGO={x:85,y:365,w:370,h:176};
function poster(ctx:CanvasRenderingContext2D,img:HTMLImageElement,r:Rect){
 if(!img.naturalWidth||!img.naturalHeight)return;
 const scale=Math.max(r.w/img.naturalWidth,r.h/img.naturalHeight);
 ctx.save();ctx.beginPath();ctx.roundRect(r.x,r.y,r.w,r.h,8);ctx.clip();
 ctx.drawImage(img,r.x+(r.w-img.naturalWidth*scale)/2,r.y+(r.h-img.naturalHeight*scale)/2,img.naturalWidth*scale,img.naturalHeight*scale);ctx.restore();
}
function text(ctx:CanvasRenderingContext2D,value:string,x:number,y:number,width:number,size:number,color:string){
 ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle=color;
 while(size>13){ctx.font="700 "+size+"px Arial,sans-serif";if(ctx.measureText(value).width<=width)break;size--;}
 while(value.length>1&&ctx.measureText(value).width>width)value=value.slice(0,-2)+"…";
 ctx.fillText(value,x,y,width);
}
// Word-wrap within the baked-in synopsis box, preserving its heading and border.
export function weeklyLines(ctx:CanvasRenderingContext2D,value:string,width:number,maxLines:number){
 const lines:string[]=[];let line="";
 for(let word of value.trim().split(/\s+/).filter(Boolean)){
  if(ctx.measureText(word).width>width){while(word.length>1&&ctx.measureText(word+"…").width>width)word=word.slice(0,-1);word+="…";}
  const candidate=line?line+" "+word:word;
  if(ctx.measureText(candidate).width<=width)line=candidate;
  else{if(line)lines.push(line);line=word;}
 }
 if(line)lines.push(line);
 if(lines.length>maxLines){lines.length=maxLines;let last=lines[maxLines-1];while(last&&ctx.measureText(last+"…").width>width)last=last.slice(0,-1);lines[maxLines-1]=last.trimEnd()+"…";}
 return lines;
}
function drawLines(ctx:CanvasRenderingContext2D,value:string,x:number,y:number,w:number,size:number,maxLines:number,lineHeight:number,color:string,bold=false){
 ctx.font=(bold?"700 ":"400 ")+size+"px Arial,sans-serif";
 ctx.fillStyle=color;ctx.textAlign="center";ctx.textBaseline="middle";
 const lines=weeklyLines(ctx,value,w,maxLines);
 lines.forEach((line,i)=>ctx.fillText(line,x,y+(i-(lines.length-1)/2)*lineHeight,w));
}
export function paintWeeklyOverlay(ctx:CanvasRenderingContext2D,width:number,height:number,t:number,brand:WeeklyBrand){
 ctx.save();ctx.scale(width/540,height/960);
 const scene=weeklyScene(t),phone=formatNatalWhatsApp(brand.whatsapp);
 if(scene>=0&&scene<=2){
  const movie=brand.movies[scene];
  if(movie){poster(ctx,movie.poster,WEEKLY_POSTER);
   drawLines(ctx,movie.title,270,611,450,26,2,30,"#fff3d5",true);
   if(movie.overview)drawLines(ctx,movie.overview,270,741,WEEKLY_SYNOPSIS.w,18,4,19,"#fff");
  }
 }
 if(scene===3)WEEKLY_TRIO.forEach((r,i)=>{const m=brand.movies[i];if(m)poster(ctx,m.poster,r);});
 if(scene>=0&&scene<=3&&phone)text(ctx,phone,282,893,209,22,"#fff");
 if(scene===4){
  if(phone)text(ctx,phone,289,635,302,29,"#fff");
  const img=brand.logo;
  if(img?.naturalWidth&&img.naturalHeight){
   const r=WEEKLY_LOGO,k=Math.min(r.w/img.naturalWidth,r.h/img.naturalHeight);
   ctx.drawImage(img,r.x+(r.w-img.naturalWidth*k)/2,r.y+(r.h-img.naturalHeight*k)/2,img.naturalWidth*k,img.naturalHeight*k);
  }
 }
 ctx.restore();
}
