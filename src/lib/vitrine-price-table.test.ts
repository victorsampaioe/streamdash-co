import {describe,it,expect} from "vitest";
import {parsePriceCents,validPricePlans,screenLabel} from "./vitrine-price-table";
describe("price table",()=>{
 it("accepts Brazilian decimal price inputs",()=>{expect(parsePriceCents("80,50")).toBe(8050);expect(parsePriceCents("R$ 150,00")).toBe(15000);expect(parsePriceCents("270")).toBe(27000);});
 it("rejects missing or invalid prices and invalid screens",()=>{for(const p of ["","0","-1","NaN","1e3","10,123"])expect(parsePriceCents(p)).toBeNull();expect(validPricePlans([{price:"80",screens:1},{price:"150",screens:2},{price:"270",screens:3}])).toBe(true);expect(validPricePlans([{price:"80",screens:0}])).toBe(false);});
 it("formats singular and plural screens",()=>{expect(screenLabel(1)).toBe("1 Tela");expect(screenLabel(2)).toBe("2 Telas");});
});