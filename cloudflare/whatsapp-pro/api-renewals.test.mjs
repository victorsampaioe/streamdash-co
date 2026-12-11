import {describe,it,expect} from "vitest";
import {remaining,noticeBucket,validDate,whapiDate} from "./api-renewals.mjs";
describe("Central de APIs",()=>{
 it("does not invent expiration or misinterpret account balance",()=>{expect(whapiDate(5)).toBeNull();expect(remaining(null)).toBeNull();expect(noticeBucket(null)).toBeNull();expect(validDate("2026-02-30")).toBe(false);});
 it("uses Fortaleza days and catches missed warning thresholds",()=>{const now=Date.parse("2026-12-11T00:30:00Z");expect(remaining("2026-12-10",now)).toBe(0);expect(remaining("2026-12-17",now)).toBe(7);expect(noticeBucket(6)).toBe("7");expect(noticeBucket(-1)).toBe("overdue");expect(noticeBucket(16)).toBeNull();expect(whapiDate(Date.parse("2027-01-10T12:00:00Z"))).toBe("2027-01-10");});
});
