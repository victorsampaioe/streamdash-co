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
export async function renderFootballDiaPoster(opts: Opts): Promise<string> {
  const H = HF;
  const { c, ctx, k } = await canvasFor(opts, H);
  const accent = /^#[0-9a-f]{6}$/i.test(opts.accent) ? opts.accent : "#8a2be2";
  await paintBackground(ctx, {...opts,accent}, false, H);
  const games = opts.games.slice(0, FEATURE_MAX_GAMES), rowH = 168, gap = 16;
  const top = 580 + Math.round((FEATURE_MAX_GAMES - games.length) * (rowH + gap) / 2);
  // Reserve a dedicated top lane for the logo, and keep the player inside the hero.
  const logo = opts.logo ? await decode(opts.logo).catch(() => null) : null;
  await paintCutout(ctx, k, opts.player, 550, 1038, logo ? 126 : 54, 610);
  const heroShade=ctx.createLinearGradient(0,0,625,0);
  heroShade.addColorStop(0,"rgba(5,3,15,.56)");heroShade.addColorStop(1,"rgba(5,3,15,0)");
  ctx.fillStyle=heroShade;ctx.fillRect(0,0,650,580);
  if(logo){
    const box=opaqueBox(logo), scale=Math.min(270/box.w,92/box.h);
    const lw=box.w*scale,lh=box.h*scale;
    ctx.save();ctx.shadowColor="rgba(0,0,0,.8)";ctx.shadowBlur=15;
    ctx.drawImage(logo,box.x,box.y,box.w,box.h,(W-lw)/2,18+(92-lh)/2,lw,lh);ctx.restore();
    for(const [left,right] of [[90,375],[705,990]]){
      const beam=ctx.createLinearGradient(left,0,right,0);
      beam.addColorStop(0,"rgba(255,255,255,0)");beam.addColorStop(.5,shade(accent,1.65));beam.addColorStop(1,"rgba(255,255,255,0)");
      ctx.save();ctx.shadowColor=accent;ctx.shadowBlur=13;ctx.fillStyle=beam;ctx.fillRect(left,64,right-left,3);ctx.restore();
    }
  }
  const hy=logo?147:94;
  ctx.textAlign="left";ctx.textBaseline="middle";
  ctx.fillStyle=shade(accent,1.65);rr(ctx,54,hy,7,31,3);ctx.fill();
  ctx.font="900 29px Arial, sans-serif";ctx.fillStyle="#fff";
  ctx.fillText("P R I N C I P A I S",76,hy+16);
  const sportsFont='"Arial Black", Arial, sans-serif';
  ctx.save();ctx.translate(60,hy+151);ctx.transform(1,0,-.15,1,0,0);
  ctx.textAlign="left";ctx.textBaseline="alphabetic";ctx.font=`900 130px ${sportsFont}`;
  ctx.scale(Math.min(1,435/Math.max(1,ctx.measureText("JOGOS").width)),1);
  const silver=ctx.createLinearGradient(0,-117,0,5);
  silver.addColorStop(0,"#fff");silver.addColorStop(.48,"#fff");silver.addColorStop(.8,"#c3cbd8");silver.addColorStop(1,"#f7f9ff");
  ctx.fillStyle=silver;ctx.shadowColor="rgba(0,0,0,.8)";ctx.shadowBlur=14;ctx.shadowOffsetY=5;ctx.fillText("JOGOS",0,0);ctx.restore();
  const py=hy+171;
  ctx.save();ctx.translate(70,py);ctx.transform(1,0,-.15,1,0,0);
  const plaque=ctx.createLinearGradient(0,0,0,94);plaque.addColorStop(0,shade(accent,1.35));plaque.addColorStop(.55,accent);plaque.addColorStop(1,shade(accent,.48));
  ctx.shadowColor=shade(accent,1.6);ctx.shadowBlur=20;ctx.fillStyle=plaque;rr(ctx,0,0,440,94,15);ctx.fill();
  ctx.lineWidth=3;ctx.strokeStyle="rgba(255,255,255,.9)";ctx.stroke();ctx.shadowColor="transparent";
  ctx.font=`900 70px ${sportsFont}`;ctx.fillStyle="#fff";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText("DO DIA",220,50,400);ctx.restore();
  const {weekday,date}=dayParts(opts.day), label=weekday+"  •  "+date, dy=py+118;
  ctx.fillStyle="rgba(12,10,25,.85)";rr(ctx,54,dy,468,55,27);ctx.fill();ctx.strokeStyle="rgba(255,255,255,.55)";ctx.lineWidth=2;ctx.stroke();
  ctx.font=`900 ${fitText(ctx,label,432,29)}px Arial, sans-serif`;ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle="#fff";ctx.fillText(label,288,dy+28);

  // One full-width card per fixture. League tag at the top, crests at the
  // sides, centered matchup, then a consistent time/channel strip.
  for(const [i,m] of games.entries()){
    const y=top+i*(rowH+gap);
    ctx.save();ctx.shadowColor="rgba(0,0,0,.55)";ctx.shadowBlur=16;ctx.shadowOffsetY=5;
    ctx.fillStyle=lightFill(ctx,y,rowH);rr(ctx,48,y,984,rowH,20);ctx.fill();ctx.restore();
    ctx.save();rr(ctx,48,y,984,rowH,20);ctx.clip();
    ctx.fillStyle=accent;ctx.fillRect(48,y,8,rowH);ctx.restore();
    ctx.strokeStyle="rgba(255,255,255,.85)";ctx.lineWidth=2;rr(ctx,48,y,984,rowH,20);ctx.stroke();
    const league=leaguePt(m.league).toUpperCase();
    const ls=fitText(ctx,league,550,24,"800"),lw=Math.min(590,ctx.measureText(league).width+48);
    ctx.fillStyle=shade(accent,.68);rr(ctx,(W-lw)/2,y+7,lw,33,12);ctx.fill();
    ctx.fillStyle="#fff";ctx.textAlign="center";ctx.textBaseline="middle";ctx.font=`800 ${ls}px Arial, sans-serif`;ctx.fillText(league,W/2,y+24,550);
    const [hc,ac]=await Promise.all([crestOf(m,"home",opts.crestImages),crestOf(m,"away",opts.crestImages)]);
    if(hc)drawContain(ctx,hc,78,y+27,116,116);
    if(ac)drawContain(ctx,ac,886,y+27,116,116);
    const l1=(footballTeamNamePtBR(m.home)+" ×").toUpperCase(),l2=footballTeamNamePtBR(m.away).toUpperCase();
    const ns=Math.min(fitText(ctx,l1,650,36),fitText(ctx,l2,650,36));
    ctx.font=`900 ${ns}px Arial, sans-serif`;ctx.fillStyle="#171522";ctx.fillText(l1,W/2,y+62,650);ctx.fillText(l2,W/2,y+96,650);
    const pg=ctx.createLinearGradient(226,0,854,0);pg.addColorStop(0,shade(accent,.72));pg.addColorStop(1,shade(accent,.48));
    ctx.fillStyle=pg;rr(ctx,226,y+118,628,43,13);ctx.fill();
    ctx.fillStyle="#fff";ctx.font="900 31px Arial, sans-serif";ctx.fillText(timeOf(m),312,y+140);
    ctx.fillStyle="rgba(255,255,255,.55)";ctx.fillRect(394,y+126,2,27);
    ctx.fillStyle="#fff";const ch=fitChannel(ctx,{...m,broadcasts:(m.broadcasts||[]).map(b=>b.toUpperCase())},426,26,"italic");
    ctx.font=`italic 900 ${ch.size}px Arial, sans-serif`;ctx.fillText(ch.text,625,y+140,426);
  }
  // No duplicate logo in the footer. Contact is centered.
  await paintFooter(ctx,{...opts,logo:""},{x:0,y:0,w:0,h:0},W/2,H);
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
  if (opts.background) await paintBackground(ctx, opts, false, H, false);
  else { ctx.save(); ctx.scale(1, H / 1350); paintArena(ctx, accent); ctx.restore(); }
  // Games fill the lower part edge to edge; rows grow when there are fewer games.
  const games = opts.games.slice(0, FEATURE_MAX_GAMES), n = Math.max(1, games.length);
  const areaTop = 440, areaBottom = 1286, rowH = Math.min(230, (areaBottom - areaTop) / n);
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
  await paintFooter(ctx, opts, { x: 56, y: H - 150, w: 280, h: 116 }, 720, H);
  // Glowing frame around the whole art.
  ctx.save(); ctx.shadowColor = glow; ctx.shadowBlur = 24; ctx.lineWidth = 6; ctx.strokeStyle = glow; rr(ctx, 14, 14, W - 28, H - 28, 30); ctx.stroke();
  ctx.shadowBlur = 0; ctx.lineWidth = 1.5; ctx.strokeStyle = "rgba(255,255,255,.55)"; rr(ctx, 26, 26, W - 52, H - 52, 22); ctx.stroke(); ctx.restore();
  return out(c, opts);
}
