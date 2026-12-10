import {describe,it,expect} from "vitest";
import type {FootballMatch} from "./vitrine-football.functions";
import {groupUfcPreview,isUfcMainEvent,fitUfcPortrait} from "./vitrine-ufc-premium-preview";
const fight=(i:number,league="UFC · Card principal")=>({id:String(i),home:"A "+i,away:"B "+i,league,day:"2026-12-12",eventTitle:"UFC 335",eventVenue:"Arena"} as FootballMatch);
describe("UFC Premium card hierarchy",()=>{
 it("keeps the real main fight first and balances continuation pages",()=>{
 const items=Array.from({length:13},(_,i)=>fight(i,i===4?"UFC · Luta principal":"UFC · Preliminares"));
 const groups=groupUfcPreview(items);
 expect(groups.map(g=>g.length)).toEqual([4,3,3,3]);
 expect(groups[0][0].id).toBe("4");
 expect(groups.flat().filter(isUfcMainEvent)).toHaveLength(1);
 expect(new Set(groups.flat().map(m=>m.id)).size).toBe(13);
 });
 it("does not label a continuation bout as main and keeps separate events separate",()=>{
 const a=fight(1),b={...fight(2),eventTitle:"UFC Fight Night"};
 expect(groupUfcPreview([a,b])).toHaveLength(2);
 expect(isUfcMainEvent(a)).toBe(false);
 });
});

describe("UFC portrait slots",()=>{
 it("preserves aspect ratio and keeps wide, tall and square photos within the card",()=>{
  const slot={x:60,y:130,w:398,h:244};
  for(const b of [{w:150,h:500},{w:500,h:160},{w:300,h:300}]){
   const d=fitUfcPortrait(b,slot);
   expect(d.x).toBeGreaterThanOrEqual(slot.x+7-.001);
   expect(d.y).toBeGreaterThanOrEqual(slot.y+7-.001);
   expect(d.x+d.w).toBeLessThanOrEqual(slot.x+slot.w-7+.001);
   expect(d.y+d.h).toBeCloseTo(slot.y+slot.h-7);
   expect(d.w/d.h).toBeCloseTo(b.w/b.h);
  }
 });
});

it("seats the entire original cutout on the card base without a visible bottom gap",()=>{
 const slot={x:100,y:80,w:352,h:220};
 for(const b of [{w:140,h:500},{w:500,h:150},{w:240,h:240}]){
  const d=fitUfcPortrait(b,slot,3,0);
  expect(d.y+d.h).toBeCloseTo(slot.y+slot.h);
  expect(d.y).toBeGreaterThanOrEqual(slot.y+3-.001);
  expect(d.x).toBeGreaterThanOrEqual(slot.x+3-.001);
  expect(d.x+d.w).toBeLessThanOrEqual(slot.x+slot.w-3+.001);
  expect(d.w/d.h).toBeCloseTo(b.w/b.h);
 }
});

it("keeps broad shoulders inside both main-event and continuation slots",()=>{
 for(const slot of [{x:58,y:476,w:430,h:290},{x:66,y:820,w:382,h:108},{x:58,y:410,w:398,h:224}]){
  for(const b of [{w:640,h:320},{w:300,h:600},{w:500,h:490}]){
   const d=fitUfcPortrait(b,slot,4,0);
   expect(d.x).toBeGreaterThanOrEqual(slot.x+4-.001);
   expect(d.x+d.w).toBeLessThanOrEqual(slot.x+slot.w-4+.001);
   expect(d.y).toBeGreaterThanOrEqual(slot.y+4-.001);
   expect(d.y+d.h).toBeCloseTo(slot.y+slot.h);
   expect(d.w/d.h).toBeCloseTo(b.w/b.h);
  }
 }
});
