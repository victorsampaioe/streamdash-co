import type { FootballMatch } from "@/lib/vitrine-football.functions";
import { footballTeamNamePtBR } from "@/lib/vitrine-football-ptbr";
import { formatBrazilianWhatsApp } from "@/lib/vitrine-football-phone";
import { leaguePt, decode, shade, rr, fitText, drawContain, opaqueBox, whatsappBadge } from "@/lib/vitrine-football-cards-poster";

/**
 * Two "feature" layouts with a large player (full body when available):
 *  - football "Jogos do Dia": light cards on the left (crests, names, time + channel pill, competition box), player on the right;
 *  - basketball "Agenda de Jogos": player on the left, title and game rows on the right.
 * 1080 × 1350 (feed 4:5). Channels stay as text (no broadcaster logos).
 */
const W = 1080, H = 1350, HB = 1920; // HB: basketball Agenda is 9:16 (the backgrounds were made for it)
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
const channelOf = (m: FootballMatch) => (m.broadcasts || []).filter(Boolean).slice(0, 2).join(" / ") || "A definir";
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
/** Player sized by its visible area, bottom faded into the background. */
async function paintPlayer(ctx: CanvasRenderingContext2D, k: number, player: Player, area: { l: number; r: number; top: number; bottom: number }, glowX: number) {
  if (!player?.image) return;
  const img = await decode(player.image).catch(() => null);
  if (!img) return;
  const glow = ctx.createRadialGradient(glowX, area.top + 380, 40, glowX, area.top + 380, 460);
  glow.addColorStop(0, "rgba(255,255,255,.28)"); glow.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, area.bottom + 200);
  const box = opaqueBox(img);
  const sc = Math.min((area.bottom - area.top) / box.h, (area.r - area.l) / box.w), dw = box.w * sc, dh = box.h * sc;
  const x = area.l + (area.r - area.l - dw) / 2, y = area.bottom - dh;
  const off = document.createElement("canvas"); off.width = Math.max(1, Math.round(dw * k)); off.height = Math.max(1, Math.round(dh * k));
  const o = off.getContext("2d")!; o.scale(k, k); o.imageSmoothingQuality = "high";
  o.drawImage(img, box.x, box.y, box.w, box.h, 0, 0, dw, dh);
  const fade = o.createLinearGradient(0, dh - 160, 0, dh); fade.addColorStop(0, "rgba(0,0,0,0)"); fade.addColorStop(1, "rgba(0,0,0,1)");
  o.globalCompositeOperation = "destination-out"; o.fillStyle = fade; o.fillRect(0, dh - 160, dw, 160);
  ctx.save(); ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 40; ctx.drawImage(off, x, y, dw, dh); ctx.restore();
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
  const { c, ctx, k } = await canvasFor(opts);
  const accent = opts.accent;
  await paintBackground(ctx, opts);
  // Accent swoosh at the bottom.
  ctx.save(); const sw = ctx.createLinearGradient(0, H - 260, W, H - 120); sw.addColorStop(0, shade(accent, 1.3)); sw.addColorStop(1, shade(accent, 0.5));
  ctx.fillStyle = sw; ctx.beginPath(); ctx.moveTo(0, H - 250); ctx.bezierCurveTo(300, H - 150, 650, H - 180, W, H - 330); ctx.lineTo(W, H - 290);
  ctx.bezierCurveTo(650, H - 130, 300, H - 100, 0, H - 200); ctx.closePath(); ctx.globalAlpha = 0.9; ctx.fill(); ctx.restore();
  await paintPlayer(ctx, k, opts.player, { l: 690, r: 1080, top: 40, bottom: 1240 }, 880);

  // Title
  ctx.save(); ctx.fillStyle = "#fff"; ctx.textBaseline = "alphabetic"; ctx.textAlign = "center"; ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 14;
  ctx.font = "900 34px Arial, sans-serif"; (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = "22px";
  ctx.fillText("PRINCIPAIS", 380, 92);
  (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = "0px";
  const ts = fitText(ctx, "JOGOS DO DIA", 640, 104); ctx.font = `900 ${ts}px Arial, sans-serif`; ctx.fillText("JOGOS DO DIA", 380, 192);
  ctx.restore();
  // Date bar: light slanted bar with weekday + accent block with the date.
  const { weekday, date } = dayParts(opts.day);
  ctx.save(); ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = 16;
  ctx.fillStyle = lightFill(ctx, 215, 86); ctx.beginPath(); ctx.moveTo(70, 215); ctx.lineTo(730, 215); ctx.lineTo(705, 301); ctx.lineTo(45, 301); ctx.closePath(); ctx.fill(); ctx.restore();
  ctx.fillStyle = "#121216"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = `900 ${fitText(ctx, weekday, 230, 56)}px Arial, sans-serif`; ctx.fillText(weekday, 190, 260);
  ctx.fillStyle = shade(accent, 0.75); rr(ctx, 330, 226, 380, 64, 10); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.font = `900 ${fitText(ctx, date, 350, 44)}px Arial, sans-serif`; ctx.fillText(date, 520, 260);

  // Rows
  const games = opts.games.slice(0, FEATURE_MAX_GAMES), rowH = 150, gap = 14;
  const top = 326 + Math.round((FEATURE_MAX_GAMES - games.length) * (rowH + gap) / 2);
  for (const [i, m] of games.entries()) {
    const y = top + i * (rowH + gap);
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
    ctx.fillStyle = lightFill(ctx, y, rowH); ctx.beginPath(); ctx.moveTo(70, y); ctx.lineTo(690, y); ctx.quadraticCurveTo(712, y, 705, y + 22);
    ctx.lineTo(680, y + rowH - 22); ctx.quadraticCurveTo(673, y + rowH, 650, y + rowH); ctx.lineTo(52, y + rowH); ctx.quadraticCurveTo(30, y + rowH, 36, y + rowH - 22);
    ctx.lineTo(48, y + 22); ctx.quadraticCurveTo(54, y, 70, y); ctx.closePath(); ctx.fill();
    // competition box
    ctx.fillStyle = lightFill(ctx, y, rowH); ctx.beginPath(); ctx.moveTo(735, y); ctx.lineTo(850, y); ctx.lineTo(825, y + rowH); ctx.lineTo(710, y + rowH); ctx.closePath(); ctx.fill();
    ctx.restore();
    const [hc, ac] = await Promise.all([crestOf(m, "home", opts.crestImages), crestOf(m, "away", opts.crestImages)]);
    if (hc) drawContain(ctx, hc, 62, y + 18, 112, 112);
    if (ac) drawContain(ctx, ac, 556, y + 18, 112, 112);
    const l1 = (footballTeamNamePtBR(m.home) + " X").toUpperCase(), l2 = footballTeamNamePtBR(m.away).toUpperCase();
    ctx.fillStyle = "#16161b"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const ns = Math.min(fitText(ctx, l1, 340, 29), fitText(ctx, l2, 340, 29)); ctx.font = `900 ${ns}px Arial, sans-serif`;
    ctx.fillText(l1, 365, y + 26); ctx.fillText(l2, 365, y + 26 + ns * 1.02);
    // time + channel pill
    const pg = ctx.createLinearGradient(190, 0, 540, 0); pg.addColorStop(0, shade(accent, 0.85)); pg.addColorStop(1, shade(accent, 0.55));
    ctx.fillStyle = pg; rr(ctx, 190, y + 84, 350, 52, 12); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.font = "900 38px Arial, sans-serif"; ctx.fillText(timeOf(m), 268, y + 111);
    ctx.fillStyle = "rgba(255,255,255,.7)"; ctx.fillRect(338, y + 95, 3, 32);
    ctx.fillStyle = "#fff"; const ch = channelOf(m).toUpperCase(); ctx.font = `italic 900 ${fitText(ctx, ch, 180, 26, "900", "italic")}px Arial, sans-serif`; ctx.fillText(ch, 440, y + 111);
    // competition: crest when the feed sends one, else its name
    const lb = m.leagueBadge ? await decode(m.leagueBadge).catch(() => null) : null;
    if (lb) drawContain(ctx, lb, 735, y + 20, 92, 92);
    else {
      const words = leaguePt(m.league).split(" - ")[0].toUpperCase().split(/\s+/);
      const half = Math.ceil(words.length / 2), l1 = words.slice(0, half).join(" "), l2 = words.slice(half).join(" ");
      ctx.fillStyle = "#16161b"; const fs = Math.min(fitText(ctx, l1, 100, 22), l2 ? fitText(ctx, l2, 100, 22) : 22);
      ctx.font = `900 ${fs}px Arial, sans-serif`; ctx.fillText(l1, 780, y + (l2 ? 60 : 75)); if (l2) ctx.fillText(l2, 780, y + 90);
    }
  }
  await paintFooter(ctx, opts, { x: 720, y: 1150, w: 320, h: 150 }, 360);
  return out(c, opts);
}

/* ---------------- Basketball · "Agenda de Jogos" ---------------- */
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
  const { c, ctx, k } = await canvasFor(opts, HB);
  const accent = opts.accent;
  if (opts.background) await paintBackground(ctx, opts, false, HB, false);
  else { ctx.save(); ctx.scale(1, HB / H); paintArena(ctx, accent); ctx.restore(); }
  await paintPlayer(ctx, k, opts.player, { l: 0, r: 520, top: 250, bottom: 1800 }, 260);

  // Title (below the stadium lights)
  ctx.save(); ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.shadowColor = "rgba(0,0,0,.7)"; ctx.shadowBlur = 16;
  ctx.fillStyle = "#fff"; ctx.font = `italic 900 ${fitText(ctx, "AGENDA DE JOGOS", 480, 66, "900", "italic")}px Arial, sans-serif`; ctx.fillText("AGENDA DE JOGOS", 790, 330);
  const bs = fitText(ctx, "BASQUETE", 530, 156, "900", "italic"); ctx.font = `italic 900 ${bs}px Arial, sans-serif`;
  ctx.lineWidth = 7; ctx.strokeStyle = "#fff"; ctx.strokeText("BASQUETE", 790, 475); ctx.shadowColor = "transparent"; ctx.fillStyle = shade(accent, 0.95); ctx.fillText("BASQUETE", 790, 475);
  ctx.restore();
  const { weekday, dayNum } = dayParts(opts.day), pill = `${weekday} - ${dayNum}`;
  ctx.font = "900 30px Arial, sans-serif"; const pw = ctx.measureText(pill).width + 60;
  ctx.fillStyle = "#f2f2f5"; rr(ctx, 860 - pw / 2, 488, pw, 52, 26); ctx.fill();
  ctx.fillStyle = "#16161b"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(pill, 860, 515);

  // Rows: league box · home tile · VS · away tile · time/channel box, names strip below.
  const games = opts.games.slice(0, FEATURE_MAX_GAMES), rowH = 222, h = 150;
  const top = 580 + Math.round((FEATURE_MAX_GAMES - games.length) * rowH / 2);
  for (const [i, m] of games.entries()) {
    const y = top + i * rowH;
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,.5)"; ctx.shadowBlur = 16;
    ctx.fillStyle = lightFill(ctx, y, h); rr(ctx, 496, y + 8, 96, h - 16, 12); ctx.fill();
    const tile = (x: number) => { const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, shade(accent, 1.05)); g.addColorStop(1, shade(accent, 0.6)); ctx.fillStyle = g; rr(ctx, x, y, 142, h, 12); ctx.fill(); };
    tile(598); tile(746);
    ctx.fillStyle = lightFill(ctx, y, h); rr(ctx, 894, y + 8, 162, h - 16, 12); ctx.fill();
    ctx.restore();
    const [hc, ac] = await Promise.all([crestOf(m, "home", opts.crestImages), crestOf(m, "away", opts.crestImages)]);
    if (hc) drawContain(ctx, hc, 614, y + 20, 104, h - 40);
    if (ac) drawContain(ctx, ac, 770, y + 20, 104, h - 40);
    ctx.save(); ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.shadowColor = "rgba(0,0,0,.7)"; ctx.shadowBlur = 8;
    ctx.font = "italic 900 38px Arial, sans-serif"; ctx.fillText("VS", 743, y + h / 2); ctx.restore();
    const lb = m.leagueBadge ? await decode(m.leagueBadge).catch(() => null) : null;
    ctx.fillStyle = "#16161b"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    if (lb) drawContain(ctx, lb, 506, y + 24, 76, h - 48);
    else { const lg = leaguePt(m.league).split(" - ")[0].toUpperCase(); ctx.font = `900 ${fitText(ctx, lg, 82, 24)}px Arial, sans-serif`; ctx.fillText(lg, 544, y + h / 2); }
    ctx.font = "900 46px Arial, sans-serif"; ctx.fillText(timeOf(m), 975, y + 58);
    const ch = channelOf(m); ctx.fillStyle = shade(accent, 0.8); ctx.font = `900 ${fitText(ctx, ch, 142, 22)}px Arial, sans-serif`; ctx.fillText(ch, 975, y + 106);
    // names strip
    const names = `${m.home} X ${m.away}`.toUpperCase();
    ctx.fillStyle = "#f2f2f5"; rr(ctx, 496, y + h + 8, 560, 44, 6); ctx.fill();
    ctx.fillStyle = "#16161b"; ctx.font = `italic 900 ${fitText(ctx, names, 530, 26, "900", "italic")}px Arial, sans-serif`; ctx.fillText(names, 776, y + h + 31);
  }
  await paintFooter(ctx, opts, { x: 60, y: 1700, w: 360, h: 170 }, 776, HB);
  return out(c, opts);
}
