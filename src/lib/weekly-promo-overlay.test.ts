import {describe,it,expect} from "vitest";
import {weeklyScene,WEEKLY_POSTER,WEEKLY_TRIO,WEEKLY_LOGO,WEEKLY_SYNOPSIS,weeklyLines,paintWeeklyOverlay} from "./weekly-promo-overlay";
describe("Destaques da Semana",()=>{
 it("separa 3 filmes, montagem e encerramento",()=>expect([0,6,12,19,25,29].map(weeklyScene)).toEqual([-1,0,1,2,3,4]));
 it("não desenha capas nas transições",()=>expect([3.5,10.2,16.6,23.2,27.2].map(weeklyScene)).toEqual([-1,-1,-1,-1,-1]));
 it("desenha 3 capas na montagem e logo somente no espaço central final",()=>{
  const calls:unknown[][]=[];
  const ctx=new Proxy({drawImage:(...args:unknown[])=>calls.push(args),measureText:(s:string)=>({width:s.length*7})} as Record<string,unknown>,{get(target,key){return key in target?target[String(key)]:()=>{};}}) as unknown as CanvasRenderingContext2D;
  const image={naturalWidth:500,naturalHeight:750} as HTMLImageElement;
  const brand={logo:image,whatsapp:"",movies:Array.from({length:3},()=>({title:"Filme",overview:"Descrição",poster:image}))};
  paintWeeklyOverlay(ctx,540,960,6,brand);expect(calls).toHaveLength(1);
  calls.length=0;paintWeeklyOverlay(ctx,540,960,25,brand);expect(calls).toHaveLength(3);
  calls.length=0;paintWeeklyOverlay(ctx,540,960,29,brand);expect(calls).toHaveLength(1);
  const [,x,y,w,h]=calls[0] as [unknown,number,number,number,number];
  expect(x+w/2).toBeCloseTo(270);expect(y).toBeGreaterThanOrEqual(WEEKLY_LOGO.y);expect(y+h).toBeLessThanOrEqual(WEEKLY_LOGO.y+WEEKLY_LOGO.h);
  expect(WEEKLY_POSTER.w).toBe(194);expect(WEEKLY_TRIO).toHaveLength(3);
 });
});

it("limita a sinopse a quatro linhas dentro da caixa",()=>{const ctx={measureText:(s:string)=>({width:s.length*10})} as unknown as CanvasRenderingContext2D;const lines=weeklyLines(ctx,"Uma história emocionante de aventura e amizade. ".repeat(12),WEEKLY_SYNOPSIS.w,4);expect(lines).toHaveLength(4);expect(lines[3].endsWith("…")).toBe(true);expect(lines.every(l=>l.length*10<=WEEKLY_SYNOPSIS.w)).toBe(true);});
