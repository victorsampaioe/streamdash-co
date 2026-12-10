import type { FootballMatch } from "@/lib/vitrine-football.functions";

/** Same Cloudflare worker that serves the official art backgrounds; it keeps the TheSportsDB key. */
const ENDPOINT = "https://streammonitor-spotlight-backgrounds-lab.victorsampaio133.workers.dev/player";
export type CardsColor = "red" | "blue" | "purple";
export const CARDS_THEMES: Record<CardsColor, { label: string; background: string; accent: string }> = {
  red: { label: "Vermelho", background: "/arts/cards-bg-red.jpg", accent: "#e3141b" },
  blue: { label: "Azul", background: "/arts/cards-bg-blue.jpg", accent: "#1466ee" },
  purple: { label: "Roxo", background: "/arts/cards-bg-purple.jpg", accent: "#8a2be2" },
};
/** WhatsApp theme values "cards-red" | "cards-blue" | "cards-purple" → color, or null for the Arena themes. */
export function cardsColorOf(theme: string): CardsColor | null {
  const m = /^cards-(red|blue|purple)$/.exec(theme || "");
  return m ? (m[1] as CardsColor) : null;
}

/** Main player (PNG without background) of the featured game, or null: the art then goes out without a player. */
export async function fetchCardsPlayer(match: FootballMatch, headers: Record<string, string>): Promise<{ image: string; name: string; team: string } | null> {
  try {
    const q = new URLSearchParams({ home: match.home, away: match.away });
    const res = await fetch(`${ENDPOINT}?${q}`, { headers, cache: "no-store", signal: AbortSignal.timeout(25000) });
    const type = res.headers.get("content-type") || "";
    if (!res.ok || !/^image\//.test(type)) return null;
    const blob = await res.blob();
    const image = await new Promise<string>((ok, fail) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => fail(Error("img")); r.readAsDataURL(blob); });
    return { image, name: decodeURIComponent(res.headers.get("x-player") || ""), team: "" };
  } catch { return null; }
}
