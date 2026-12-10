import type { FootballMatch } from "@/lib/vitrine-football.functions";

/** Same Cloudflare worker that serves the official art backgrounds; it keeps the TheSportsDB key. */
const ENDPOINT = "https://streammonitor-spotlight-backgrounds-lab.victorsampaio133.workers.dev/player";
export type CardsColor = "red" | "blue" | "purple";
export const CARDS_THEMES: Record<CardsColor, { label: string; background: string; basketBackground: string; accent: string }> = {
  red: { label: "Vermelho", background: "/arts/cards-bg-red.jpg", basketBackground: "/arts/basket-bg-red-v2.webp", accent: "#e3141b" },
  blue: { label: "Azul", background: "/arts/cards-bg-blue.jpg", basketBackground: "/arts/basket-bg-blue-v2.webp", accent: "#1466ee" },
  purple: { label: "Roxo", background: "/arts/cards-bg-purple.jpg", basketBackground: "/arts/basket-bg-purple-v2.webp", accent: "#8a2be2" },
};
/** WhatsApp theme values "cards-red" | "cards-blue" | "cards-purple" → color, or null for the Arena themes. */
/** Color of any WhatsApp theme ("purple", "cards-red", "dia-blue"…), used by the basketball Agenda. */
export function themeColorOf(theme: string): CardsColor {
  const m = /(red|blue|purple)$/.exec(theme || "");
  return m ? (m[1] as CardsColor) : "purple";
}
export function diaColorOf(theme: string): CardsColor | null {
  const m = /^dia-(red|blue|purple)$/.exec(theme || "");
  return m ? (m[1] as CardsColor) : null;
}
export function cardsColorOf(theme: string): CardsColor | null {
  const m = /^cards-(red|blue|purple)$/.exec(theme || "");
  return m ? (m[1] as CardsColor) : null;
}

function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((ok, fail) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => fail(Error("img")); r.readAsDataURL(blob); });
}
/** True when the cutout is only a head (narrow neck at the bottom) instead of head and torso. */
export async function looksHeadOnly(src: string): Promise<boolean> {
  try {
    const img = new Image(); img.src = src; await img.decode();
    const k = Math.min(1, 200 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const x = c.getContext("2d", { willReadFrequently: true })!; x.drawImage(img, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height).data, rows: number[] = [];
    for (let y = 0; y < c.height; y++) { let n = 0; for (let i = 0; i < c.width; i++) if (d[(y * c.width + i) * 4 + 3] > 40) n++; if (n) rows.push(n); }
    if (rows.length < 10) return true;
    const max = Math.max(...rows), tail = rows.slice(-Math.max(2, Math.round(rows.length * 0.05)));
    if (tail.reduce((a, b) => a + b, 0) / tail.length < max * 0.6) return true; // head with a thin neck
    // Head-and-shoulders portrait: the shoulders only start near the bottom. A bust/torso cutout widens early.
    const sorted = rows.slice(Math.round(rows.length * 0.1), Math.max(Math.round(rows.length * 0.25), Math.round(rows.length * 0.1) + 1)).sort((a, b) => a - b);
    const head = sorted[Math.floor(sorted.length / 2)] || 1;
    const shoulder = rows.findIndex((n, i) => i > rows.length * 0.2 && n > head * 1.6);
    return shoulder < 0 || shoulder / rows.length > 0.55;
  } catch { return false; }
}

/** Main player (PNG without background) of the featured game, or null: the art then goes out without a player.
 * The worker keeps the choice fixed per game; a head-only cutout is reported once and replaced for everybody. */
/** Featured game = the most important game of the art that has a good player photo (up to 3 tried). */
export type PlayerOpts = { sport?: "soccer" | "basketball"; kind?: "cutout" | "render" };
export async function pickCardsFeatured(ordered: FootballMatch[], headers: Record<string, string>, opts: PlayerOpts = {}) {
  for (const m of ordered.slice(0, 3)) {
    const player = await fetchCardsPlayer(m, headers, opts);
    if (player) return { featured: m, player };
  }
  return { featured: ordered[0], player: null };
}
export async function fetchCardsPlayer(match: FootballMatch, headers: Record<string, string>, opts: PlayerOpts = {}): Promise<{ image: string; name: string; team: string } | null> {
  const sport = opts.sport || "soccer", kind = opts.kind || "cutout";
  let reject = "";
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const q = new URLSearchParams({ home: match.home, away: match.away });
      if (reject) q.set("reject", reject);
      if (sport !== "soccer") q.set("sport", sport);
      if (kind !== "cutout") q.set("kind", kind);
      const res = await fetch(`${ENDPOINT}?${q}`, { headers, cache: "no-store", signal: AbortSignal.timeout(25000) });
      const type = res.headers.get("content-type") || "";
      if (!res.ok || !/^image\//.test(type)) return kind === "render" ? fetchCardsPlayer(match, headers, { sport, kind: "cutout" }) : null;
      const image = await toDataUrl(await res.blob());
      const id = res.headers.get("x-player-id") || "";
      if (id && kind === "cutout" && await looksHeadOnly(image)) { reject = id; continue; }
      return { image, name: decodeURIComponent(res.headers.get("x-player") || ""), team: "" };
    } catch { return null; }
  }
  return null;
}
