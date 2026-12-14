export type NatalMode="original"|"personalizado";
export type NatalMovie={title:string;overview:string;poster:HTMLImageElement};
export type NatalBrand={logo:HTMLImageElement|null;price:string;whatsapp:string;mode:NatalMode;movies:[NatalMovie|null,NatalMovie|null]};
export function natalScene(t:number){
 if(t>=4&&t<8.8)return "price";
 if(t>=9&&t<12.9)return "movie1";
 if(t>=13&&t<16.8)return "movie2";
 if(t>=24&&t<=28.5)return "contact";
 return "other";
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
 // Logo fits the original snow footer, clear of animated ornaments and CTA.
 if(brand.logo?.naturalWidth)contain(ctx,brand.logo,158,815,196,76);
 const scene=natalScene(t);
 if(scene==="price"&&brand.price)fitted(ctx,brand.price,256,465,378,72,"#a91f18");
 if(t>=4&&t<21&&brand.whatsapp)fitted(ctx,brand.whatsapp,267,739,188,21,"#fff");
 if(scene==="contact"&&brand.whatsapp)fitted(ctx,brand.whatsapp,268,602,286,28,"#fff");
 if(brand.mode==="personalizado"&&(scene==="movie1"||scene==="movie2")){
  const movie=brand.movies[scene==="movie1"?0:1];
  if(movie){
   // Inside the existing golden poster frame, leaving the ribbon visible.
   ctx.save();ctx.beginPath();ctx.roundRect(53,333,178,284,7);ctx.clip();
   const img=movie.poster;if(img.naturalWidth){const s=Math.max(178/img.naturalWidth,284/img.naturalHeight);ctx.drawImage(img,53+(178-img.naturalWidth*s)/2,333+(284-img.naturalHeight*s)/2,img.naturalWidth*s,img.naturalHeight*s);}
   ctx.restore();
   // Preserve the source's red ribbon by starting the poster below its bow.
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
