import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { useServerFn } from "@tanstack/react-start";
import { getWhatsappArtBundle } from "@/lib/vitrine-football.functions";
import { prepareTransparentLogo } from "@/lib/vitrine-image";
import { resolveMatchesWithAvailableBadges, selectCompleteBasketballAgenda } from "@/lib/vitrine-football-verified-badges";
import { drawBasketballPng, drawFootballArenaPng } from "@/lib/vitrine-football-canvas-fallback";
import type { FootballMatch } from "@/lib/vitrine-football.functions";
import { pickSpotlightMatches, renderFootballSpotlightPoster, SPOTLIGHT_BACKGROUND_ENDPOINT } from "@/components/vitrine/football-player-spotlight-lab";
import { footballTeamNamePtBR } from "@/lib/vitrine-football-ptbr";
import { renderCardsPlayerPoster, splitCardsGames } from "@/lib/vitrine-football-cards-poster";
import { pickGoldPlayer, pickCardsFeatured, CARDS_THEMES, cardsColorOf, diaColorOf, themeColorOf } from "@/lib/vitrine-football-cards-player";
import {groupUfcPreview,renderUfcPremiumPreview} from "@/lib/vitrine-ufc-premium-preview";
import { renderFootballDiaPoster, renderBasketballSidePoster, renderFootballGoldPoster, splitGoldGames } from "@/lib/vitrine-sports-feature-posters";

/**
 * Headless renderer for the daily WhatsApp arts. Opened only by the
 * WhatsApp worker's browser with a short-lived signed token. Produces the
 * same canvas artwork as the Vitrine studio and exposes it as JPEG data
 * URLs on window.__WA_ART. Not linked anywhere and not indexed.
 */
export const Route = createFileRoute("/render/whatsapp-art")({
  validateSearch: (s: Record<string, unknown>) => z.object({ t: z.string().max(1200).optional() }).parse(s),
  head: () => ({ meta: [{ title: "Arte" }, { name: "robots", content: "noindex,nofollow" }] }),
  component: WhatsappArtRender,
});

type Spotlight = { title: string; league: string; time: string; image: string };
type ArtResult = { status: "ok"; images: string[]; games: number; spotlights?: Spotlight[] } | { status: "empty" } | { status: "error"; message: string };
declare global { interface Window { __WA_ART?: ArtResult } }

const BG = "https://streammonitor-football-broadcast.victorsampaio133.workers.dev/";

function loadImg(src: string, cors: boolean): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (cors) img.crossOrigin = "anonymous";
    const t = setTimeout(() => reject(Error("timeout")), 15000);
    img.onload = () => { clearTimeout(t); resolve(img); };
    img.onerror = () => { clearTimeout(t); reject(Error("image")); };
    img.src = src;
  });
}
async function toPngDataUrl(src: string, max = 1200): Promise<string> {
  const img = await loadImg(src, /^https?:/i.test(src));
  const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.naturalWidth * scale)); c.height = Math.max(1, Math.round(img.naturalHeight * scale));
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
}
async function compactCrest(src: string) { try { return await toPngDataUrl(src, 192); } catch { return ""; } }
const SPOTLIGHT_MAX = 3;
/** Provider sometimes sends club names in lowercase ("como"): capitalise for the caption. */
const niceName = (v: string) => (v && v === v.toLowerCase() ? v.replace(/(^|[\s-])(\p{L})/gu, (_m, a: string, c: string) => a + c.toUpperCase()) : v);
async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(Error("blob")); r.readAsDataURL(blob); });
}
async function toJpeg(file: Blob, size = 1440): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImg(url, false);
    const scale = Math.min(1, size / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * scale); c.height = Math.round(img.naturalHeight * scale);
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.86);
  } finally { URL.revokeObjectURL(url); }
}

function WhatsappArtRender() {
  const { t } = Route.useSearch();
  const load = useServerFn(getWhatsappArtBundle);
  const [state, setState] = useState("Preparando arte…");
  const [fixtures, setFixtures] = useState("");
  useEffect(() => {
    let cancelled = false;
    const done = (r: ArtResult) => { if (!cancelled) { window.__WA_ART = r; setState(r.status); } };
    (async () => {
      if (!t) return done({ status: "error", message: "missing_token" });
      const b = await load({ data: { token: t } });
      if (!cancelled) setFixtures(JSON.stringify({ provider: b.providerRecords, fixtures: b.allFixtures }));
      const ufc = b.sport === "ufc";
      if(ufc&&!b.matches.length)return done({status:"empty"});
      const arenaSport = b.sport === "football" ? "football-arena" : b.sport;
      const basketball = b.sport === "basketball";
      const cardsColor = b.sport === "football" ? cardsColorOf(b.theme) : null;
      const featureColor = basketball ? themeColorOf(b.theme) : b.sport === "football" ? diaColorOf(b.theme) : null;
      const gold = b.sport === "football" && /^gold-(red|blue|purple)$/.test(b.theme);
      const cards = !!cardsColor;
      const feature = !!featureColor;
      const [logo, background] = await Promise.all([
        (async () => {
          for (const src of [b.brand.logo, b.brand.logoUrl]) {
            if (!src) continue;
            try { return await prepareTransparentLogo(await toPngDataUrl(src), true, ufc); } catch { /* try next */ }
          }
          return "";
        })(),
        (async () => {
          if(ufc || cards || feature || gold)return "";
          const res = await fetch(BG + arenaSport + "-background-v2?image=1", { cache: "no-store", headers: { authorization: "WA " + t } });
          if (!res.ok) throw Error("background");
          return URL.createObjectURL(await res.blob());
        })(),
      ]);
      const crest: Record<string, string> = {};
      await Promise.all(Object.entries(b.images).map(async ([url, data]) => { crest[url] = ufc ? await toPngDataUrl(data,720).catch(()=>"") : await compactCrest(data); }));
      const matches = ufc ? (b.matches as FootballMatch[]) : basketball ? selectCompleteBasketballAgenda(b.matches as FootballMatch[], crest).visible : resolveMatchesWithAvailableBadges(b.matches as FootballMatch[], crest).visible;
      if (!matches.length) return done({ status: "empty" });
      // Use the same player-based Agenda as the studio for every basketball theme.
      const size = cards ? 5 : b.sport === "football" ? 8 : 3;
      const groups: FootballMatch[][] = [];
      if (ufc) groups.push(...groupUfcPreview(matches).slice(0,2));
      else if (gold) groups.push(...splitGoldGames(matches, 2));
      else if (cards || feature) groups.push(...splitCardsGames(matches, 2));
      else for (let i = 0; i < matches.length && groups.length < 2; i += size) groups.push(matches.slice(i, i + size));
      const accent = b.sport !== "football" ? "#ff8500" : b.theme === "purple" ? "#d65bff" : b.theme === "red" ? "#ff404c"
        : /^#[0-9a-f]{6}$/i.test(b.brand.color || "") ? b.brand.color : "#146df2";
      const draw = b.sport === "basketball" ? drawBasketballPng : drawFootballArenaPng;
      const images: string[] = [];
      const playerFor = async (group: FootballMatch[], sport: "soccer" | "basketball") => {
        const ordered = pickSpotlightMatches(group);
        const candidates = ordered.length ? ordered : group;
        const headers = { authorization: "WA " + t };
        if (sport === "basketball") return pickCardsFeatured(candidates, headers, { sport, kind: "render", fullBody: true });
        const cutout = await pickCardsFeatured(candidates, headers, { sport });
        if (cutout.player) return cutout;
        // Some teams only have a full-body render; never substitute an unrelated player.
        return pickCardsFeatured(candidates.slice(0, 1), headers, { sport, kind: "render" });
      };
      for (const [i, group] of groups.entries()) {
        if(ufc){images.push(await toJpeg(await renderUfcPremiumPreview({games:group,day:b.day,logo,contact:b.brand.whatsapp||"",images:crest,page:i+1,pages:groups.length})));continue;}
        if (gold) {
          const player = await pickGoldPlayer(group,matches,{authorization:"WA "+t});
          const look = CARDS_THEMES[themeColorOf(b.theme)];
          images.push(await renderFootballGoldPoster({games:group,day:b.day,accent:"#f5bc38",logo,contact:b.brand.whatsapp||"",crestImages:crest,player,background:look.background,scale:1,format:"image/jpeg"}));
          continue;
        }
        if (cards) {
          // "Cards com Jogador": main game of the art + its main player, chosen automatically.
          const { featured: top, player } = await playerFor(group, "soccer");
          const look = CARDS_THEMES[cardsColor];
          images.push(await renderCardsPlayerPoster({ games: group, day: b.day, accent: look.accent, logo, contact: b.brand.whatsapp || "",
            crestImages: crest, featured: top, player, background: look.background, scale: 1, format: "image/jpeg" }));
          continue;
        }
        if (feature) {
          const basket = basketball;
          const { player } = await playerFor(group, basket ? "basketball" : "soccer");
          const look = CARDS_THEMES[featureColor];
          images.push(await (basket ? renderBasketballSidePoster : renderFootballDiaPoster)({ games: group, day: b.day, accent: look.accent, logo,
            contact: b.brand.whatsapp || "", crestImages: crest, player, background: basket ? look.basketBackground : look.background, scale: 1, format: "image/jpeg" }));
          continue;
        }
        const file = await draw({
          matches: group, day: b.day, accent, logo, contact: b.brand.whatsapp || "", name: b.brand.name || "",
          filename: `whatsapp-${b.sport}-${b.day}-${i + 1}.png`, playerPhoto: "", basketballBackground: background,
          kind: "today", arenaTheme: (cardsColorOf(b.theme) ?? diaColorOf(b.theme) ?? b.theme) as "blue" | "purple" | "red",
        });
        images.push(await toJpeg(file));
      }
      // "Destaque da Rodada": one art per main game (same model as the studio), football only.
      const spotlights: Spotlight[] = [];
      if (b.sport === "football") {
        try {
          const spotTheme = gold ? themeColorOf(b.theme) : cardsColorOf(b.theme) ?? diaColorOf(b.theme) ?? b.theme;
          const res = await fetch(SPOTLIGHT_BACKGROUND_ENDPOINT + spotTheme, { cache: "no-store", headers: { authorization: "WA " + t } });
          if (res.ok) {
            const spotBg = await blobToDataUrl(await res.blob());
            let rawLogo = "";
            for (const src of [b.brand.logo, b.brand.logoUrl]) {
              if (!src) continue;
              try { rawLogo = await toPngDataUrl(src); break; } catch { /* try next */ }
            }
            // Crests in good resolution, keyed by the badge value the poster looks up.
            // (The resolved matches carry the compact data URL itself, not the source URL.)
            const crests: Record<string, string> = {};
            const big = async (src: string) => { try { return await toPngDataUrl(src, 600); } catch { return ""; } };
            const original = new Map((b.matches as FootballMatch[]).map((x) => [x.id, x]));
            const crestFor = async (sources: (string | undefined)[], resolved: string) => {
              for (const src of sources) {
                if (!src) continue;
                const data = /^data:image\//i.test(src) ? src : b.images[src];
                if (!data) continue;
                const png = await big(data);
                if (png) { crests[src] = png; return src; }
              }
              if (/^data:image\//i.test(resolved || "")) { crests[resolved] = resolved; return resolved; }
              return "";
            };
            for (const m0 of pickSpotlightMatches(matches).slice(0, SPOTLIGHT_MAX)) {
              try {
                const o = original.get(m0.id) ?? m0;
                const m = { ...m0,
                  homeBadge: await crestFor([o.homeBadge, o.homeBadgeFallback], m0.homeBadge),
                  awayBadge: await crestFor([o.awayBadge, o.awayBadgeFallback], m0.awayBadge) };
                const blob = await renderFootballSpotlightPoster(m, { background: spotBg, theme: spotTheme as "blue" | "purple" | "red", day: b.day, logo: rawLogo, contact: b.brand.whatsapp || "", crestImages: crests }, 1);
                spotlights.push({ title: niceName(footballTeamNamePtBR(m.home)) + " × " + niceName(footballTeamNamePtBR(m.away)), league: m.league, time: m.time || "", image: await toJpeg(blob) });
              } catch { /* one failed game must not stop the others */ }
            }
          }
        } catch { /* the daily arts still go out without the highlights */ }
      }
      done({ status: "ok", images, games: matches.length, spotlights });
    })().catch((e) => done({ status: "error", message: e instanceof Error ? e.message.slice(0, 160) : "error" }));
    return () => { cancelled = true; };
  }, [t]);
  return <div style={{ padding: 24, fontFamily: "sans-serif" }}>{state}<pre id="wa-fixtures" style={{ display: "none" }}>{fixtures}</pre></div>;
}
