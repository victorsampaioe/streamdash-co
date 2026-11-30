import {describe,it,expect} from "vitest";
import {nbaTeamBadge} from "./vitrine-basketball-team-badges";
describe("NBA badge fallback",()=>{
 it("resolves exact official identities, aliases and abbreviations",()=>{
  expect(nbaTeamBadge("Los Angeles Lakers","NBA")).toBe("https://a.espncdn.com/i/teamlogos/nba/500/lal.png");
  expect(nbaTeamBadge("GSW","Basquete - NBA")).toContain("/gs.png");
  expect(nbaTeamBadge("Celtics","NBA")).toContain("/bos.png");
  expect(nbaTeamBadge("LA Clippers","NBA")).toContain("/lac.png");
 });
 it("never substitutes a crest for a different competition or unknown identity",()=>{
  for(const league of ["NBB","WNBA","NBA G League","NBA 2K","NBA Summer League","NBA Simulado","Futebol"])expect(nbaTeamBadge("Lakers",league)).toBe("");
  expect(nbaTeamBadge("Los Angeles","NBA")).toBe("");
  expect(nbaTeamBadge("Real Madrid","NBA")).toBe("");
 });
});
