import {describe,it,expect} from "vitest";
import {STEPS,conversionDecision,conversionMessage} from "./conversion.mjs";
describe("conversion",()=>{
 it("uses welcome, 30m, 3h, 24h and daily through day seven",()=>expect(STEPS).toEqual([0,.5,3,24,48,72,96,120,144,168]));
 it("fails closed and cancels after payment",()=>{expect(conversionDecision(null)).toBe("retry");expect(conversionDecision({found:true})).toBe("retry");expect(conversionDecision({found:true,conversionPaid:true,firstMonthEligible:true})).toBe("paid");expect(conversionDecision({found:true,conversionPaid:false,firstMonthEligible:false})).toBe("ineligible");expect(conversionDecision({found:true,conversionPaid:false,firstMonthEligible:true})).toBe("eligible");});
 it("offers opt-out in every message",()=>{for(const i of STEPS.keys()){expect(conversionMessage(i)).toContain("PARAR");expect(conversionMessage(i)).toContain("ASSINAR");}});
});