import {formatNatalWhatsApp,type NatalMovie} from "./natal-promo-overlay";
export type WeeklyBrand={logo:HTMLImageElement|null;whatsapp:string;movies:readonly (NatalMovie|null)[]};
export function weeklyScene(t:number){
 if(t>=4.25&&t<8.3)return 0;
 if(t>=9.25&&t<13.3)return 1;
 if(t>=14.25&&t<18.3)return 2;
 if(t>=19.75&&t<22.45)return 3;
 if(t>=24&&t<=27.1)return 4;
 return -1;
}
type Rect={x:number;y:number;w:number;h:number};
export const WEEKLY_POSTER={x:156,y:271,w:228,h:362};
export const WEEKLY_TRIO=[{x:33,y:341,w:139,h:220},{x:201,y:361,w:138,h:219},{x:369,y:341,w:138,h:220}];
export const WEEKLY_LOGO={x:85,y:372,w:370,h:165};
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
export function paintWeeklyOverlay(ctx:CanvasRenderingContext2D,width:number,height:number,t:number,brand:WeeklyBrand){
 ctx.save();ctx.scale(width/540,height/960);
 const scene=weeklyScene(t),phone=formatNatalWhatsApp(brand.whatsapp);
 if(scene>=0&&scene<=2){
  const movie=brand.movies[scene];
  if(movie){poster(ctx,movie.poster,WEEKLY_POSTER);
   text(ctx,movie.title,270,661,450,24,"#fff3d5");
   if(movie.overview)text(ctx,movie.overview,270,688,450,15,"#fff");
  }
 }
 if(scene===3)WEEKLY_TRIO.forEach((r,i)=>{const m=brand.movies[i];if(m)poster(ctx,m.poster,r);});
 if(scene>=0&&scene<=3&&phone)text(ctx,phone,281,861,208,21,"#fff");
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
