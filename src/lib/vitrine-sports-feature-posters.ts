import type { FootballMatch } from "@/lib/vitrine-football.functions";
import { footballTeamNamePtBR } from "@/lib/vitrine-football-ptbr";
import { formatBrazilianWhatsApp } from "@/lib/vitrine-football-phone";
import { leaguePt, decode, shade, rr, fitText, drawContain, opaqueBox, whatsappBadge } from "@/lib/vitrine-football-cards-poster";

/**
 * Two "feature" layouts with a large player (full body when available):
 *  - football "Jogos do Dia": light cards on the left (crests, names, time + channel pill, competition box), player on the right;
 *  - basketball "Agenda de Jogos": player on the left, title and game rows on the right.
 * Football 1080 × 1600, basketball 1080 × 1920. Channels stay as text (no broadcaster logos).
 */
const W = 1080, H = 1350, HF = 1600, HB = 1440; // HF: football "Jogos do Dia" (same as Cards); HB: basketball Agenda 3:4 (owner backgrounds)
export const FEATURE_MAX_GAMES = 5;
type Player = { image: string } | null | undefined;
type Opts = {
  games: FootballMatch[]; day: string; accent: string; logo: string; contact: string;
  crestImages: Record<string, string>; player?: Player; background?: string; scale?: number; format?: "image/png" | "image/jpeg";
};

function dayParts(day: string) {
  const d = new Date(day + "T12:00:00-03:00");
  const weekday = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long" }).format(d).replace("-feira", "").toUpperCase();
  const date = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "long" }).format(d).toUpperCase();
  return { weekday, date, dayNum: String(d.getDate()).padStart(2, "0") };
}
const timeOf = (m: FootballMatch) => (/^\d{2}:\d{2}$/.test(m.time || "") ? m.time : "--:--");
async function crestOf(m: FootballMatch, side: "home" | "away", crestImages: Record<string, string>) {
  const badge = side === "home" ? m.homeBadge : m.awayBadge;
  const src = crestImages[`${side}:${m.id}`] || crestImages[badge] || (/^data:image\//i.test(badge || "") ? badge : "");
  return src ? decode(src).catch(() => null) : null;
}
async function canvasFor(opts: Opts, h = H) {
  if (document.fonts?.ready) await document.fonts.ready;
  const k = Math.max(1, Math.min(3, opts.scale || 1));
  const c = document.createElement("canvas"); c.width = W * k; c.height = h * k;
  const ctx = c.getContext("2d")!; ctx.scale(k, k); ctx.imageSmoothingQuality = "high";
  return { c, ctx, k };
}
async function paintBackground(ctx: CanvasRenderingContext2D, opts: Opts, recolor = false, H = 1350, shadeBg = true) {
  const bg = opts.background ? await decode(opts.background).catch(() => null) : null;
  if (bg) {
    const s = Math.max(W / bg.naturalWidth, H / bg.naturalHeight), iw = bg.naturalWidth * s, ih = bg.naturalHeight * s;
    ctx.drawImage(bg, (W - iw) / 2, H - ih, iw, ih);
    if (recolor) { ctx.save(); ctx.globalCompositeOperation = "color"; ctx.fillStyle = opts.accent; ctx.globalAlpha = 0.75; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, shade(opts.accent, 0.18)); g.addColorStop(1, shade(opts.accent, 0.45));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  if (!shadeBg) return;
  const dark = ctx.createLinearGradient(0, 0, 0, H);
  dark.addColorStop(0, "rgba(0,0,0,.55)"); dark.addColorStop(0.5, "rgba(0,0,0,.25)"); dark.addColorStop(1, "rgba(0,0,0,.6)");
  ctx.fillStyle = dark; ctx.fillRect(0, 0, W, H);
}
/** Front-facing cutout, large in a column, bottom faded (same treatment as "Cards com Jogador"). */
async function paintCutout(ctx: CanvasRenderingContext2D, k: number, player: Player, colL: number, colR: number, top: number, bottom: number) {
  if (!player?.image) return;
  const img = await decode(player.image).catch(() => null);
  if (!img) return;
  const cx = (colL + colR) / 2, cy = (top + bottom) / 2;
  const glow = ctx.createRadialGradient(cx, cy, 60, cx, cy, 480);
  glow.addColorStop(0, "rgba(255,255,255,.3)"); glow.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, bottom + 300);
  const box = opaqueBox(img);
  const sc = Math.min((bottom - top) / box.h, (colR - colL) / box.w), dw = box.w * sc, dh = box.h * sc;
  const x = colL + (colR - colL - dw) / 2;
  const off = document.createElement("canvas"); off.width = Math.max(1, Math.round(dw * k)); off.height = Math.max(1, Math.round(dh * k));
  const o = off.getContext("2d")!; o.scale(k, k); o.imageSmoothingQuality = "high";
  o.drawImage(img, box.x, box.y, box.w, box.h, 0, 0, dw, dh);
  const fade = o.createLinearGradient(0, dh - 190, 0, dh - 44); fade.addColorStop(0, "rgba(0,0,0,0)"); fade.addColorStop(1, "rgba(0,0,0,1)");
  o.globalCompositeOperation = "destination-out"; o.fillStyle = fade; o.fillRect(0, dh - 190, dw, 190);
  ctx.save(); ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 45; ctx.drawImage(off, x, bottom - dh, dw, dh); ctx.restore();
}
/** Channel text that always fits: shrinks, then keeps only the first channel, then cuts with "…". */
function fitChannel(ctx: CanvasRenderingContext2D, m: FootballMatch, max: number, size: number, style = "") {
  const all = (m.broadcasts || []).filter(Boolean);
  let text = all.slice(0, 2).join(" / ") || "A definir";
  let fs = fitText(ctx, text, max, size, "900", style);
  ctx.font = `${style} 900 ${fs}px Arial, sans-serif`.trim();
  if (ctx.measureText(text).width > max && all.length > 1) { text = all[0]; fs = fitText(ctx, text, max, size, "900", style); ctx.font = `${style} 900 ${fs}px Arial, sans-serif`.trim(); }
  while (ctx.measureText(text).width > max && text.length > 4) text = text.slice(0, -2).trimEnd() + "…";
  return { text, size: fs };
}
function lightFill(ctx: CanvasRenderingContext2D, y: number, h: number) {
  const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, "#ffffff"); g.addColorStop(0.55, "#e9e9ee"); g.addColorStop(1, "#c9c9d2");
  return g;
}
async function paintFooter(ctx: CanvasRenderingContext2D, opts: Opts, logoBox: { x: number; y: number; w: number; h: number }, phoneCx: number, H = 1350) {
  if (opts.logo) { const l = await decode(opts.logo).catch(() => null); if (l) { ctx.save(); ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 16; drawContain(ctx, l, logoBox.x, logoBox.y, logoBox.w, logoBox.h); ctx.restore(); } }
  const phone = opts.contact ? formatBrazilianWhatsApp(opts.contact) : "";
  if (!phone) return;
  ctx.font = "900 38px Arial, sans-serif"; const tw = ctx.measureText(phone).width, pw = tw + 120, px = phoneCx - pw / 2;
  ctx.fillStyle = "rgba(0,0,0,.6)"; rr(ctx, px, H - 92, pw, 66, 33); ctx.fill();
  whatsappBadge(ctx, px + 40, H - 59, 24);
  ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(phone, px + 78, H - 57);
}
function out(c: HTMLCanvasElement, opts: Opts) {
  return opts.format === "image/png" ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", 0.9);
}

/* ---------------- Football · "Jogos do Dia" ---------------- */
export async function renderFootballDiaPoster(opts: Opts): Promise<string> {
  const H = HF;
  const { c, ctx, k } = await canvasFor(opts, H);
  const accent = opts.accent;
  await paintBackground(ctx, opts, false, H);
  // Accent swoosh at the bottom.
  ctx.save(); const sw = ctx.createLinearGradient(0, H - 260, W, H - 120); sw.addColorStop(0, shade(accent, 1.3)); sw.addColorStop(1, shade(accent, 0.5));
  ctx.fillStyle = sw; ctx.beginPath(); ctx.moveTo(0, H - 250); ctx.bezierCurveTo(300, H - 150, 650, H - 180, W, H - 330); ctx.lineTo(W, H - 290);
  ctx.bezierCurveTo(650, H - 130, 300, H - 100, 0, H - 200); ctx.closePath(); ctx.globalAlpha = 0.9; ctx.fill(); ctx.restore();

  const games = opts.games.slice(0, FEATURE_MAX_GAMES), rowH = 150, gap = 14;
  const top = 640 + Math.round((FEATURE_MAX_GAMES - games.length) * (rowH + gap) / 2);
  // Player: front-facing, big, top-right; the rows cover the faded waist.
  await paintCutout(ctx, k, opts.player, 515, 1070, 28, top + 90);

  // Title on the left half
  ctx.save(); ctx.fillStyle = "#fff"; ctx.textBaseline = "alphabetic"; ctx.textAlign = "left"; ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 14;
  ctx.font = "900 32px Arial, sans-serif"; (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = "16px";
  ctx.fillText("PRINCIPAIS", 56, 120);
  (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = "0px";
  const ts = Math.min(fitText(ctx, "JOGOS", 450, 150), fitText(ctx, "DO DIA", 450, 150)); ctx.font = `900 ${ts}px Arial, sans-serif`;
  ctx.fillText("JOGOS", 50, 120 + ts * 0.98); ctx.fillText("DO DIA", 50, 120 + ts * 1.92);
  ctx.restore();
  // Date bar: light slanted bar with weekday + accent block with the date.
  const { weekday, date } = dayParts(opts.day), by = 120 + ts * 1.92 + 34;
  ctx.save(); ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = 16;
  ctx.fillStyle = lightFill(ctx, by, 78); ctx.beginPath(); ctx.moveTo(62, by); ctx.lineTo(520, by); ctx.lineTo(498, by + 78); ctx.lineTo(40, by + 78); ctx.closePath(); ctx.fill(); ctx.restore();
  ctx.fillStyle = "#121216"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = `900 ${fitText(ctx, weekday, 150, 44)}px Arial, sans-serif`; ctx.fillText(weekday, 138, by + 40);
  ctx.fillStyle = shade(accent, 0.75); rr(ctx, 232, by + 10, 270, 58, 10); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.font = `900 ${fitText(ctx, date, 250, 36)}px Arial, sans-serif`; ctx.fillText(date, 367, by + 40);

  // Rows
  for (const [i, m] of games.entries()) {
    const y = top + i * (rowH + gap);
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
    ctx.fillStyle = lightFill(ctx, y, rowH); ctx.beginPath(); ctx.moveTo(70, y); ctx.lineTo(690, y); ctx.quadraticCurveTo(712, y, 705, y + 22);
    ctx.lineTo(680, y + rowH - 22); ctx.quadraticCurveTo(673, y + rowH, 650, y + rowH); ctx.lineTo(52, y + rowH); ctx.quadraticCurveTo(30, y + rowH, 36, y + rowH - 22);
    ctx.lineTo(48, y + 22); ctx.quadraticCurveTo(54, y, 70, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = lightFill(ctx, y, rowH); ctx.beginPath(); ctx.moveTo(735, y); ctx.lineTo(850, y); ctx.lineTo(825, y + rowH); ctx.lineTo(710, y + rowH); ctx.closePath(); ctx.fill();
    ctx.restore();
    const [hc, ac] = await Promise.all([crestOf(m, "home", opts.crestImages), crestOf(m, "away", opts.crestImages)]);
    if (hc) drawContain(ctx, hc, 62, y + 18, 112, 112);
    if (ac) drawContain(ctx, ac, 556, y + 18, 112, 112);
    const l1 = (footballTeamNamePtBR(m.home) + " X").toUpperCase(), l2 = footballTeamNamePtBR(m.away).toUpperCase();
    ctx.fillStyle = "#16161b"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const ns = Math.min(fitText(ctx, l1, 340, 29), fitText(ctx, l2, 340, 29)); ctx.font = `900 ${ns}px Arial, sans-serif`;
    ctx.fillText(l1, 365, y + 26); ctx.fillText(l2, 365, y + 26 + ns * 1.02);
    const pg = ctx.createLinearGradient(190, 0, 540, 0); pg.addColorStop(0, shade(accent, 0.85)); pg.addColorStop(1, shade(accent, 0.55));
    ctx.fillStyle = pg; rr(ctx, 190, y + 84, 350, 52, 12); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.font = "900 38px Arial, sans-serif"; ctx.fillText(timeOf(m), 262, y + 111);
    ctx.fillStyle = "rgba(255,255,255,.7)"; ctx.fillRect(328, y + 95, 3, 32);
    ctx.fillStyle = "#fff"; const ch = fitChannel(ctx, { ...m, broadcasts: (m.broadcasts || []).map((b) => b.toUpperCase()) }, 192, 26, "italic");
    ctx.font = `italic 900 ${ch.size}px Arial, sans-serif`; ctx.fillText(ch.text, 434, y + 111);
    const lb = m.leagueBadge ? await decode(m.leagueBadge).catch(() => null) : null;
    if (lb) drawContain(ctx, lb, 735, y + 20, 92, 92);
    else {
      const words = leaguePt(m.league).split(" - ")[0].toUpperCase().split(/\s+/);
      const half = Math.ceil(words.length / 2), w1 = words.slice(0, half).join(" "), w2 = words.slice(half).join(" ");
      ctx.fillStyle = "#16161b"; const fs = Math.min(fitText(ctx, w1, 100, 22), w2 ? fitText(ctx, w2, 100, 22) : 22);
      ctx.font = `900 ${fs}px Arial, sans-serif`; ctx.fillText(w1, 780, y + (w2 ? 60 : 75)); if (w2) ctx.fillText(w2, 780, y + 90);
    }
  }
  await paintFooter(ctx, opts, { x: 720, y: H - 170, w: 320, h: 150 }, 360, H);
  return out(c, opts);
}

/** Drawn basketball arena (no photo needed): tinted dark stands, light beams, wooden court in perspective. */
function paintArena(ctx: CanvasRenderingContext2D, accent: string) {
  const sky = ctx.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, shade(accent, 0.12)); sky.addColorStop(0.55, shade(accent, 0.38)); sky.addColorStop(1, shade(accent, 0.1));
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  // crowd specks
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 900; i++) { const y = 380 + rnd() * 520, a = 0.05 + rnd() * 0.12; ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.fillRect(rnd() * W, y, 2 + rnd() * 3, 2 + rnd() * 3); }
  // light beams from the roof
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  for (const [x, dir] of [[160, 1], [540, 0.2], [920, -1]] as const) {
    const g = ctx.createLinearGradient(x, 0, x + dir * 200, 900); g.addColorStop(0, "rgba(255,255,255,.22)"); g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - 25, 0); ctx.lineTo(x + 25, 0); ctx.lineTo(x + dir * 200 + 220, 900); ctx.lineTo(x + dir * 200 - 220, 900); ctx.closePath(); ctx.fill();
    const s0 = ctx.createRadialGradient(x, 18, 0, x, 18, 70); s0.addColorStop(0, "rgba(255,255,255,.9)"); s0.addColorStop(1, "rgba(255,255,255,0)"); ctx.fillStyle = s0; ctx.fillRect(x - 70, 0, 140, 90);
  }
  ctx.restore();
  // wooden court
  const fy = 980, wood = ctx.createLinearGradient(0, fy, 0, H); wood.addColorStop(0, "#7a4a22"); wood.addColorStop(0.4, "#b8743a"); wood.addColorStop(1, "#d8954e");
  ctx.fillStyle = wood; ctx.beginPath(); ctx.moveTo(0, fy + 40); ctx.lineTo(W, fy + 40); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(60,30,10,.25)"; ctx.lineWidth = 1;
  for (let i = -20; i < 40; i++) { ctx.beginPath(); ctx.moveTo(W / 2 + i * 30, fy + 40); ctx.lineTo(W / 2 + i * 90, H); ctx.stroke(); }
  ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.ellipse(W / 2, fy + 200, 260, 70, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, fy + 120); ctx.lineTo(W, fy + 120); ctx.stroke();
  ctx.fillStyle = shade(accent, 0.9); ctx.globalAlpha = 0.55; ctx.beginPath(); ctx.ellipse(W / 2, fy + 200, 255, 66, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  const edge = ctx.createLinearGradient(0, fy, 0, fy + 90); edge.addColorStop(0, "rgba(0,0,0,.75)"); edge.addColorStop(1, "rgba(0,0,0,0)"); ctx.fillStyle = edge; ctx.fillRect(0, fy, W, 90);
  // accent slashes on the sides
  ctx.save(); ctx.globalAlpha = 0.85; ctx.fillStyle = shade(accent, 1.2);
  for (const [x0, w] of [[-60, 40], [-10, 16], [1040, 40], [1000, 16]] as const) { ctx.beginPath(); ctx.moveTo(x0, 900); ctx.lineTo(x0 + w, 900); ctx.lineTo(x0 + w + 120, 520); ctx.lineTo(x0 + 120, 520); ctx.closePath(); ctx.fill(); }
  ctx.restore();
  const v = ctx.createRadialGradient(W / 2, H / 2, 300, W / 2, H / 2, 900); v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,.55)"); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}
export async function renderBasketballAgendaPoster(opts: Opts): Promise<string> {
  const H = HB;
  const { c, ctx, k } = await canvasFor(opts, H);
  const accent = opts.accent, glow = shade(accent, 1.35);
  if (opts.background) await paintBackground(ctx, opts, false, H, false);
  else { ctx.save(); ctx.scale(1, H / 1350); paintArena(ctx, accent); ctx.restore(); }
  // Background art: hoop top-left, ball top-right, court from y≈1130. Player in front of the ball (right),
  // games on the left over the dark middle, brand on the court.
  await paintCutout(ctx, k, opts.player, 560, 1075, 300, 1185);

  // Title: framed "AGENDA DE JOGOS" plate, big "BASQUETE", date pill.
  ctx.save();
  ctx.shadowColor = glow; ctx.shadowBlur = 26; ctx.fillStyle = "rgba(0,0,0,.6)"; rr(ctx, 330, 54, 440, 84, 42); ctx.fill();
  ctx.shadowBlur = 18; ctx.lineWidth = 5; ctx.strokeStyle = glow; rr(ctx, 330, 54, 440, 84, 42); ctx.stroke();
  ctx.shadowBlur = 0; ctx.lineWidth = 1.5; ctx.strokeStyle = "rgba(255,255,255,.75)"; rr(ctx, 340, 64, 420, 64, 32); ctx.stroke();
  ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = `italic 900 ${fitText(ctx, "AGENDA DE JOGOS", 380, 44, "900", "italic")}px Arial, sans-serif`; ctx.fillText("AGENDA DE JOGOS", 550, 97);
  ctx.textBaseline = "alphabetic"; ctx.shadowColor = "rgba(0,0,0,.75)"; ctx.shadowBlur = 18;
  const bs = fitText(ctx, "BASQUETE", 470, 128, "900", "italic"); ctx.font = `italic 900 ${bs}px Arial, sans-serif`;
  ctx.lineWidth = 7; ctx.strokeStyle = "#fff"; ctx.strokeText("BASQUETE", 550, 258); ctx.shadowColor = "transparent"; ctx.fillStyle = shade(accent, 0.95); ctx.fillText("BASQUETE", 550, 258);
  ctx.restore();
  const { weekday, dayNum } = dayParts(opts.day), pill = `${weekday} - ${dayNum}`;
  ctx.font = "900 30px Arial, sans-serif"; const pw = ctx.measureText(pill).width + 64;
  ctx.save(); ctx.shadowColor = "rgba(0,0,0,.5)"; ctx.shadowBlur = 12; ctx.fillStyle = "#f2f2f5"; rr(ctx, 550 - pw / 2, 282, pw, 52, 26); ctx.fill(); ctx.restore();
  ctx.fillStyle = "#16161b"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(pill, 550, 309);

  // Rows on the left: league · home tile · VS · away tile · time/channel, names strip below.
  const games = opts.games.slice(0, FEATURE_MAX_GAMES), h = 112, rowH = 164;
  const top = 392 + Math.round((FEATURE_MAX_GAMES - games.length) * rowH / 2);
  for (const [i, m] of games.entries()) {
    const y = top + i * rowH;
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,.55)"; ctx.shadowBlur = 16;
    ctx.fillStyle = lightFill(ctx, y, h); rr(ctx, 40, y + 8, 84, h - 16, 12); ctx.fill();
    const tile = (x: number) => { const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, shade(accent, 1.05)); g.addColorStop(1, shade(accent, 0.55)); ctx.fillStyle = g; rr(ctx, x, y, 146, h, 12); ctx.fill(); };
    tile(132); tile(290);
    ctx.fillStyle = lightFill(ctx, y, h); rr(ctx, 444, y + 8, 186, h - 16, 12); ctx.fill();
    ctx.restore();
    const [hc, ac] = await Promise.all([crestOf(m, "home", opts.crestImages), crestOf(m, "away", opts.crestImages)]);
    if (hc) drawContain(ctx, hc, 152, y + 12, 100, h - 24);
    if (ac) drawContain(ctx, ac, 316, y + 12, 100, h - 24);
    ctx.save(); ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.shadowColor = "rgba(0,0,0,.85)"; ctx.shadowBlur = 10;
    ctx.font = "italic 900 36px Arial, sans-serif"; ctx.fillText("VS", 284, y + h / 2); ctx.restore();
    const lb = m.leagueBadge ? await decode(m.leagueBadge).catch(() => null) : null;
    ctx.fillStyle = "#16161b"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    if (lb) drawContain(ctx, lb, 50, y + 22, 64, h - 44);
    else { const lg = leaguePt(m.league).split(" - ")[0].toUpperCase(); ctx.font = `900 ${fitText(ctx, lg, 70, 24)}px Arial, sans-serif`; ctx.fillText(lg, 82, y + h / 2); }
    ctx.font = "900 46px Arial, sans-serif"; ctx.fillText(timeOf(m), 537, y + 46);
    ctx.fillStyle = shade(accent, 0.8); const ch = fitChannel(ctx, m, 168, 22); ctx.font = `900 ${ch.size}px Arial, sans-serif`; ctx.fillText(ch.text, 537, y + 86);
    const names = `${m.home} X ${m.away}`.toUpperCase();
    ctx.fillStyle = "#f2f2f5"; rr(ctx, 40, y + h + 6, 590, 38, 6); ctx.fill();
    ctx.fillStyle = "#16161b"; ctx.font = `italic 900 ${fitText(ctx, names, 560, 24, "900", "italic")}px Arial, sans-serif`; ctx.fillText(names, 335, y + h + 26);
  }
  await paintFooter(ctx, opts, { x: 60, y: H - 168, w: 300, h: 130 }, 720, H);
  // Glowing frame around the whole art.
  ctx.save(); ctx.shadowColor = glow; ctx.shadowBlur = 24; ctx.lineWidth = 6; ctx.strokeStyle = glow; rr(ctx, 14, 14, W - 28, H - 28, 30); ctx.stroke();
  ctx.shadowBlur = 0; ctx.lineWidth = 1.5; ctx.strokeStyle = "rgba(255,255,255,.55)"; rr(ctx, 26, 26, W - 52, H - 52, 22); ctx.stroke(); ctx.restore();
  return out(c, opts);
}
