import { describe, expect, it } from "vitest";
import { pickFixturesForArt } from "./whatsapp-art-rank";

const m = (home: string, away: string, league: string, time: string) => ({ home, away, league, time });

describe("pickFixturesForArt", () => {
  it("keeps a late headline Brasileirão game over early minor games", () => {
    const early = Array.from({ length: 16 }, (_, i) => m("Time " + i, "Rival " + i, "Liga da Indonésia", `1${String(i % 10)}:00`));
    const palmeiras = m("Palmeiras", "Botafogo", "Brasileirão Série A", "21:30");
    const out = pickFixturesForArt([...early, palmeiras], 16);
    expect(out).toContain(palmeiras);
    expect(out).toHaveLength(16);
    expect(out[out.length - 1]).toBe(palmeiras); // still shown in kick-off order
  });

  it("returns everything when there is room", () => {
    const list = [m("A", "B", "Premier League", "12:00"), m("C", "D", "Copa do Brasil", "20:00")];
    expect(pickFixturesForArt(list, 16)).toEqual(list);
  });
});
