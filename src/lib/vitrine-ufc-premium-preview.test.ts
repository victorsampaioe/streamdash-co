import {describe,it,expect} from "vitest";
import type {FootballMatch} from "./vitrine-football.functions";
import {groupUfcPreview,isUfcMainEvent} from "./vitrine-ufc-premium-preview";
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
