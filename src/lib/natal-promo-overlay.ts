export type NatalMovie={title:string;overview:string;poster:HTMLImageElement};
export type NatalBrand={logo:HTMLImageElement|null;price:string;whatsapp:string;movies:[NatalMovie|null,NatalMovie|null]};
export function natalScene(t:number){
 if(t>=4&&t<8.8)return "price";
 if(t>=9&&t<12.9)return "movie1";
 if(t>=13&&t<16.8)return "movie2";
 if(t>=24&&t<=28.5)return "contact";
 return "other";
}
// Brazilian phone numbers are displayed without the optional country code.
export function formatNatalWhatsApp(raw:string):string{
 if(!/^[\d\s()+-]+$/.test(raw.trim()))return "";
 let d=raw.replace(/\D/g,"");
 if((d.length===12||d.length===13)&&d.startsWith("55"))d=d.slice(2);
 if(d.length!==10&&d.length!==11)return "";
 return "("+d.slice(0,2)+") "+d.slice(2,-4)+"-"+d.slice(-4);
}
export const NATAL_POSTER={x:52,y:332,w:180,h:285} as const;
// White snow footer: its highest central ridge is near y=808.
// Keep the complete logo above the bottom safe margin (24px).
export const NATAL_FINAL_LOGO={x:106,y:810,w:300,h:76} as const;
export function natalCoverGeometry(iw:number,ih:number){
 if(!Number.isFinite(iw)||!Number.isFinite(ih)||iw<=0||ih<=0)return null;
 const {x,y,w,h}=NATAL_POSTER;
 const scale=Math.max(w/iw,h/ih);
 return {x:x+(w-iw*scale)/2,y:y+(h-ih*scale)/2,w:iw*scale,h:ih*scale};
}
function contain(ctx:CanvasRenderingContext2D,img:HTMLImageElement,x:number,y:number,w:number,h:number){
 const s=Math.min(w/img.naturalWidth,h/img.naturalHeight);
 ctx.drawImage(img,x+(w-img.naturalWidth*s)/2,y+(h-img.naturalHeight*s)/2,img.naturalWidth*s,img.naturalHeight*s);
}
function fitted(ctx:CanvasRenderingContext2D,text:string,x:number,y:number,width:number,size:number,color:string){
 ctx.fillStyle=color;ctx.textAlign="center";ctx.textBaseline="middle";
 while(size>12){ctx.font="800 "+size+"px Arial,sans-serif";if(ctx.measureText(text).width<=width)break;size--;}
 ctx.fillText(text,x,y,width);
}
function wrap(ctx:CanvasRenderingContext2D,text:string,maxWidth:number,maxLines:number){
 const words=text.trim().split(/\s+/);const lines:string[]=[];let line="";
 for(const word of words){const candidate=line?line+" "+word:word;
  if(ctx.measureText(candidate).width<=maxWidth){line=candidate;continue;}
  if(line)lines.push(line);line=word;
 }
 if(line)lines.push(line);
 if(lines.length>maxLines){lines.length=maxLines;let last=lines[maxLines-1];while(last&&ctx.measureText(last+"…").width>maxWidth)last=last.slice(0,-1);lines[maxLines-1]=last.trimEnd()+"…";}
 return lines;
}
export function paintNatalOverlay(ctx:CanvasRenderingContext2D,width:number,height:number,t:number,brand:NatalBrand){
 ctx.save();ctx.scale(width/512,height/910);
 const scene=natalScene(t);
 // Only the ending has the reseller logo, centered in the white snow strip.
 if(scene==="contact"&&brand.logo?.naturalWidth&&brand.logo.naturalHeight){
  const {x,y,w,h}=NATAL_FINAL_LOGO;
  ctx.save();
  // Subtle contrasting halo for white lettering on the white snow; no box
  // or opaque background. The original registered image is unchanged.
  ctx.shadowColor="rgba(18,39,65,.72)";
  ctx.shadowBlur=Math.max(1.5,2.4*width/512);
  ctx.shadowOffsetX=0;ctx.shadowOffsetY=0;
  contain(ctx,brand.logo,x,y,w,h);
  ctx.restore();
 }
 const phone=formatNatalWhatsApp(brand.whatsapp);
 if(scene==="price"&&brand.price)fitted(ctx,brand.price,256,465,378,72,"#a91f18");
 // Keep the original green capsule and icon; center the formatted number
 // in the usable text area, not across the icon.
 if(t>=4&&t<21&&phone)fitted(ctx,phone,270,739,194,20,"#fff");
 if(scene==="contact"&&phone)fitted(ctx,phone,270,602,280,27,"#fff");
 if(scene==="movie1"||scene==="movie2"){
  const movie=brand.movies[scene==="movie1"?0:1];
  if(movie){
   // Fill the complete fixed golden frame without stretching posters.
   // The second clipping path preserves the original bow and tails.
   ctx.save();ctx.beginPath();ctx.roundRect(NATAL_POSTER.x,NATAL_POSTER.y,NATAL_POSTER.w,NATAL_POSTER.h,7);ctx.clip();
   ctx.beginPath();ctx.moveTo(52,332);ctx.lineTo(89,332);
   ctx.lineTo(94,342);ctx.lineTo(105,350);ctx.lineTo(126,351);
   ctx.lineTo(118,365);ctx.lineTo(132,366);ctx.lineTo(142,346);
   ctx.lineTo(152,366);ctx.lineTo(167,365);ctx.lineTo(160,351);
   ctx.lineTo(179,350);ctx.lineTo(190,342);ctx.lineTo(196,332);
   ctx.lineTo(232,332);ctx.lineTo(232,617);ctx.lineTo(52,617);ctx.closePath();ctx.clip();
   const img=movie.poster;const fit=natalCoverGeometry(img.naturalWidth,img.naturalHeight);
   if(fit)ctx.drawImage(img,fit.x,fit.y,fit.w,fit.h);
   ctx.restore();
   // Keep title and synopsis beside the poster, above the original CTA.
   ctx.fillStyle="rgba(91,20,13,.87)";ctx.beginPath();ctx.roundRect(258,324,218,185,12);ctx.fill();
   ctx.textAlign="left";ctx.textBaseline="top";ctx.fillStyle="#fff5d7";ctx.font="800 21px Arial,sans-serif";
   const title=wrap(ctx,movie.title,198,3);title.forEach((line,i)=>ctx.fillText(line,269,335+i*23,198));
   const top=341+title.length*23;
   ctx.font="15px Arial,sans-serif";ctx.fillStyle="#fff";
   wrap(ctx,movie.overview,198,Math.max(2,Math.floor((499-top)/18))).forEach((line,i)=>ctx.fillText(line,269,top+i*18,198));
  }
 }
 ctx.restore();
}
