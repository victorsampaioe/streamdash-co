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
function leaguePt(raw: string) {
  const base = String(raw || "Futebol").split("·")[0].trim();
  return LEAGUE_PT.find(([re]) => re.test(base))?.[1] || base;
}
function decode(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(Error("img")); i.src = src; });
}
function shade(hex: string, f: number) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  return "#" + [1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * f))).toString(16).padStart(2, "0")).join("");
}
function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number | number[]) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r as number);
}
function fitText(ctx: CanvasRenderingContext2D, text: string, max: number, size: number, weight = "900", style = "") {
  do { ctx.font = `${style} ${weight} ${size}px Arial, sans-serif`.trim(); if (ctx.measureText(text).width <= max) break; size -= 1; } while (size > 14);
  return size;
}
function drawContain(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number, alignBottom = false) {
  const s = Math.min(w / img.naturalWidth, h / img.naturalHeight), iw = img.naturalWidth * s, ih = img.naturalHeight * s;
  ctx.drawImage(img, x + (w - iw) / 2, alignBottom ? y + h - ih : y + (h - ih) / 2, iw, ih);
}

export async function renderCardsPlayerPoster(opts: {
  games: FootballMatch[]; day: string; accent: string; logo: string; contact: string;
  crestImages: Record<string, string>; player?: { image: string; name: string; team: string } | null; featured?: FootballMatch;
  background?: string;
}): Promise<string> {
  const { games, day, logo, contact, crestImages, player, featured } = opts;
  const accent = /^#[0-9a-f]{6}$/i.test(opts.accent) ? opts.accent : "#e3141b";
  if (document.fonts?.ready) await document.fonts.ready;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const ctx = c.getContext("2d")!;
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

  // Player (behind the cards so they cover the legs).
  if (player?.image) {
    const img = await decode(player.image).catch(() => null);
    if (img) {
      const glow = ctx.createRadialGradient(820, 380, 40, 820, 380, 420);
      glow.addColorStop(0, "rgba(255,255,255,.35)"); glow.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = glow; ctx.fillRect(400, 0, 680, 800);
      ctx.save(); ctx.shadowColor = "rgba(0,0,0,.55)"; ctx.shadowBlur = 40;
      drawContain(ctx, img, 520, 0, 560, 700, true);
      ctx.restore();
    }
  }
  // Header.
  let headerY = 70;
  if (logo) {
    const l = await decode(logo).catch(() => null);
    if (l) { drawContain(ctx, l, 60, 40, 240, 130); headerY = 200; }
  }
  ctx.save(); ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 14; ctx.fillStyle = "#fff"; ctx.textBaseline = "top"; ctx.textAlign = "left";
  fitText(ctx, "JOGOS DE HOJE", 520, 92); ctx.fillText("JOGOS DE HOJE", 60, headerY);
  const date = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "2-digit", month: "long" })
    .format(new Date(day + "T12:00:00-03:00")).replace("-feira", "").toUpperCase();
  ctx.font = "800 34px Arial, sans-serif"; ctx.fillStyle = "#ffe1e1"; ctx.fillText(date, 62, headerY + 100);
  ctx.restore();
  if (featured) {
    const label = `⭐ DESTAQUE: ${footballTeamNamePtBR(featured.home)} x ${footballTeamNamePtBR(featured.away)}`;
    ctx.font = "900 26px Arial, sans-serif";
    const size = fitText(ctx, label, 470, 26);
    const w = Math.min(500, ctx.measureText(label).width + 44);
    ctx.fillStyle = "rgba(0,0,0,.45)"; rr(ctx, 60, headerY + 160, w, 54, 27); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.textBaseline = "middle"; ctx.font = `900 ${size}px Arial, sans-serif`; ctx.fillText(label, 82, headerY + 188);
    if (player?.name) { ctx.font = "900 34px Arial, sans-serif"; ctx.fillStyle = "#fff"; ctx.fillText(player.name.toUpperCase(), 64, headerY + 250); }
  }

  // Cards.
  const crest = async (m: FootballMatch, side: "home" | "away") => {
    const src = crestImages[`${side}:${m.id}`] || crestImages[side === "home" ? m.homeBadge : m.awayBadge];
    return src ? decode(src).catch(() => null) : null;
  };
  const top = 640, block = 172;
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
    ctx.font = "900 40px Arial, sans-serif"; const pw = ctx.measureText("📲 " + phone).width + 80;
    ctx.fillStyle = "rgba(0,0,0,.5)"; rr(ctx, (W - pw) / 2, H - 92, pw, 64, 32); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("📲 " + phone, W / 2, H - 59);
  }
  if (player?.image) { ctx.font = "600 16px Arial, sans-serif"; ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.textAlign = "right"; ctx.fillText("Imagem: TheSportsDB", W - 24, H - 14); }
  return c.toDataURL("image/jpeg", 0.9);
}

