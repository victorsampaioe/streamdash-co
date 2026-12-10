import {describe,it,expect} from "vitest";
import {currentUfcSaturday,availableUfcBouts} from "./vitrine-ufc-weekly";
describe("UFC weekly availability in Fortaleza",()=>{
 it("uses the same Saturday from Monday through Saturday and closes on Sunday",()=>{
 for(const day of ["07","08","09","10","11","12"])expect(currentUfcSaturday(new Date("2026-12-"+day+"T15:00:00Z"))).toBe("2026-12-12");
 expect(currentUfcSaturday(new Date("2026-12-13T02:59:59Z"))).toBe("2026-12-12");
 expect(currentUfcSaturday(new Date("2026-12-13T03:00:00Z"))).toBeNull();
 expect(currentUfcSaturday(new Date("2026-12-14T03:00:00Z"))).toBe("2026-12-19");
 expect(currentUfcSaturday(new Date("2026-12-28T12:00:00Z"))).toBe("2027-01-02");
 });
 it("never exposes a past, future, canceled or incomplete fight",()=>{
 const base={day:"2026-12-12",home:"A",away:"B"};
 const candidates=[base,{...base,day:"2026-12-19"},{...base,day:"2026-12-05"},{...base,status:"cancelado"},{...base,status:"postponed"},{...base,away:""},{...base,status:"finished"}];
 expect(availableUfcBouts(candidates,"2026-12-12")).toEqual([base]);
 expect(availableUfcBouts(candidates,null)).toEqual([]);
 expect(availableUfcBouts([],"2026-12-12")).toEqual([]);
 });
});
