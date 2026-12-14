import {describe,it,expect} from "vitest";
import {weeklyScene,WEEKLY_POSTER,WEEKLY_TRIO,WEEKLY_LOGO,paintWeeklyOverlay} from "./weekly-promo-overlay";
describe("Destaques da Semana",()=>{
 it("separa 3 filmes, montagem e encerramento",()=>expect([0,5,10,15,20,25].map(weeklyScene)).toEqual([-1,0,1,2,3,4]));
 it("não desenha capas nas transições",()=>expect([3.5,8.5,13.5,18.5,23].map(weeklyScene)).toEqual([-1,-1,-1,-1,-1]));
 it("desenha 3 capas na montagem e logo somente no espaço central final",()=>{
  const calls:unknown[][]=[];
  const ctx=new Proxy({drawImage:(...args:unknown[])=>calls.push(args),measureText:(s:string)=>({width:s.length*7})} as Record<string,unknown>,{get(target,key){return key in target?target[String(key)]:()=>{};}}) as unknown as CanvasRenderingContext2D;
  const image={naturalWidth:500,naturalHeight:750} as HTMLImageElement;
  const brand={logo:image,whatsapp:"",movies:Array.from({length:3},()=>({title:"Filme",overview:"Descrição",poster:image}))};
  paintWeeklyOverlay(ctx,540,960,5,brand);expect(calls).toHaveLength(1);
  calls.length=0;paintWeeklyOverlay(ctx,540,960,20,brand);expect(calls).toHaveLength(3);
  calls.length=0;paintWeeklyOverlay(ctx,540,960,25,brand);expect(calls).toHaveLength(1);
  const [,x,y,w,h]=calls[0] as [unknown,number,number,number,number];
  expect(x+w/2).toBeCloseTo(270);expect(y).toBeGreaterThanOrEqual(WEEKLY_LOGO.y);expect(y+h).toBeLessThanOrEqual(WEEKLY_LOGO.y+WEEKLY_LOGO.h);
  expect(WEEKLY_POSTER.w).toBeGreaterThan(200);expect(WEEKLY_TRIO).toHaveLength(3);
 });
});
