import {describe,it,expect} from "vitest";
import {natalScene} from "./natal-promo-overlay";
describe("Gerador de Natal",()=>{it("separa as cenas de preço, dois filmes e contato",()=>{expect([0,5,10,14,19,25,28].map(natalScene)).toEqual(["other","price","movie1","movie2","other","contact","contact"]);});it("não sobrepõe os filmes durante o encerramento",()=>{expect(natalScene(21)).toBe("other");expect(natalScene(24)).toBe("contact");});});
