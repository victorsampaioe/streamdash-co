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
async function paintBackground(ctx: CanvasRenderingContext2D, opts: Opts, recolor = false, H = 1350, shadeBg = true, preserveFrame = false) {
  const bg = opts.background ? await decode(opts.background).catch(() => null) : null;
  if (bg) {
    const s = Math.max(W / bg.naturalWidth, H / bg.naturalHeight), iw = bg.naturalWidth * s, ih = bg.naturalHeight * s;
    // Owner-approved basketball backgrounds have a complete border: keep all four edges.
    if (preserveFrame) ctx.drawImage(bg, 0, 0, W, H);
    else ctx.drawImage(bg, (W - iw) / 2, H - ih, iw, ih);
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
  if ((ctx.measureText(text).width > max || fs < size * 0.75) && all.length > 1) { text = all[0]; fs = fitText(ctx, text, max, size, "900", style); ctx.font = `${style} 900 ${fs}px Arial, sans-serif`.trim(); }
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
// Keep the original Model 8 visual identity: upright headline, split date,
// angled light fixture cards, separate competition column and bottom branding.
export async function renderFootballDiaPoster(opts: Opts): Promise<string> {
  const H = HF;
  const { c, ctx, k } = await canvasFor(opts, H);
  const accent = /^#[0-9a-f]{6}$/i.test(opts.accent) ? opts.accent : "#8a2be2";
  await paintBackground(ctx, {...opts,accent}, false, H);
  const games=opts.games.slice(0,FEATURE_MAX_GAMES), rowH=158, gap=16, pitch=rowH+gap;
  const top=606+Math.round((FEATURE_MAX_GAMES-games.length)*pitch/2);
  // The player stays in the right half; the header and fixture rows never overlap.
  await paintCutout(ctx,k,opts.player,540,1052,32,top+65);
  const heroShade=ctx.createLinearGradient(0,0,580,0);
  heroShade.addColorStop(0,"rgba(0,0,0,.36)");heroShade.addColorStop(1,"rgba(0,0,0,0)");
  ctx.fillStyle=heroShade;ctx.fillRect(0,0,620,top);

  // Original straight, stacked typography with a consistent left edge.
  ctx.save();ctx.textAlign="left";ctx.textBaseline="alphabetic";
  ctx.shadowColor="rgba(0,0,0,.62)";ctx.shadowBlur=12;
  ctx.font="800 30px Arial, sans-serif";ctx.fillStyle="#fff";
  ctx.fillText("P R I N C I P A I S",58,114,454);
  const titleFont='"Arial Black", Arial, sans-serif';
  ctx.font=`900 116px ${titleFont}`;
  const titleSize=Math.min(1,460/Math.max(ctx.measureText("JOGOS").width,ctx.measureText("DO DIA").width,1));
  ctx.translate(54,0);ctx.scale(titleSize,1);
  const white=ctx.createLinearGradient(0,135,0,346);white.addColorStop(0,"#fff");white.addColorStop(.6,"#fff");white.addColorStop(1,"#e5e8ef");
  ctx.fillStyle=white;ctx.fillText("JOGOS",0,235);ctx.fillText("DO DIA",0,344);ctx.restore();

  // Original two-part date ribbon, fitted independently to avoid overflow.
  const {weekday,date}=dayParts(opts.day), by=372;
  ctx.save();ctx.shadowColor="rgba(0,0,0,.45)";ctx.shadowBlur=12;
  ctx.fillStyle=lightFill(ctx,by,76);
  ctx.beginPath();ctx.moveTo(68,by);ctx.lineTo(524,by);ctx.lineTo(508,by+76);ctx.lineTo(52,by+76);ctx.closePath();ctx.fill();
  ctx.restore();
  ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle="#171522";
  ctx.font=`900 ${fitText(ctx,weekday,156,37)}px Arial, sans-serif`;ctx.fillText(weekday,150,by+39,156);
  ctx.fillStyle=shade(accent,.72);rr(ctx,238,by+9,265,58,10);ctx.fill();
  ctx.fillStyle="#fff";ctx.font=`900 ${fitText(ctx,date,243,31)}px Arial, sans-serif`;ctx.fillText(date,370.5,by+39,243);

  // Subtle accent wave under the rows, as in the original poster.
  ctx.save();const sw=ctx.createLinearGradient(0,H-260,W,H-120);
  sw.addColorStop(0,shade(accent,1.25));sw.addColorStop(1,shade(accent,.55));
  ctx.fillStyle=sw;ctx.globalAlpha=.7;ctx.beginPath();ctx.moveTo(0,H-245);
  ctx.bezierCurveTo(300,H-145,650,H-175,W,H-325);ctx.lineTo(W,H-288);
  ctx.bezierCurveTo(650,H-130,300,H-100,0,H-205);ctx.closePath();ctx.fill();ctx.restore();

  for(const [i,m] of games.entries()){
    const y=top+i*pitch;
    // Main card and separate angled competition column: same baseline and height.
    ctx.save();ctx.shadowColor="rgba(0,0,0,.5)";ctx.shadowBlur=12;ctx.shadowOffsetY=4;
    ctx.fillStyle=lightFill(ctx,y,rowH);ctx.beginPath();
    ctx.moveTo(68,y);ctx.lineTo(842,y);ctx.quadraticCurveTo(858,y,855,y+17);
    ctx.lineTo(835,y+rowH-17);ctx.quadraticCurveTo(831,y+rowH,815,y+rowH);
    ctx.lineTo(51,y+rowH);ctx.quadraticCurveTo(35,y+rowH,38,y+rowH-17);
    ctx.lineTo(51,y+17);ctx.quadraticCurveTo(54,y,68,y);ctx.closePath();ctx.fill();
    ctx.lineWidth=2;ctx.strokeStyle="rgba(255,255,255,.75)";ctx.stroke();
    ctx.fillStyle=lightFill(ctx,y,rowH);ctx.beginPath();
    ctx.moveTo(880,y);ctx.lineTo(1042,y);ctx.lineTo(1020,y+rowH);ctx.lineTo(858,y+rowH);
    ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();

    const [hc,ac]=await Promise.all([crestOf(m,"home",opts.crestImages),crestOf(m,"away",opts.crestImages)]);
    if(hc)drawContain(ctx,hc,66,y+22,108,114);
    if(ac)drawContain(ctx,ac,704,y+22,108,114);
    // Fixed center column: name lines and time/channel never touch the crests.
    const cx=438, maxName=500;
    const l1=(footballTeamNamePtBR(m.home)+" ×").toUpperCase(),l2=footballTeamNamePtBR(m.away).toUpperCase();
    const ns=Math.min(fitText(ctx,l1,maxName,34),fitText(ctx,l2,maxName,34));
    ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle="#16161b";
    ctx.font=`900 ${ns}px Arial, sans-serif`;
    ctx.fillText(l1,cx,y+34,maxName);ctx.fillText(l2,cx,y+70,maxName);

    const pg=ctx.createLinearGradient(202,0,674,0);
    pg.addColorStop(0,shade(accent,.88));pg.addColorStop(1,shade(accent,.55));
    ctx.fillStyle=pg;rr(ctx,202,y+97,472,50,10);ctx.fill();
    ctx.fillStyle="#fff";ctx.font="900 35px Arial, sans-serif";ctx.fillText(timeOf(m),272,y+123,125);
    ctx.fillStyle="rgba(255,255,255,.65)";ctx.fillRect(344,y+107,2,30);
    const ch=fitChannel(ctx,{...m,broadcasts:(m.broadcasts||[]).map(v=>v.toUpperCase())},306,28,"italic");
    ctx.fillStyle="#fff";ctx.font=`italic 900 ${ch.size}px Arial, sans-serif`;
    ctx.fillText(ch.text,510,y+123,306);

    // Wrap the actual league name into up to three centered lines in its own box.
    const words=leaguePt(m.league).toUpperCase().split(/\s+/).filter(Boolean);
    let lines:string[]=[];let line="";
    ctx.font="900 24px Arial, sans-serif";
    for(const word of words){
      const candidate=line?line+" "+word:word;
      if(line&&ctx.measureText(candidate).width>136){lines.push(line);line=word;}else line=candidate;
    }
    if(line)lines.push(line);
    if(lines.length>3)lines=[lines[0],lines[1],lines.slice(2).join(" ")];
    const ls=Math.min(24,...lines.map(l=>fitText(ctx,l,136,24)));
    ctx.font=`900 ${ls}px Arial, sans-serif`;ctx.fillStyle="#16161b";
    const step=Math.max(20,ls+5);
    lines.forEach((l,j)=>ctx.fillText(l,950,y+rowH/2+(j-(lines.length-1)/2)*step,136));
  }
  // Footer follows the original reference: contact at left, reseller logo at right.
  await paintFooter(ctx,opts,{x:744,y:H-125,w:274,h:100},360,H);
  return out(c,opts);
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
  if (opts.background) await paintBackground(ctx, opts, false, H, false, true);
  else { ctx.save(); ctx.scale(1, H / 1350); paintArena(ctx, accent); ctx.restore(); }
  // Games fill the lower part edge to edge; rows grow when there are fewer games.
  const games = opts.games.slice(0, FEATURE_MAX_GAMES), n = Math.max(1, games.length);
  const areaTop = 440, areaBottom = 1220, rowH = Math.min(230, (areaBottom - areaTop) / n);
  const gap = 14, strip = Math.round(Math.min(50, rowH * 0.24)), h = rowH - strip - gap - 6;
  const top = areaTop + Math.round((areaBottom - areaTop - rowH * n) / 2);
  // Player: front-facing, big, top-right, standing on the first card.
  await paintCutout(ctx, k, opts.player, 500, 1066, 34, top + 70);

  // Title top-left: framed "AGENDA DE JOGOS" plate, big "BASQUETE", date pill.
  const tx = 270;
  ctx.save();
  ctx.shadowColor = glow; ctx.shadowBlur = 26; ctx.fillStyle = "rgba(0,0,0,.62)"; rr(ctx, 46, 60, 448, 86, 43); ctx.fill();
  ctx.shadowBlur = 18; ctx.lineWidth = 5; ctx.strokeStyle = glow; rr(ctx, 46, 60, 448, 86, 43); ctx.stroke();
  ctx.shadowBlur = 0; ctx.lineWidth = 1.5; ctx.strokeStyle = "rgba(255,255,255,.75)"; rr(ctx, 56, 70, 428, 66, 33); ctx.stroke();
  ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = `italic 900 ${fitText(ctx, "AGENDA DE JOGOS", 384, 44, "900", "italic")}px Arial, sans-serif`; ctx.fillText("AGENDA DE JOGOS", tx, 104);
  ctx.textBaseline = "alphabetic"; ctx.shadowColor = "rgba(0,0,0,.8)"; ctx.shadowBlur = 18;
  const bs = fitText(ctx, "BASQUETE", 460, 130, "900", "italic"); ctx.font = `italic 900 ${bs}px Arial, sans-serif`;
  ctx.lineWidth = 7; ctx.strokeStyle = "#fff"; ctx.strokeText("BASQUETE", tx, 272); ctx.shadowColor = "transparent"; ctx.fillStyle = shade(accent, 0.95); ctx.fillText("BASQUETE", tx, 272);
  ctx.restore();
  const { weekday, dayNum } = dayParts(opts.day), pill = `${weekday} - ${dayNum}`;
  ctx.font = "900 34px Arial, sans-serif"; const pw = ctx.measureText(pill).width + 70;
  ctx.save(); ctx.shadowColor = "rgba(0,0,0,.5)"; ctx.shadowBlur = 12; ctx.fillStyle = "#f2f2f5"; rr(ctx, tx - pw / 2, 300, pw, 60, 30); ctx.fill(); ctx.restore();
  ctx.fillStyle = "#16161b"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(pill, tx, 331);

  // Rows: league · home tile · VS · away tile · time/channel, names strip below.
  for (const [i, m] of games.entries()) {
    const y = top + i * rowH;
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 18;
    ctx.fillStyle = lightFill(ctx, y, h); rr(ctx, 40, y + 8, 140, h - 16, 14); ctx.fill();
    const tile = (x: number) => { const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, shade(accent, 1.05)); g.addColorStop(1, shade(accent, 0.55)); ctx.fillStyle = g; rr(ctx, x, y, 216, h, 14); ctx.fill(); };
    tile(190); tile(426);
    ctx.fillStyle = lightFill(ctx, y, h); rr(ctx, 652, y + 8, 388, h - 16, 14); ctx.fill();
    ctx.restore();
    const [hc, ac] = await Promise.all([crestOf(m, "home", opts.crestImages), crestOf(m, "away", opts.crestImages)]);
    const cp = Math.round(h * 0.12);
    if (hc) drawContain(ctx, hc, 214, y + cp, 168, h - cp * 2);
    if (ac) drawContain(ctx, ac, 450, y + cp, 168, h - cp * 2);
    ctx.save(); ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.shadowColor = "rgba(0,0,0,.85)"; ctx.shadowBlur = 10;
    ctx.font = `italic 900 ${Math.round(Math.min(52, h * 0.36))}px Arial, sans-serif`; ctx.fillText("VS", 416, y + h / 2); ctx.restore();
    const lb = m.leagueBadge ? await decode(m.leagueBadge).catch(() => null) : null;
    ctx.fillStyle = "#16161b"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    if (lb) drawContain(ctx, lb, 56, y + 22, 108, h - 44);
    else { const lg = leaguePt(m.league).split(" - ")[0].toUpperCase(); ctx.font = `900 ${fitText(ctx, lg, 120, 32)}px Arial, sans-serif`; ctx.fillText(lg, 110, y + h / 2); }
    const tsz = Math.round(Math.min(68, h * 0.44));
    ctx.font = `900 ${tsz}px Arial, sans-serif`; ctx.fillText(timeOf(m), 846, y + h * 0.4);
    ctx.fillStyle = shade(accent, 0.8); const ch = fitChannel(ctx, m, 360, Math.round(Math.min(30, h * 0.2))); ctx.font = `900 ${ch.size}px Arial, sans-serif`; ctx.fillText(ch.text, 846, y + h * 0.76);
    const names = `${m.home} X ${m.away}`.toUpperCase();
    ctx.fillStyle = "#f2f2f5"; rr(ctx, 40, y + h + 6, 1000, strip, 8); ctx.fill();
    ctx.fillStyle = "#16161b"; ctx.font = `italic 900 ${fitText(ctx, names, 960, Math.round(strip * 0.62), "900", "italic")}px Arial, sans-serif`; ctx.fillText(names, 540, y + h + 6 + strip / 2 + 1);
  }
  // Basketball footer: larger visible brand mark (ignore transparent padding)
  // and a contact pill lifted clear of the bottom neon border.
  const footerCy=1314;
  const mark=opts.logo?await decode(opts.logo).catch(()=>null):null;
  if(mark){
    const box=opaqueBox(mark), scale=Math.min(340/box.w,144/box.h);
    const lw=box.w*scale,lh=box.h*scale;
    ctx.save();ctx.shadowColor="rgba(0,0,0,.65)";ctx.shadowBlur=16;
    ctx.drawImage(mark,box.x,box.y,box.w,box.h,236-lw/2,footerCy-lh/2,lw,lh);ctx.restore();
  }
  const phone=opts.contact?formatBrazilianWhatsApp(opts.contact):"";
  if(phone){
    const cx=mark?731:W/2, maxW=mark?530:800;
    const size=fitText(ctx,phone,maxW-110,40);
    ctx.font=`900 ${size}px Arial, sans-serif`;
    const pw=Math.min(maxW,ctx.measureText(phone).width+110),px=cx-pw/2;
    ctx.save();ctx.fillStyle="rgba(0,0,0,.75)";rr(ctx,px,footerCy-36,pw,72,36);ctx.fill();
    whatsappBadge(ctx,px+38,footerCy,24);
    ctx.fillStyle="#fff";ctx.textAlign="left";ctx.textBaseline="middle";
    ctx.fillText(phone,px+75,footerCy+1,pw-88);ctx.restore();
  }
  // Glowing frame around the whole art.
  ctx.save(); ctx.shadowColor = glow; ctx.shadowBlur = 24; ctx.lineWidth = 6; ctx.strokeStyle = glow; rr(ctx, 14, 14, W - 28, H - 28, 30); ctx.stroke();
  ctx.shadowBlur = 0; ctx.lineWidth = 1.5; ctx.strokeStyle = "rgba(255,255,255,.55)"; rr(ctx, 26, 26, W - 52, H - 52, 22); ctx.stroke(); ctx.restore();
  return out(c, opts);
}

/** Modelo 9 — gold stadium, bright compact fixture cards, large right-side player. */
/** Gold-only player framing. Normalize apparent head size instead of fitting the entire cutout. */
async function paintGoldPlayer(ctx:CanvasRenderingContext2D,k:number,src:string,top=232){
  const img=await decode(src),b=opaqueBox(img);
  const sample=document.createElement("canvas");sample.width=Math.max(1,Math.round(220*b.w/Math.max(b.w,b.h)));sample.height=Math.max(1,Math.round(220*b.h/Math.max(b.w,b.h)));
  const sx=sample.getContext("2d",{willReadFrequently:true})!;sx.drawImage(img,b.x,b.y,b.w,b.h,0,0,sample.width,sample.height);
  const rgba=sx.getImageData(0,0,sample.width,sample.height).data;
  const widths:number[]=[],centers:number[]=[];
  // Upper portion of the real alpha bounds estimates the head, for busts and full-body cutouts alike.
  for(let y=Math.floor(sample.height*.05);y<Math.max(1,Math.ceil(sample.height*.17));y++){
    let l=sample.width,r=-1;
    for(let x=0;x<sample.width;x++)if(rgba[(y*sample.width+x)*4+3]>60){l=Math.min(l,x);r=Math.max(r,x);}
    if(r>=l){widths.push((r-l+1)*b.w/sample.width);centers.push((l+r+1)/2*b.w/sample.width);}
  }
  const median=(a:number[],fallback:number)=>a.length?a.sort((x,y)=>x-y)[Math.floor(a.length/2)]:fallback;
  const headW=Math.max(b.w*.11,median(widths,b.w*.44)),headCx=median(centers,b.w/2);
  const scale=Math.min(910/b.w,1850/b.h,Math.max(880/b.h,245/headW));
  const dw=b.w*scale,dh=b.h*scale,px=885-headCx*scale,py=top;
  const layer=document.createElement("canvas");layer.width=W*k;layer.height=1190*k;
  const l=layer.getContext("2d")!;l.scale(k,k);l.imageSmoothingQuality="high";
  l.drawImage(img,b.x,b.y,b.w,b.h,px,py,dw,dh);
  // Keep the head high and visible; only crop/fade the lower torso.
  const fadeStart=Math.min(1025,py+dh*.82),fadeEnd=Math.min(1190,py+dh);
  if(fadeEnd>fadeStart){const fade=l.createLinearGradient(0,fadeStart,0,fadeEnd);fade.addColorStop(0,"#0000");fade.addColorStop(1,"#000");l.globalCompositeOperation="destination-out";l.fillStyle=fade;l.fillRect(0,fadeStart,W,1190-fadeStart);}
  ctx.save();ctx.shadowColor="#0008";ctx.shadowBlur=26;ctx.drawImage(layer,0,0,W,1190);ctx.restore();
}
/** Layered metallic sports headline, with a condensed heavy display face and bevel. */
function paintGoldHeadline(ctx:CanvasRenderingContext2D,value:string,x:number,y:number,size:number,max:number,metal:boolean){
  ctx.save();ctx.translate(x,y);ctx.transform(1,0,-.13,1,0,0);
  ctx.textAlign="left";ctx.textBaseline="middle";ctx.font='900 '+size+'px "Arial Black", Impact, Arial, sans-serif';
  ctx.lineJoin="round";
  for(let depth=10;depth>=2;depth-=2){ctx.fillStyle=metal?"#714008":"#70572f";ctx.fillText(value,depth*.44,depth,max);}
  const fill=ctx.createLinearGradient(0,-size*.55,0,size*.55);
  if(metal){fill.addColorStop(0,"#fff9c3");fill.addColorStop(.22,"#ffe16b");fill.addColorStop(.48,"#ffc62d");fill.addColorStop(.53,"#e5a01a");fill.addColorStop(.82,"#ffdb63");fill.addColorStop(1,"#ad670b");}
  else{fill.addColorStop(0,"#fff");fill.addColorStop(.55,"#fffef4");fill.addColorStop(1,"#d9c7a1");}
  ctx.shadowColor="#000b";ctx.shadowBlur=10;ctx.shadowOffsetY=5;ctx.strokeStyle=metal?"#a96c12":"#b59d6e";ctx.lineWidth=3;ctx.strokeText(value,0,0,max);
  ctx.shadowBlur=0;ctx.shadowOffsetY=0;ctx.fillStyle=fill;ctx.fillText(value,0,0,max);
  ctx.strokeStyle=metal?"#fff1a088":"#ffffff66";ctx.lineWidth=1;ctx.strokeText(value,0,0,max);
  ctx.restore();
}
export const GOLD_MAX_GAMES = 6;
export function splitGoldGames<T>(list:T[],maxArts=Infinity):T[][]{
  const selected=list.slice(0,maxArts*GOLD_MAX_GAMES);if(!selected.length)return [];
  const size=Math.ceil(selected.length/Math.ceil(selected.length/GOLD_MAX_GAMES));
  const groups:T[][]=[];for(let i=0;i<selected.length;i+=size)groups.push(selected.slice(i,i+size));return groups;
}
export async function renderFootballGoldPoster(opts: Opts): Promise<string> {
  const H=1350;
  const {c,ctx,k}=await canvasFor(opts,H);
  const gold="#f5bc38";
  await paintBackground(ctx,{...opts,accent:gold},true,H);
  const g=ctx.createLinearGradient(0,0,W,H);
  g.addColorStop(0,"rgba(16,10,2,.22)");g.addColorStop(.55,"rgba(54,29,0,.04)");g.addColorStop(1,"rgba(0,0,0,.8)");
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  // Gold rim light and stadium spotlights, behind the player and the fixture cards.
  for(const [x,y,r] of [[100,70,235],[550,35,190],[1030,125,260],[900,840,430]]){
    const glow=ctx.createRadialGradient(x,y,0,x,y,r);
    glow.addColorStop(0,"rgba(255,217,117,.33)");glow.addColorStop(.22,"rgba(255,168,33,.17)");glow.addColorStop(1,"rgba(255,167,25,0)");
    ctx.fillStyle=glow;ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  ctx.save();ctx.globalAlpha=.5;ctx.strokeStyle="#f9c65a";ctx.lineWidth=2;ctx.shadowColor="#ffb82e";ctx.shadowBlur=15;
  for(let i=0;i<3;i++){ctx.beginPath();ctx.moveTo(-70,1190+i*22);ctx.bezierCurveTo(300,1100+i*22,820,1370+i*22,1130,1030+i*22);ctx.stroke();}
  ctx.restore();
  let hasPlayer=false;
  if(opts.player?.image){try{await paintGoldPlayer(ctx,k,opts.player.image);hasPlayer=true;}catch{/* A missing or invalid photo must not block a daily agenda. */}}
  const veil=ctx.createLinearGradient(0,0,810,0);veil.addColorStop(0,"rgba(0,0,0,.34)");veil.addColorStop(1,"rgba(0,0,0,0)");ctx.fillStyle=veil;ctx.fillRect(0,0,W,H);
  ctx.textAlign="left";ctx.textBaseline="middle";
  paintGoldHeadline(ctx,"JOGOS",46,125,155,647,true);
  paintGoldHeadline(ctx,"DO DIA",47,241,101,410,false);
  const date=dayParts(opts.day);const dateFill=ctx.createLinearGradient(0,205,0,278);dateFill.addColorStop(0,"#6b440d");dateFill.addColorStop(1,"#1c1104");
  ctx.fillStyle=dateFill;rr(ctx,455,205,265,71,24);ctx.fill();ctx.strokeStyle=gold;ctx.lineWidth=2.5;ctx.stroke();
  ctx.fillStyle="#fff4bc";ctx.font="900 35px Arial";ctx.textAlign="center";ctx.fillText(date.weekday+" • "+date.dayNum,587,242,239);
  const games=opts.games.slice(0,GOLD_MAX_GAMES),rowH=138;
  // Six cards use the full content area; fewer games get larger cards, not empty slots.
  const count=games.length,actualH=count>=6?135:count===5?151:count===4?177:174;
  const pitch=actualH+12,top=Math.max(308,Math.min(430,1148-(count*actualH+Math.max(0,count-1)*12)));
  for(const [i,m] of games.entries()){
    const cardY=top+i*pitch,y=0;
    ctx.save();ctx.translate(30,cardY);ctx.scale(hasPlayer?1.025:1020/724,actualH/rowH);ctx.translate(-30,0);
    const edge=ctx.createLinearGradient(30,y,756,y+rowH);edge.addColorStop(0,"#fff4b0");edge.addColorStop(.4,"#eab34a");edge.addColorStop(.72,"#9d650b");edge.addColorStop(1,"#ffdd73");
    ctx.save();ctx.shadowColor="#ffb82e50";ctx.shadowBlur=15;
    ctx.fillStyle=edge;rr(ctx,30,y,724,rowH,26);ctx.fill();ctx.restore();
    ctx.save();ctx.shadowColor="#0007";ctx.shadowBlur=8;ctx.shadowOffsetY=3;
    const card=ctx.createLinearGradient(0,y,0,y+rowH);card.addColorStop(0,"#fffef9");card.addColorStop(.5,"#fff9ed");card.addColorStop(1,"#e9dfcc");
    ctx.fillStyle=card;rr(ctx,34,y+4,716,rowH-8,22);ctx.fill();ctx.restore();
    ctx.strokeStyle="#ffffffc0";ctx.lineWidth=1.5;rr(ctx,38,y+8,708,rowH-16,19);ctx.stroke();
    const [hc,ac]=await Promise.all([crestOf(m,"home",opts.crestImages),crestOf(m,"away",opts.crestImages)]);
    if(hc)drawContain(ctx,hc,49,y+18,87,101);if(ac)drawContain(ctx,ac,166,y+18,87,101);
    ctx.textAlign="center";ctx.fillStyle="#9b6b1c";ctx.font="italic 900 27px Arial";ctx.fillText("×",151,y+69);
    ctx.textAlign="left";ctx.fillStyle="#544638";ctx.font="600 19px Arial";ctx.fillText(leaguePt(m.league),275,y+29,272);
    ctx.fillStyle="#12141b";const a=footballTeamNamePtBR(m.home).toUpperCase()+" ×",b=footballTeamNamePtBR(m.away).toUpperCase();
    const fs=Math.min(fitText(ctx,a,270,31),fitText(ctx,b,270,31));ctx.font="900 "+fs+"px Arial";ctx.fillText(a,275,y+64,270);ctx.fillText(b,275,y+99,270);
    ctx.strokeStyle="#bc965b80";ctx.beginPath();ctx.moveTo(554,y+21);ctx.lineTo(554,y+117);ctx.stroke();
    const time=ctx.createLinearGradient(0,y+12,0,y+66);time.addColorStop(0,"#805514");time.addColorStop(.55,"#4d2c04");time.addColorStop(1,"#251504");
    ctx.fillStyle=time;rr(ctx,567,y+12,170,55,15);ctx.fill();ctx.strokeStyle="#cda44d";ctx.lineWidth=1.5;ctx.stroke();
    ctx.fillStyle="#fff";ctx.textAlign="center";ctx.font="900 38px Arial";ctx.fillText(timeOf(m),652,y+40);
    ctx.fillStyle="#fff";rr(ctx,567,y+77,170,49,13);ctx.fill();ctx.strokeStyle="#d5c293";ctx.stroke();
    const ch=fitChannel(ctx,m,152,22);ctx.fillStyle="#161616";ctx.font="900 "+ch.size+"px Arial";ctx.fillText(ch.text,652,y+102,152);
    ctx.restore();
  }
  const foot=ctx.createLinearGradient(0,1182,0,H);foot.addColorStop(0,"rgba(0,0,0,0)");foot.addColorStop(1,"#120b02");ctx.fillStyle=foot;ctx.fillRect(0,1182,W,H-1182);
  ctx.strokeStyle=gold;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(40,1203);ctx.lineTo(1040,1203);ctx.stroke();
  ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle="#f5db98";ctx.font="600 18px Arial";ctx.fillText("CANAIS E HORÁRIOS PODEM SOFRER ALTERAÇÕES.",W/2,1225,960);
  // The logo belongs over the lower torso, not in the bottom contact row.
  if(opts.logo){const logo=await decode(opts.logo).catch(()=>null);if(logo){const b=opaqueBox(logo),s=Math.min(286/b.w,172/b.h),dw=b.w*s,dh=b.h*s;const x=925-dw/2,y=(hasPlayer?1076:155)-dh/2;ctx.save();ctx.shadowColor="#000";ctx.shadowBlur=23;ctx.shadowOffsetY=5;ctx.drawImage(logo,b.x,b.y,b.w,b.h,x,y,dw,dh);ctx.restore();}}
  const phone=opts.contact?formatBrazilianWhatsApp(opts.contact):"";
  if(phone){const fs=fitText(ctx,phone,680,51);ctx.font="900 "+fs+"px Arial, sans-serif";const tw=ctx.measureText(phone).width,bw=Math.max(400,Math.min(825,tw+126)),bh=84,bx=(W-bw)/2,by=1249;const badge=ctx.createLinearGradient(0,by,0,by+bh);badge.addColorStop(0,"#21372be8");badge.addColorStop(1,"#080e0ce8");ctx.save();ctx.shadowColor="#000a";ctx.shadowBlur=15;ctx.fillStyle=badge;rr(ctx,bx,by,bw,bh,42);ctx.fill();ctx.strokeStyle="#3b8f61";ctx.lineWidth=2;ctx.stroke();ctx.restore();whatsappBadge(ctx,bx+47,by+bh/2,31);ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle="#fff";ctx.font="900 "+fs+"px Arial, sans-serif";ctx.fillText(phone,bx+89+(bw-110)/2,by+bh/2+1,bw-110);}
  return out(c,opts);
}


/** Admin-only experimental basketball layout. Existing Agenda and WhatsApp stay unchanged. */
export async function renderBasketballSidePoster(opts:Opts):Promise<string>{
 const H=HB,{c,ctx,k}=await canvasFor(opts,H),rawAccent=/^#[0-9a-f]{6}$/i.test(opts.accent)?opts.accent:"#8a2be2";
 // Muted palette retains the selected hue while avoiding oversaturated lighting.
 const channels=[1,3,5].map(i=>parseInt(rawAccent.slice(i,i+2),16)),gray=channels[0]*.2126+channels[1]*.7152+channels[2]*.0722;
 const a="#"+channels.map(v=>Math.round(v*.65+gray*.35).toString(16).padStart(2,"0")).join("");
 const x=408,w=648,cx=x+w/2,top=303;
 const bg=ctx.createLinearGradient(0,0,W,H);bg.addColorStop(0,"#06060f");bg.addColorStop(.45,shade(a,.19));bg.addColorStop(.78,"#06060c");bg.addColorStop(1,shade(a,.28));ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
 // Integrate the existing themed basketball artwork instead of a flat gradient.
 const arena=opts.background?await decode(opts.background).catch(()=>null):null;
 if(arena){const s=Math.max(W/arena.naturalWidth,H/arena.naturalHeight),dw=arena.naturalWidth*s,dh=arena.naturalHeight*s;ctx.save();ctx.globalAlpha=.58;ctx.filter="saturate(0.65) brightness(0.82)";ctx.drawImage(arena,(W-dw)/2,(H-dh)/2,dw,dh);ctx.restore();}
 const dark=ctx.createLinearGradient(0,0,0,H);dark.addColorStop(0,"#02030a50");dark.addColorStop(.45,"#02030a76");dark.addColorStop(.75,"#02030a65");dark.addColorStop(1,"#02030ab8");ctx.fillStyle=dark;ctx.fillRect(0,0,W,H);
 const glow=(px:number,py:number,r:number,color:string)=>{const g=ctx.createRadialGradient(px,py,0,px,py,r);g.addColorStop(0,color);g.addColorStop(.45,a+"25");g.addColorStop(1,a+"00");ctx.fillStyle=g;ctx.fillRect(0,0,W,H);};
 glow(40,170,610,a+"48");glow(1040,1070,610,a+"36");glow(210,1190,380,a+"48");
 // Championship-night lighting: layered atmospheric bloom and a halo behind the athlete.
 ctx.save();ctx.globalCompositeOperation="screen";
 for(const [px,py,r,opacity] of [[170,390,560,"32"],[65,820,410,"20"],[990,120,330,"28"],[920,1290,380,"18"]] as const){
  const haze=ctx.createRadialGradient(px,py,0,px,py,r);haze.addColorStop(0,shade(a,1.8)+opacity);haze.addColorStop(.32,a+"18");haze.addColorStop(1,a+"00");ctx.fillStyle=haze;ctx.fillRect(0,0,W,H);
 }
 ctx.restore();
 ctx.save();ctx.translate(185,585);ctx.rotate(-.23);ctx.strokeStyle=a+"36";ctx.lineWidth=3;ctx.shadowColor=a;ctx.shadowBlur=12;ctx.beginPath();ctx.ellipse(0,0,320,510,0,-2.75,.58);ctx.stroke();ctx.strokeStyle=shade(a,1.35)+"45";ctx.lineWidth=5;ctx.beginPath();ctx.ellipse(0,0,320,510,0,-2.25,-1.62);ctx.stroke();ctx.restore();
 // Broad diagonal illuminated panels give the background a sports-broadcast finish.
 ctx.save();for(let i=0;i<3;i++){const g=ctx.createLinearGradient(0,0,580,490);g.addColorStop(0,shade(a,1.3)+"35");g.addColorStop(.45,a+"21");g.addColorStop(1,a+"00");ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(-170+i*112,0);ctx.lineTo(-32+i*112,0);ctx.lineTo(470+i*112,680);ctx.lineTo(390+i*112,680);ctx.closePath();ctx.fill();}ctx.restore();
 // Stadium trusses, banks of floodlights and angled beams.
 ctx.save();ctx.lineWidth=3;ctx.strokeStyle="#dce6ff20";ctx.beginPath();ctx.moveTo(-20,130);ctx.quadraticCurveTo(540,-120,1100,120);ctx.stroke();
 for(let i=0;i<9;i++){const lx=38+i*125,ly=25+Math.abs(i-4)*14;ctx.strokeStyle="#dce6ff14";ctx.beginPath();ctx.moveTo(lx-60,ly-42);ctx.lineTo(lx+48,ly+45);ctx.stroke();}
 for(const [lx,ly,dir] of [[56,92,1],[1009,92,-1]] as const){
  const beam=ctx.createLinearGradient(lx,ly,lx+dir*310,790);beam.addColorStop(0,"#e9edff18");beam.addColorStop(1,a+"00");ctx.fillStyle=beam;ctx.beginPath();ctx.moveTo(lx-32,ly);ctx.lineTo(lx+32,ly);ctx.lineTo(lx+dir*530+170,920);ctx.lineTo(lx+dir*140-170,920);ctx.closePath();ctx.fill();
  for(let j=0;j<3;j++)for(let i=0;i<4;i++){const px=lx-36+i*24,py=ly-19+j*18;ctx.shadowColor=shade(a,1.8);ctx.shadowBlur=12;ctx.fillStyle="#e0e5ef";ctx.beginPath();ctx.arc(px,py,4.5,0,Math.PI*2);ctx.fill();}
 }ctx.restore();
 // Layered spectator stands and faint crowd lights, behind the hero.
 ctx.save();for(let row=0;row<5;row++){const yy=475+row*91;ctx.strokeStyle=a+"27";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-40,yy+60);ctx.quadraticCurveTo(550,yy-96,1120,yy+60);ctx.stroke();
 for(let j=0;j<64;j++){const xx=(j*79+row*31)%W,py=yy+((j*31)%23)-Math.sin(xx/W*Math.PI)*82;ctx.fillStyle=j%7===0?"#f0f4ff36":a+"35";ctx.beginPath();ctx.arc(xx,py,j%7===0?2:1,0,Math.PI*2);ctx.fill();}}ctx.restore();
 // Reflective parquet, court markings, and basketball texture in the lower corner.
 const floor=ctx.createLinearGradient(0,1040,0,H);floor.addColorStop(0,"#08081000");floor.addColorStop(.3,"#11121c88");floor.addColorStop(1,"#03040be8");ctx.fillStyle=floor;ctx.fillRect(0,1040,W,H-1040);
 ctx.save();ctx.strokeStyle=a+"55";ctx.lineWidth=1.8;for(let i=0;i<13;i++){ctx.beginPath();ctx.moveTo(540,960);ctx.lineTo(-1700+i*375,H);ctx.stroke();}for(let i=0;i<12;i++){const y=1050+i*i*3;ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}ctx.strokeStyle="#ffffff35";ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(520,1220,420,85,0,0,Math.PI*2);ctx.stroke();ctx.restore();
 ctx.save();const bx=1115,by=1450,br=220;ctx.beginPath();ctx.arc(bx,by,br,0,Math.PI*2);ctx.clip();const ball=ctx.createRadialGradient(bx-110,by-120,15,bx,by,br);ball.addColorStop(0,shade(a,1.5));ball.addColorStop(.65,shade(a,.65));ball.addColorStop(1,"#090711");ctx.fillStyle=ball;ctx.fillRect(bx-br,by-br,br*2,br*2);
 for(let yy=by-br;yy<by+br;yy+=7)for(let xx=bx-br;xx<bx+br;xx+=7){ctx.fillStyle=((xx+yy)%3===0?"#ffffff18":"#00000022");ctx.beginPath();ctx.arc(xx+(yy%2)*3,yy,1.3,0,Math.PI*2);ctx.fill();}ctx.strokeStyle="#08060f";ctx.lineWidth=10;ctx.beginPath();ctx.ellipse(bx,by,90,br,-.7,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.moveTo(bx-br,by);ctx.quadraticCurveTo(bx,by-130,bx+br,by);ctx.stroke();ctx.restore();
 ctx.save();ctx.strokeStyle=shade(a,1.4);ctx.shadowColor=a;ctx.shadowBlur=18;ctx.lineWidth=3;ctx.beginPath();ctx.arc(1115,1450,220,Math.PI,Math.PI*1.5);ctx.stroke();ctx.restore();
 // Sparse sparks and optical streaks, kept at the perimeter so fixtures stay readable.
 ctx.save();for(let i=0;i<85;i++){const px=(i*173+61)%W,py=(i*97+19)%H;if(px>365&&px<1025&&py>275&&py<1300)continue;const r=i%11===0?2.8:1.1;ctx.fillStyle=i%3===0?"#f9f5ff88":shade(a,1.6)+"99";ctx.shadowColor=a;ctx.shadowBlur=i%11===0?12:3;ctx.beginPath();ctx.arc(px,py,r,0,Math.PI*2);ctx.fill();}ctx.restore();
 // The full render is contained from head to shoes. Never stretch a torso or erase its legs.
 let hasPlayer=false;
 if(opts.player?.image){const img=await decode(opts.player.image).catch(()=>null);if(img){const b=opaqueBox(img);// Reserve an independent column: the complete opaque athlete must fit before the first card.
 const left=18,right=x-20,upper=28,bottom=1158;
 const s=Math.min((right-left)/Math.max(1,b.w),(bottom-upper)/Math.max(1,b.h));
 const dw=b.w*s,dh=b.h*s,px=left+(right-left-dw)/2,py=bottom-dh;hasPlayer=true;
 const floor=ctx.createRadialGradient(211,1141,5,211,1141,220);floor.addColorStop(0,a+"90");floor.addColorStop(1,a+"00");ctx.fillStyle=floor;ctx.save();ctx.translate(0,1141);ctx.scale(1,.13);ctx.translate(0,-1141);ctx.fillRect(0,0,W,H);ctx.restore();
 ctx.save();ctx.shadowColor=a+"70";ctx.shadowBlur=14;ctx.drawImage(img,b.x,b.y,b.w,b.h,px,py,dw,dh);ctx.restore();
 }}
 // If no verified tall render exists, use an abstract court/ball motif rather than fabricate an athlete.
 if(!hasPlayer){ctx.save();ctx.strokeStyle=a+"90";ctx.lineWidth=5;ctx.shadowColor=a;ctx.shadowBlur=22;const bx=190,by=690,r=145;ctx.beginPath();ctx.arc(bx,by,r,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.ellipse(bx,by,70,r,-.65,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.moveTo(bx-r,by);ctx.quadraticCurveTo(bx,by-100,bx+r,by);ctx.stroke();ctx.restore();}
 const metallic=(y:number,h:number)=>{const g=ctx.createLinearGradient(0,y,0,y+h);g.addColorStop(0,"#fff");g.addColorStop(.42,"#f2f0f8");g.addColorStop(.51,"#c7c5d5");g.addColorStop(1,"#faf9ff");return g;};
 const txt=(v:string,px:number,py:number,size:number,color:string,max:number,italic=false)=>{ctx.textAlign="center";ctx.textBaseline="middle";ctx.font=(italic?"italic ":"")+"900 "+fitText(ctx,v,max,size,"900",italic?"italic":"")+"px Arial,sans-serif";ctx.fillStyle=color;ctx.fillText(v,px,py,max);};
 // Custom angular varsity lettering: real vector letterforms, identical on mobile and desktop.
 // Each letter uses a 60 × 100 grid; internal counters use the even-odd fill rule.
 const glyphs:Record<string,number[][]>={
 A:[[0,100,0,18,18,0,42,0,60,18,60,100,41,100,41,64,19,64,19,100],[19,22,24,16,36,16,41,22,41,45,19,45]],
 B:[[0,0,43,0,60,17,60,39,49,50,60,61,60,83,43,100,0,100],[19,17,36,17,41,22,41,36,36,41,19,41],[19,58,36,58,41,63,41,78,36,83,19,83]],
 D:[[0,0,40,0,60,20,60,80,40,100,0,100],[19,18,32,18,41,27,41,73,32,82,19,82]],
 E:[[0,0,60,0,60,18,19,18,19,40,49,40,49,58,19,58,19,82,60,82,60,100,0,100]],
 G:[[15,0,45,0,60,15,60,29,41,29,41,22,36,17,24,17,19,22,19,78,24,83,36,83,41,78,41,63,30,63,30,45,60,45,60,85,45,100,15,100,0,85,0,15]],
 J:[[25,0,60,0,60,85,45,100,15,100,0,85,0,65,19,65,19,78,24,83,36,83,41,78,41,18,25,18]],
 N:[[0,0,18,0,42,57,42,0,60,0,60,100,42,100,18,43,18,100,0,100]],
 O:[[15,0,45,0,60,15,60,85,45,100,15,100,0,85,0,15],[19,22,24,17,36,17,41,22,41,78,36,83,24,83,19,78]],
 Q:[[15,0,45,0,60,15,60,78,49,89,60,104,42,104,35,100,15,100,0,85,0,15],[19,22,24,17,36,17,41,22,41,65,34,58,24,70,33,83,24,83,19,78]],
 S:[[15,0,45,0,60,15,60,29,41,29,41,22,36,17,24,17,19,22,19,34,60,60,60,85,45,100,15,100,0,85,0,70,19,70,19,78,24,83,36,83,41,78,41,67,0,41,0,15]],
 T:[[0,0,60,0,60,19,40,19,40,100,20,100,20,19,0,19]],
 U:[[0,0,19,0,19,78,24,83,36,83,41,78,41,0,60,0,60,85,45,100,15,100,0,85]]
 };
 const title=(label:string,y:number,height:number,colored:boolean)=>{
  const units=Array.from(label).reduce((n,ch)=>n+(ch===" "?32:70),0)-10;
  const width=w-30,sx=width/units,sy=height/100;
  ctx.save();ctx.translate(cx-width/2,y-height/2);ctx.transform(sx,0,-.075,sy,0,0);
  const path=new Path2D();let cursor=0;
  for(const ch of label){if(ch===" "){cursor+=32;continue;}for(const poly of glyphs[ch]??[]){path.moveTo(cursor+poly[0],poly[1]);for(let i=2;i<poly.length;i+=2)path.lineTo(cursor+poly[i],poly[i+1]);path.closePath();}cursor+=70;}
  ctx.save();ctx.translate(0,7);ctx.fillStyle="#03040b";ctx.shadowColor="#000";ctx.shadowBlur=12;ctx.fill(path,"evenodd");ctx.restore();
  const g=ctx.createLinearGradient(0,0,0,100);g.addColorStop(0,colored?"#e9e9ff":"#fff");g.addColorStop(.18,colored?shade(a,1.4):"#f7f8ff");g.addColorStop(.52,colored?shade(a,.95):"#b9bfd1");g.addColorStop(.55,colored?shade(a,.72):"#e6e9f4");g.addColorStop(1,colored?shade(a,1.15):"#f6f8ff");
  ctx.fillStyle=g;ctx.strokeStyle=colored?"#f7f5ff":"#e9edff";ctx.lineJoin="round";ctx.lineWidth=colored?3:1.5;ctx.shadowColor=colored?a:"#060810";ctx.shadowBlur=colored?8:5;ctx.stroke(path);ctx.fill(path,"evenodd");ctx.restore();
 };
 title("AGENDA DE JOGOS",69,49,false);title("BASQUETE",164,104,true);
 ctx.save();ctx.strokeStyle=shade(a,1.65);ctx.shadowColor=a;ctx.shadowBlur=18;ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(x+12,234);ctx.quadraticCurveTo(cx,214,x+w-12,234);ctx.stroke();ctx.restore();
 const {weekday,dayNum}=dayParts(opts.day);ctx.save();ctx.shadowColor=a;ctx.shadowBlur=18;rr(ctx,cx-157,247,314,45,23);ctx.fillStyle=metallic(247,45);ctx.fill();ctx.restore();txt(weekday+" · "+dayNum,cx,270,28,"#15121e",294,true);
 const games=opts.games.slice(0,5),pitch=games.length===4?245:198,rowH=pitch-16,stripH=43,bodyH=rowH-stripH;
 // Keep card size and alignment consistent, even on the last art with fewer fixtures.
 for(const [i,m] of games.entries()){
  const y=top+i*pitch;
  ctx.save();ctx.shadowColor="#03050b99";ctx.shadowBlur=10;ctx.fillStyle=metallic(y,rowH);rr(ctx,x,y,w,rowH,19);ctx.fill();ctx.restore();
  rr(ctx,x,y,w,rowH,19);ctx.strokeStyle="#fdf8ff";ctx.lineWidth=2;ctx.stroke();
  const g=ctx.createLinearGradient(x+83,y,x+421,y+bodyH);g.addColorStop(0,shade(a,.34));g.addColorStop(.48,shade(a,.63));g.addColorStop(1,shade(a,.3));ctx.fillStyle=g;rr(ctx,x+84,y+5,340,bodyH-9,14);ctx.fill();
  ctx.save();ctx.strokeStyle="#ffffff38";ctx.lineWidth=1;rr(ctx,x+84,y+5,340,bodyH-9,14);ctx.stroke();ctx.strokeStyle=shade(a,1.5);ctx.shadowColor=a;ctx.shadowBlur=12;ctx.beginPath();ctx.moveTo(x+270,y+14);ctx.lineTo(x+237,y+bodyH-14);ctx.stroke();ctx.restore();
  const [home,away]=await Promise.all([crestOf(m,"home",opts.crestImages),crestOf(m,"away",opts.crestImages)]);
  const lg=m.leagueBadge?await decode(m.leagueBadge).catch(()=>null):null;
  if(lg)drawContain(ctx,lg,x+10,y+20,65,bodyH-40);else txt(leaguePt(m.league).toUpperCase(),x+42,y+bodyH/2,24,"#171323",74,true);
  const badge=(img:HTMLImageElement|null,name:string,bx:number)=>{if(img){ctx.save();ctx.shadowColor="#0009";ctx.shadowBlur=8;drawContain(ctx,img,bx,y+15,136,bodyH-30);ctx.restore();}else txt(name.slice(0,3).toUpperCase(),bx+68,y+bodyH/2,28,"#fff",130);};
  badge(home,m.home,x+92);badge(away,m.away,x+280);ctx.save();ctx.shadowColor=a;ctx.shadowBlur=12;txt("VS",x+254,y+bodyH/2,34,"#fff",49,true);ctx.restore();
  // Clock and TV pictograms drawn natively, with no fabricated channel logos.
  const ix=x+447,tc=x+552;ctx.strokeStyle="#201929";ctx.lineWidth=3.2;ctx.beginPath();ctx.arc(ix,y+bodyH*.30,13,0,Math.PI*2);ctx.moveTo(ix,y+bodyH*.30-9);ctx.lineTo(ix,y+bodyH*.30);ctx.lineTo(ix+6,y+bodyH*.30+4);ctx.stroke();
  txt(timeOf(m),tc,y+bodyH*.30,43,"#15121e",165,true);
  const tvY=y+bodyH*.72-9;rr(ctx,ix-12,tvY,25,17,3);ctx.stroke();ctx.beginPath();ctx.moveTo(ix-7,tvY-5);ctx.lineTo(ix,tvY);ctx.lineTo(ix+7,tvY-5);ctx.stroke();const ch=fitChannel(ctx,m,160,24);txt(ch.text,tc,y+bodyH*.72,ch.size,"#282132",160);
  ctx.fillStyle="#ffffff70";ctx.fillRect(x+10,y+bodyH,w-20,1.5);
  txt((m.home+" X "+m.away).toUpperCase(),cx,y+bodyH+stripH/2,24,"#161322",w-24,true);
 }
 // Brand sits in the left column, aligned beneath the full-body player; no dead band below.
 if(opts.logo){const img=await decode(opts.logo).catch(()=>null);if(img){const b=opaqueBox(img),s=Math.min(336/b.w,120/b.h);ctx.save();ctx.shadowColor="#000";ctx.shadowBlur=12;ctx.drawImage(img,b.x,b.y,b.w,b.h,211-b.w*s/2,1207-b.h*s/2,b.w*s,b.h*s);ctx.restore();}}
 const phone=opts.contact?formatBrazilianWhatsApp(opts.contact):"";if(phone){ctx.font="900 29px Arial";const pw=Math.min(383,ctx.measureText(phone).width+74),px=211-pw/2;ctx.save();ctx.shadowColor=a;ctx.shadowBlur=14;rr(ctx,px,1277,pw,57,28);ctx.fillStyle="#070711";ctx.fill();ctx.lineWidth=1.6;ctx.strokeStyle=shade(a,1.4);ctx.stroke();ctx.restore();whatsappBadge(ctx,px+27,1305,19);ctx.textAlign="left";ctx.textBaseline="middle";ctx.font="900 29px Arial";ctx.fillStyle="#fff";ctx.fillText(phone,px+53,1305,pw-62);}
 ctx.fillStyle=shade(a,1.4);ctx.fillRect(24,1391,126,2);ctx.fillRect(W-150,1391,126,2);txt("HORÁRIOS DE BRASÍLIA · PROGRAMAÇÃO SUJEITA A ALTERAÇÕES",W/2,1392,19,"#f6f3fc",750);
 return out(c,opts);
}


/** Christmas special: independently styled admin preview, five real fixtures per poster. */
export async function renderFootballChristmasPoster(opts:Opts):Promise<string>{
 const H=1350,{c,ctx,k}=await canvasFor(opts,H),gold="#ffcf63";
 const bg=ctx.createLinearGradient(0,0,W,H);bg.addColorStop(0,"#240508");bg.addColorStop(.4,"#9e101e");bg.addColorStop(.75,"#5a0910");bg.addColorStop(1,"#240407");ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
 const original=opts.background?await decode(opts.background).catch(()=>null):null;
 if(original){ctx.drawImage(original,0,0,W,H);}
 const glow=(x:number,y:number,r:number,color:string)=>{const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,"#ffb35a00");ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);};
 if(!original){glow(300,260,650,"#ff413c35");glow(920,630,470,"#ffb34c28");glow(200,1240,390,"#ff503e40");
 // Fine festive texture and gold bokeh without obscuring the matches.
 for(let i=0;i<155;i++){const x=(i*197+21)%W,y=(i*113+89)%H,r=i%9===0?4:1.7;ctx.fillStyle=i%4===0?"#ffe2aa70":"#fff2e337";ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();}
 ctx.save();ctx.strokeStyle="#ffd07718";ctx.lineWidth=2;for(let i=0;i<9;i++){ctx.beginPath();ctx.moveTo(-30,1100+i*46);ctx.lineTo(1110,250+i*76);ctx.stroke();}ctx.restore();}
 // Real player in the right column. If no source photo is available, widen the cards.
 let hasPlayer=false;if(opts.player?.image){try{await paintGoldPlayer(ctx,k,opts.player.image,82);hasPlayer=true;}catch{/* Keep all games visible. */}}
 const veil=ctx.createLinearGradient(0,0,790,0);veil.addColorStop(0,"#23050a55");veil.addColorStop(1,"#23050a00");ctx.fillStyle=veil;ctx.fillRect(0,0,W,H);
 // Pine branches with individually layered needles, drawn at the border.
 const pine=(x:number,y:number,angle:number,length:number)=>{ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.strokeStyle="#79512b";ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(length,0);ctx.stroke();for(let i=0;i<36;i++){const t=i/36,px=t*length,l=(1-t*.72)*(42+(i%4)*8);for(const sign of [-1,1]){ctx.strokeStyle=["#143c28","#2a6336","#477b43","#76964b"][i%4];ctx.lineWidth=2.6;ctx.beginPath();ctx.moveTo(px,0);ctx.quadraticCurveTo(px+12,sign*l*.52,px+25,sign*l);ctx.stroke();}}ctx.restore();};
 if(!original){for(let i=0;i<8;i++){pine(-24+i*80,-12+i%2*12,.35+i*.045,205-i*7);pine(W+25-i*63,-10,Math.PI-.34-i*.035,190-i*4);}
 for(let i=0;i<11;i++){const x=22+i*103,y=17+Math.sin(i*.8)*14;glow(x,y,32,"#ffc45b75");ctx.fillStyle="#fff4c5";ctx.beginPath();ctx.arc(x,y,5,0,Math.PI*2);ctx.fill();}
 const ornament=(x:number,y:number,r:number)=>{ctx.strokeStyle="#c5a468";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,y-r);ctx.stroke();ctx.fillStyle="#c6a76a";rr(ctx,x-9,y-r-9,18,13,3);ctx.fill();const g=ctx.createRadialGradient(x-r*.35,y-r*.48,2,x,y,r);g.addColorStop(0,"#ffd0be");g.addColorStop(.25,"#d83b40");g.addColorStop(.8,"#8e0b17");g.addColorStop(1,"#4d0610");ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();ctx.strokeStyle="#f7d5aa80";ctx.lineWidth=1.5;ctx.stroke();};
 ornament(46,119,30);ornament(1038,145,34);}
 const label=(v:string,x:number,y:number,size:number,color:string,max:number,weight="900",align:CanvasTextAlign="center")=>{ctx.textAlign=align;ctx.textBaseline="middle";ctx.font=weight+" "+fitText(ctx,v,max,size,weight)+"px Arial,sans-serif";ctx.fillStyle=color;ctx.fillText(v,x,y,max);};
 paintGoldHeadline(ctx,"JOGOS",132,150,154,570,true);
 paintGoldHeadline(ctx,"DO DIA",137,247,82,345,false);
 const d=dayParts(opts.day);ctx.save();ctx.shadowColor="#0008";ctx.shadowBlur=9;rr(ctx,483,213,221,60,14);ctx.fillStyle="#fff8ef";ctx.fill();ctx.restore();label(d.weekday+" • "+d.dayNum,593,243,29,"#260b10",205);
 label("ESPECIAL DE NATAL",139,298,23,gold,510,"800","left");
 const games=opts.games.slice(0,5),x=100,w=hasPlayer?610:880,top=332,pitch=174,bodyH=117;
 for(const [i,m] of games.entries()){
   const y=top+i*pitch;ctx.save();ctx.shadowColor="#250005a0";ctx.shadowBlur=14;ctx.shadowOffsetY=5;
   rr(ctx,x-5,y-5,w+10,bodyH+10,55);ctx.fillStyle="#e53b43";ctx.fill();ctx.restore();
   const white=ctx.createLinearGradient(0,y,0,y+bodyH);white.addColorStop(0,"#ffffff");white.addColorStop(.7,"#fffdf8");white.addColorStop(1,"#e3ded8");ctx.fillStyle=white;rr(ctx,x,y,w,bodyH,53);ctx.fill();ctx.strokeStyle="#ffe5bc";ctx.lineWidth=1.4;ctx.stroke();
   const [home,away]=await Promise.all([crestOf(m,"home",opts.crestImages),crestOf(m,"away",opts.crestImages)]);
   if(home)drawContain(ctx,home,x+27,y+18,77,79);if(away)drawContain(ctx,away,x+144,y+18,77,79);
   ctx.save();ctx.translate(x+123,y+60);ctx.rotate(-.1);label("VS",0,0,37,"#16121a",47);ctx.restore();
   const tx=x+235,tw=w-251;label(leaguePt(m.league),tx+tw/2,y+25,18,"#51464a",tw-10,"600");
   label(footballTeamNamePtBR(m.home).toUpperCase()+" ×",tx+tw/2,y+58,32,"#160f15",tw-8);
   label(footballTeamNamePtBR(m.away).toUpperCase(),tx+tw/2,y+89,32,"#160f15",tw-8);
   const cw=Math.min(300,w*.46),cy=y+100,ch=52;
   ctx.save();ctx.shadowColor="#35000988";ctx.shadowBlur=8;rr(ctx,x+35,cy,cw,ch,26);ctx.fillStyle=white;ctx.fill();ctx.strokeStyle="#dfc9bd";ctx.lineWidth=1.2;ctx.stroke();ctx.restore();
   const channel=fitChannel(ctx,m,cw-24,25);label(channel.text,x+35+cw/2,cy+ch/2,channel.size,"#a21b27",cw-24);
   const timex=x+cw+54,timew=w-cw-77;const t=ctx.createLinearGradient(0,cy,0,cy+ch);t.addColorStop(0,"#750810");t.addColorStop(1,"#400309");rr(ctx,timex,cy,timew,ch,25);ctx.fillStyle=t;ctx.fill();ctx.strokeStyle="#ffc96b60";ctx.stroke();label(timeOf(m),timex+timew/2,cy+26,43,"#fff8e9",timew-18);
 }
 // Side disclaimer is separate from the match column.
 ctx.save();ctx.translate(43,750);ctx.rotate(-Math.PI/2);label("CANAIS E HORÁRIOS PODEM SOFRER ALTERAÇÕES",0,0,17,"#fff1dd",690,"700");ctx.restore();
 if(opts.logo){const logo=await decode(opts.logo).catch(()=>null);if(logo){const b=opaqueBox(logo),s=Math.min(300/Math.max(1,b.w),150/Math.max(1,b.h)),dw=b.w*s,dh=b.h*s;ctx.save();ctx.shadowColor="#000";ctx.shadowBlur=15;ctx.drawImage(logo,b.x,b.y,b.w,b.h,895-dw/2,(hasPlayer?1070:244)-dh/2,dw,dh);ctx.restore();}}
 // Snow bank, wrapped gifts and pine accents at bottom corners.
 if(!original){const snow=ctx.createLinearGradient(0,1302,0,H);snow.addColorStop(0,"#f7f0e9");snow.addColorStop(1,"#cfd6dd");ctx.fillStyle=snow;ctx.beginPath();ctx.moveTo(0,1321);for(let i=0;i<=18;i++)ctx.lineTo(i*60,1322+Math.sin(i*1.7)*11);ctx.lineTo(W,H);ctx.lineTo(0,H);ctx.closePath();ctx.fill();
 const gift=(x:number,y:number,w:number,h:number)=>{ctx.save();ctx.shadowColor="#0007";ctx.shadowBlur=12;const g=ctx.createLinearGradient(x,y,x+w,y+h);g.addColorStop(0,"#eb4a4d");g.addColorStop(.6,"#ab1525");g.addColorStop(1,"#5b0710");rr(ctx,x,y,w,h,9);ctx.fillStyle=g;ctx.fill();ctx.shadowBlur=0;const ribbon=ctx.createLinearGradient(x+w*.38,0,x+w*.62,0);ribbon.addColorStop(0,"#a46b1d");ribbon.addColorStop(.5,"#ffe5a4");ribbon.addColorStop(1,"#bc832b");ctx.fillStyle=ribbon;ctx.fillRect(x+w*.4,y,w*.19,h);ctx.fillRect(x,y+h*.24,w,h*.16);ctx.strokeStyle="#e6b85f";ctx.lineWidth=8;ctx.beginPath();ctx.moveTo(x+w/2,y);ctx.bezierCurveTo(x-w*.15,y-57,x+w*.37,y-68,x+w/2,y);ctx.bezierCurveTo(x+w*.65,y-68,x+w*1.15,y-57,x+w/2,y);ctx.stroke();ctx.restore();};
 gift(4,1222,155,112);gift(914,1231,160,108);pine(-18,1338,-.42,220);pine(W+20,1344,Math.PI+.43,210);}
 const phone=opts.contact?formatBrazilianWhatsApp(opts.contact):"";if(phone){const fs=fitText(ctx,phone,540,42),bw=Math.min(690,Math.max(430,phone.length*fs*.57+100)),bx=(W-bw)/2,by=1250;ctx.save();ctx.shadowColor="#250006";ctx.shadowBlur=14;rr(ctx,bx,by,bw,76,38);ctx.fillStyle="#fffdf5";ctx.fill();ctx.strokeStyle="#e4b968";ctx.lineWidth=2;ctx.stroke();ctx.restore();whatsappBadge(ctx,bx+42,by+38,28);label(phone,bx+75+(bw-87)/2,by+39,fs,"#18141a",bw-100);}
 return out(c,opts);
}
