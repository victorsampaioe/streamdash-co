import type { FootballMatch } from "@/lib/vitrine-football.functions";
import { footballTeamNamePtBR } from "@/lib/vitrine-football-ptbr";
import { formatBrazilianWhatsApp } from "@/lib/vitrine-football-phone";

/** Card-list football poster (league/time tab, red card with crests, dark channel block) with an optional player cutout. */
export const W = 1080, H = 1600;
export const CARDS_MAX_GAMES = 5;
const LEAGUE_PT: [RegExp, string][] = [
  [/premier league|english/i, "Campeonato Inglês"], [/la ?liga|laliga|spanish/i, "Campeonato Espanhol"],
  [/bundesliga/i, "Campeonato Alemão"], [/serie a.*ital|italian|^serie a$/i, "Campeonato Italiano"],
  [/ligue 1|french/i, "Campeonato Francês"], [/saudi|roshn/i, "Campeonato Saudita"],
  [/primeira liga|liga portugal/i, "Campeonato Português"], [/champions league/i, "Champions League"],
  [/europa league/i, "Europa League"], [/conference league/i, "Conference League"],
  [/libertadores/i, "Libertadores"], [/sul-?americana|sudamericana/i, "Sul-Americana"],
  [/brasileir.*s[eé]rie a|serie a.*brasil/i, "Brasileirão Série A"], [/copa do brasil/i, "Copa do Brasil"],
];
export function leaguePt(raw: string) {
  const base = String(raw || "Futebol").split("·")[0].trim();
  return LEAGUE_PT.find(([re]) => re.test(base))?.[1] || base;
}
export function decode(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(Error("img")); i.src = src; });
}
export function shade(hex: string, f: number) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  return "#" + [1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * f))).toString(16).padStart(2, "0")).join("");
}
export function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number | number[]) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r as number);
}
export function fitText(ctx: CanvasRenderingContext2D, text: string, max: number, size: number, weight = "900", style = "") {
  do { ctx.font = `${style} ${weight} ${size}px Arial, sans-serif`.trim(); if (ctx.measureText(text).width <= max) break; size -= 1; } while (size > 14);
  return size;
}
export function drawContain(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number, alignBottom = false) {
  const s = Math.min(w / img.naturalWidth, h / img.naturalHeight), iw = img.naturalWidth * s, ih = img.naturalHeight * s;
  ctx.drawImage(img, x + (w - iw) / 2, alignBottom ? y + h - ih : y + (h - ih) / 2, iw, ih);
}

/** Visible (non-transparent) area of a cutout, so the player is sized by the body and not by empty margins. */
export function opaqueBox(img: HTMLImageElement) {
  const full = { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
  try {
    const k = Math.min(1, 240 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const x = c.getContext("2d", { willReadFrequently: true })!; x.drawImage(img, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (let y = 0; y < c.height; y++) for (let i = 0; i < c.width; i++) if (d[(y * c.width + i) * 4 + 3] > 24) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return full;
    return { x: x0 / k, y: y0 / k, w: (x1 - x0 + 1) / k, h: (y1 - y0 + 1) / k };
  } catch { return full; } // cross-origin image: keep the whole picture
}
/** Simple WhatsApp-style contact badge (green disc, white bubble and handset). */
export function whatsappBadge(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.save();
  ctx.fillStyle = "#25D366"; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  const b = r * 0.62;
  ctx.strokeStyle = "#fff"; ctx.lineWidth = r * 0.13; ctx.lineJoin = "round";
  ctx.beginPath(); ctx.arc(cx, cy - r * 0.02, b, Math.PI * 0.78, Math.PI * 0.62 + Math.PI * 2, false);
  ctx.lineTo(cx - b * 0.95, cy + b * 1.02); ctx.closePath(); ctx.stroke();
  ctx.fillStyle = "#fff"; ctx.translate(cx, cy - r * 0.02); ctx.rotate(-Math.PI / 4);
  const hw = b * 0.34, hh = b * 1.05;
  ctx.beginPath(); ctx.roundRect(-hw / 2, -hh / 2, hw, hh * 0.32, hw * 0.4); ctx.fill();
  ctx.beginPath(); ctx.roundRect(-hw / 2, hh / 2 - hh * 0.32, hw, hh * 0.32, hw * 0.4); ctx.fill();
  ctx.fillRect(-hw * 0.18, -hh / 2 + hh * 0.2, hw * 0.36, hh * 0.6);
  ctx.restore();
}

export async function renderCardsPlayerPoster(opts: {
  games: FootballMatch[]; day: string; accent: string; logo: string; contact: string;
  crestImages: Record<string, string>; player?: { image: string; name: string; team: string } | null; featured?: FootballMatch;
  background?: string; scale?: number; format?: "image/png" | "image/jpeg";
}): Promise<string> {
  const { games, day, logo, contact, crestImages, player, featured } = opts;
  const accent = /^#[0-9a-f]{6}$/i.test(opts.accent) ? opts.accent : "#e3141b";
  if (document.fonts?.ready) await document.fonts.ready;
  const k = Math.max(1, Math.min(3, opts.scale || 1));
  const c = document.createElement("canvas"); c.width = W * k; c.height = H * k;
  const ctx = c.getContext("2d")!; ctx.scale(k, k);
  const bgImg = opts.background ? await decode(opts.background).catch(() => null) : null;
  if (bgImg) {
    // Cover, anchored at the bottom so the crowd and pitch stay in frame.
    const s = Math.max(W / bgImg.naturalWidth, H / bgImg.naturalHeight), iw = bgImg.naturalWidth * s, ih = bgImg.naturalHeight * s;
    ctx.drawImage(bgImg, (W - iw) / 2, H - ih, iw, ih);
    const shade0 = ctx.createLinearGradient(0, 0, 0, H);
    shade0.addColorStop(0, "rgba(0,0,0,.35)"); shade0.addColorStop(0.35, "rgba(0,0,0,.1)"); shade0.addColorStop(0.75, "rgba(0,0,0,.2)"); shade0.addColorStop(1, "rgba(0,0,0,.45)");
    ctx.fillStyle = shade0; ctx.fillRect(0, 0, W, H);
  } else {
  // Background: deep accent with stadium-light glows.
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, shade(accent, 0.22)); bg.addColorStop(0.45, shade(accent, 0.5)); bg.addColorStop(1, shade(accent, 0.12));
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  for (const [x, y, r, a] of [[180, -40, 520, 0.35], [900, 120, 620, 0.3], [540, 1650, 700, 0.25]] as const) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  ctx.save(); ctx.globalAlpha = 0.06; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
  for (let i = -H; i < W; i += 46) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + H, H); ctx.stroke(); }
  ctx.restore();
  }

  // Fewer games: the card block is centred in its area and the player grows down to it.
  const shown = Math.min(games.length, CARDS_MAX_GAMES), block = 172;
  const cardsTop = 640 + Math.round((CARDS_MAX_GAMES - shown) * block / 2);
  const brandLogo = logo ? await decode(logo).catch(() => null) : null;
  // Player (behind the cards so they cover the legs), large on the right.
  if (player?.image) {
    const img = await decode(player.image).catch(() => null);
    if (img) {
      const glow = ctx.createRadialGradient(800, 360, 60, 800, 360, 470);
      glow.addColorStop(0, "rgba(255,255,255,.32)"); glow.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = glow; ctx.fillRect(330, 0, 750, 820);
      // Kept in the right half (x >= 515) so it never covers the title or the featured game.
      // Whole body inside the right column (515–1070): never cut by the art's edge.
      const colL = 515, colR = 1070, box = opaqueBox(img), top = brandLogo ? 120 : 28, bottom = cardsTop + 90;
      const sc = Math.min((bottom - top) / box.h, (colR - colL) / box.w), dw = box.w * sc, dh = box.h * sc;
      const x = colL + (colR - colL - dw) / 2;
      // Fade the bottom of the cutout so it melts into the background instead of ending in a hard line.
      const off = document.createElement("canvas"); off.width = Math.max(1, Math.round(dw * k)); off.height = Math.max(1, Math.round(dh * k));
      const o = off.getContext("2d")!; o.scale(k, k);
      o.drawImage(img, box.x, box.y, box.w, box.h, 0, 0, dw, dh);
      const fade = o.createLinearGradient(0, dh - 190, 0, dh - 44);
      fade.addColorStop(0, "rgba(0,0,0,0)"); fade.addColorStop(1, "rgba(0,0,0,1)");
      o.globalCompositeOperation = "destination-out"; o.fillStyle = fade; o.fillRect(0, dh - 190, dw, 190);
      ctx.save(); ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 45;
      ctx.drawImage(off, x, bottom - dh, dw, dh);
      ctx.restore();
    }
  }
  // Premium sports-broadcast header: centered reseller logo, metallic headline,
  // and an illuminated theme-colored plaque. Shared by Studio and WhatsApp.
  let y0 = 58;
  if (brandLogo) {
    const b = opaqueBox(brandLogo);
    const scale = Math.min(272 / b.w, 94 / b.h);
    const lw = b.w * scale, lh = b.h * scale;
    ctx.save();
    // Draw the visible logo, not its transparent padding, exactly on the center axis.
    ctx.shadowColor = "rgba(0,0,0,.65)"; ctx.shadowBlur = 15;
    ctx.drawImage(brandLogo, b.x, b.y, b.w, b.h, (W - lw) / 2, 18 + (94 - lh) / 2, lw, lh);
    ctx.restore();
    for (const [left, right] of [[100, 375], [705, 980]]) {
      const beam = ctx.createLinearGradient(left, 0, right, 0);
      beam.addColorStop(0, "rgba(255,255,255,0)");
      beam.addColorStop(.5, shade(accent, 1.65));
      beam.addColorStop(1, "rgba(255,255,255,0)");
      ctx.save(); ctx.shadowColor = accent; ctx.shadowBlur = 15; ctx.fillStyle = beam;
      ctx.fillRect(left, 62, right - left, 3); ctx.restore();
    }
    y0 = 132;
  }
  const date = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "2-digit", month: "long" })
    .format(new Date(day + "T12:00:00-03:00")).replace("-feira", "").toUpperCase().replace(", ", "  •  ");
  const dateSize = fitText(ctx, date, 398, 28);
  const dw = Math.min(446, ctx.measureText(date).width + 48);
  ctx.fillStyle = "#fff"; rr(ctx, 60, y0, dw, 52, 26); ctx.fill();
  ctx.fillStyle = shade(accent, 0.75); ctx.textAlign = "left"; ctx.textBaseline = "middle";
  ctx.font = `900 ${dateSize}px Arial, sans-serif`; ctx.fillText(date, 84, y0 + 27);

  // Shape the headline with a controlled racing-style slant and horizontal fit.
  // The same drawing path is used for preview, high-resolution PNG and WhatsApp.
  const sportsFont = '"Arial Black", "Arial", sans-serif';
  ctx.save();
  ctx.translate(60, y0 + 187);
  ctx.transform(1, 0, -0.17, 1, 0, 0);
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  ctx.font = `900 126px ${sportsFont}`;
  const titleWidth = ctx.measureText("JOGOS").width;
  ctx.scale(Math.min(1, 420 / Math.max(1, titleWidth)), 1);
  const silver = ctx.createLinearGradient(0, -116, 0, 7);
  silver.addColorStop(0, "#ffffff"); silver.addColorStop(.43, "#ffffff");
  silver.addColorStop(.53, "#e4e8ef"); silver.addColorStop(.82, "#bac4d5");
  silver.addColorStop(1, "#f8faff");
  ctx.shadowColor = "rgba(0,0,0,.75)"; ctx.shadowBlur = 15; ctx.shadowOffsetY = 6;
  ctx.lineJoin = "round"; ctx.lineWidth = 2; ctx.strokeStyle = "rgba(255,255,255,.82)";
  ctx.fillStyle = silver; ctx.fillText("JOGOS", 0, 0);
  ctx.shadowColor = "transparent"; ctx.strokeText("JOGOS", 0, 0);
  ctx.restore();

  // Angled illuminated plaque, matched to the selected blue/red/purple theme.
  ctx.save();
  ctx.translate(73, y0 + 211); ctx.transform(1, 0, -0.16, 1, 0, 0);
  const plaque = ctx.createLinearGradient(0, 0, 0, 98);
  plaque.addColorStop(0, shade(accent, 1.35)); plaque.addColorStop(.5, accent);
  plaque.addColorStop(1, shade(accent, .48));
  ctx.shadowColor = shade(accent, 1.6); ctx.shadowBlur = 23;
  rr(ctx, 0, 0, 430, 98, 14); ctx.fillStyle = plaque; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = "rgba(255,255,255,.88)"; ctx.stroke();
  ctx.shadowColor = "transparent";
  rr(ctx, 7, 7, 416, 84, 10); ctx.lineWidth = 1; ctx.strokeStyle = "rgba(255,255,255,.32)"; ctx.stroke();
  ctx.font = `900 70px ${sportsFont}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff"; ctx.shadowColor = "rgba(0,0,0,.55)"; ctx.shadowBlur = 8;
  ctx.fillText("DE HOJE", 215, 52, 388);
  ctx.restore();
  if (featured) {
    const fy = Math.max(y0 + 336, 462);
    ctx.fillStyle = "#ffcf3f"; rr(ctx, 60, fy, 210, 40, 20); ctx.fill();
    ctx.fillStyle = "#1a1206"; ctx.font = "900 22px Arial, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("★ DESTAQUE", 165, fy + 21);
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 10; ctx.fillStyle = "#fff"; ctx.textAlign = "left";
    const line = `${footballTeamNamePtBR(featured.home)} x ${footballTeamNamePtBR(featured.away)}`;
    const fs = fitText(ctx, line, 430, 36); ctx.font = `900 ${fs}px Arial, sans-serif`; ctx.fillText(line, 62, fy + 72);
    // Long competition names ("FIFA Intercontinental Cup - Quartas de Final") must stay clear of the player.
    const sub = `${leaguePt(featured.league).split(" - ")[0]} · ${/^\d{2}:\d{2}$/.test(featured.time || "") ? featured.time : ""}`.replace(/ · $/, "");
    ctx.fillStyle = "#eef0f6"; ctx.font = `700 ${fitText(ctx, sub, 430, 24, "700")}px Arial, sans-serif`;
    ctx.fillText(sub, 62, fy + 108);
    ctx.restore();
  }

  // Cards.
  const crest = async (m: FootballMatch, side: "home" | "away") => {
    const badge = side === "home" ? m.homeBadge : m.awayBadge;
    // Resolved fixtures may already carry the crest itself as a data URL.
    const src = crestImages[`${side}:${m.id}`] || crestImages[badge] || (/^data:image\//i.test(badge || "") ? badge : "");
    return src ? decode(src).catch(() => null) : null;
  };
  const top = cardsTop;
  for (const [i, m] of games.slice(0, CARDS_MAX_GAMES).entries()) {
    const y = top + i * block, x = 50, w = 980, cardY = y + 46, cardH = 116;
    // Tab: "Campeonato X - 16:45"
    const tab = `${leaguePt(m.league)} - ${/^\d{2}:\d{2}$/.test(m.time || "") ? m.time : "--:--"}`;
    ctx.font = "900 28px Arial, sans-serif";
    const ts = fitText(ctx, tab, 520, 28), tw = Math.min(580, ctx.measureText(tab).width + 70);
    ctx.fillStyle = "#f4f4f4"; rr(ctx, (W - tw) / 2, y, tw, 54, [22, 22, 0, 0]); ctx.fill();
    ctx.fillStyle = "#16161a"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = `900 ${ts}px Arial, sans-serif`;
    ctx.fillText(tab, W / 2, y + 25);
    // Card body
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,.5)"; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
    rr(ctx, x, cardY, w, cardH, 22); ctx.fillStyle = "#141418"; ctx.fill(); ctx.restore();
    ctx.save(); rr(ctx, x, cardY, w, cardH, 22); ctx.clip();
    const dark = ctx.createLinearGradient(x + 600, 0, x + w, 0); dark.addColorStop(0, "#3a3a40"); dark.addColorStop(1, "#111114");
    ctx.fillStyle = dark; ctx.fillRect(x, cardY, w, cardH);
    const red = ctx.createLinearGradient(x, cardY, x + 640, cardY + cardH);
    red.addColorStop(0, shade(accent, 1.15)); red.addColorStop(0.6, accent); red.addColorStop(1, shade(accent, 0.6));
    ctx.fillStyle = red; ctx.beginPath(); ctx.moveTo(x, cardY); ctx.lineTo(x + 660, cardY);
    ctx.bezierCurveTo(x + 610, cardY + 40, x + 620, cardY + cardH - 30, x + 580, cardY + cardH); ctx.lineTo(x, cardY + cardH); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.12)"; ctx.fillRect(x, cardY, w, cardH * 0.42);
    ctx.restore();
    ctx.lineWidth = 3; ctx.strokeStyle = "rgba(255,255,255,.85)"; rr(ctx, x, cardY, w, cardH, 22); ctx.stroke();
    // Crests + names
    const [hc, ac] = await Promise.all([crest(m, "home"), crest(m, "away")]);
    if (hc) drawContain(ctx, hc, x + 26, cardY + 14, 90, 90);
    if (ac) drawContain(ctx, ac, x + 470, cardY + 14, 90, 90);
    const hn = footballTeamNamePtBR(m.home) + " x", an = footballTeamNamePtBR(m.away);
    ctx.save(); ctx.fillStyle = "#fff"; ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = 6; ctx.textAlign = "center";
    const ns = Math.min(fitText(ctx, hn, 330, 34), fitText(ctx, an, 330, 34)); ctx.font = `900 ${ns}px Arial, sans-serif`;
    ctx.fillText(hn, x + 293, cardY + cardH / 2 - ns * 0.55); ctx.fillText(an, x + 293, cardY + cardH / 2 + ns * 0.6);
    ctx.restore();
    // Channel(s), as text
    const ch = (m.broadcasts || []).filter(Boolean).slice(0, 2).join(" / ") || "A definir";
    ctx.save(); ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 8;
    const cs = fitText(ctx, ch.toUpperCase(), 290, 46, "900", "italic"); ctx.font = `italic 900 ${cs}px Arial, sans-serif`;
    ctx.fillText(ch.toUpperCase(), x + 805, cardY + cardH / 2 + 2); ctx.restore();
  }
  // Footer
  const phone = contact ? formatBrazilianWhatsApp(contact) : "";
  if (phone) {
    ctx.font = "900 42px Arial, sans-serif"; const tw2 = ctx.measureText(phone).width, pw = tw2 + 130, px = (W - pw) / 2;
    ctx.fillStyle = "rgba(0,0,0,.55)"; rr(ctx, px, H - 96, pw, 70, 35); ctx.fill();
    whatsappBadge(ctx, px + 42, H - 61, 26);
    ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(phone, px + 84, H - 59);
  }
  return opts.format === "image/png" ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", 0.9);
}

/** Splits the day's games evenly (12 → 4+4+4, not 5+5+2), at most 5 per art. */
export function splitCardsGames<T>(list: T[], maxArts = 99): T[][] {
  const arts = Math.min(maxArts, Math.ceil(list.length / CARDS_MAX_GAMES));
  if (!arts) return [];
  const take = list.slice(0, arts * CARDS_MAX_GAMES), size = Math.ceil(take.length / arts), out: T[][] = [];
  for (let i = 0; i < take.length; i += size) out.push(take.slice(i, i + size));
  return out;
}
