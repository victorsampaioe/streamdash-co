import {describe,it,expect} from "vitest";
import {natalScene,formatNatalWhatsApp,natalCoverGeometry,NATAL_POSTER,NATAL_FINAL_LOGO,paintNatalOverlay} from "./natal-promo-overlay";
describe("Gerador de Natal",()=>{it("separa as cenas de preço, dois filmes e contato",()=>{expect([0,5,10,14,19,25,28].map(natalScene)).toEqual(["other","price","movie1","movie2","other","contact","contact"]);});it("não sobrepõe os filmes durante o encerramento",()=>{expect(natalScene(21)).toBe("other");expect(natalScene(24)).toBe("contact");});});

describe("Enquadramento de Natal",()=>{
 it("formata celulares e fixos com DDD e DDI opcional",()=>{
  expect(formatNatalWhatsApp("85998545009")).toBe("(85) 99854-5009");
  expect(formatNatalWhatsApp("+55 (85) 99854-5009")).toBe("(85) 99854-5009");
  expect(formatNatalWhatsApp("8532345678")).toBe("(85) 3234-5678");
  expect(formatNatalWhatsApp("859985450009")).toBe("");
  expect(formatNatalWhatsApp("abc")).toBe("");
 });
 it("preenche a mesma moldura para capas quadradas, verticais e horizontais",()=>{
  for(const [w,h] of [[500,750],[600,600],[1000,500],[200,1000]]){
   const f=natalCoverGeometry(w,h)!;
   expect(f.w/f.h).toBeCloseTo(w/h);
   expect(f.w+1e-8).toBeGreaterThanOrEqual(NATAL_POSTER.w);
   expect(f.h+1e-8).toBeGreaterThanOrEqual(NATAL_POSTER.h);
   expect(f.x+f.w/2).toBeCloseTo(NATAL_POSTER.x+NATAL_POSTER.w/2);
   expect(f.y+f.h/2).toBeCloseTo(NATAL_POSTER.y+NATAL_POSTER.h/2);
  }
  expect(natalCoverGeometry(0,100)).toBeNull();
 });
 it("desenha a logo apenas no final e entre o título e o WhatsApp",()=>{
  const calls:unknown[][]=[];
  const ctx=new Proxy({measureText:(s:string)=>({width:s.length*10}),drawImage:(...args:unknown[])=>calls.push(args)} as Record<string,unknown>,{
   get(target,key){return key in target?target[String(key)]:()=>{};}
  }) as unknown as CanvasRenderingContext2D;
  const logo={naturalWidth:1000,naturalHeight:250} as HTMLImageElement;
  const brand={logo,price:"",whatsapp:"",movies:[null,null] as [null,null]};
  for(const time of [0,5,10,14,19,22,23])paintNatalOverlay(ctx,512,910,time,brand);
  expect(calls).toHaveLength(0);
  paintNatalOverlay(ctx,512,910,25,brand);
  expect(calls).toHaveLength(1);
  const [,x,y,w,h]=calls[0] as [unknown,number,number,number,number];
  expect(x+w/2).toBeCloseTo(256);expect(y).toBeGreaterThanOrEqual(NATAL_FINAL_LOGO.y);
  expect(y+h).toBeLessThanOrEqual(494);
  expect(y+h/2).toBeCloseTo(391);
  expect(NATAL_FINAL_LOGO.y).toBeGreaterThanOrEqual(288);
 });
});

it("mantém qualquer proporção de logo na área central sem encostar no título ou no WhatsApp",()=>{
 for(const [iw,ih] of [[1000,250],[500,500],[250,1000],[3000,300]]){
  const draws:number[][]=[];
  const ctx=new Proxy({drawImage:(_img:unknown,...coords:number[])=>draws.push(coords)} as Record<string,unknown>,{get(target,key){return key in target?target[String(key)]:()=>{};}}) as unknown as CanvasRenderingContext2D;
  paintNatalOverlay(ctx,512,910,27,{logo:{naturalWidth:iw,naturalHeight:ih} as HTMLImageElement,price:"",whatsapp:"",movies:[null,null]});
  expect(draws).toHaveLength(1);
  const [x,y,w,h]=draws[0];
  expect(x+w/2).toBeCloseTo(256);expect(y+h/2).toBeCloseTo(391);
  expect(y).toBeGreaterThanOrEqual(288);expect(y+h).toBeLessThanOrEqual(494);
  expect(x).toBeGreaterThanOrEqual(76);expect(x+w).toBeLessThanOrEqual(436);
  expect(w/h).toBeCloseTo(iw/ih);
 }
});
