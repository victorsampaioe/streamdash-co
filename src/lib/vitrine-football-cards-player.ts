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
/** A tall transparent render is a candidate for full-body composition, not proof of pose. */
async function fullBodyAspect(src:string):Promise<number>{
 try{
  const img=new Image();img.src=src;await img.decode();
  const scale=Math.min(1,240/Math.max(img.naturalWidth,img.naturalHeight));
  const c=document.createElement("canvas");c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));
  const ctx=c.getContext("2d",{willReadFrequently:true});if(!ctx)return 0;
  ctx.drawImage(img,0,0,c.width,c.height);const pixels=ctx.getImageData(0,0,c.width,c.height).data;
  let x0=c.width,x1=0,y0=c.height,y1=0,count=0;const rows:number[]=[];
  for(let y=0;y<c.height;y++){let n=0;for(let x=0;x<c.width;x++){if(pixels[(y*c.width+x)*4+3]>40){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);n++;count++;}}rows.push(n);}
  const w=x1-x0+1,h=y1-y0+1;
  if(!count||w<12||h/w<1.65||count/(c.width*c.height)>.93)return 0;
  const body=rows.slice(y0,y1+1),max=Math.max(...body);
  const lower=body.slice(Math.floor(h*.76),Math.floor(h*.96));
  return lower.length>0&&lower.reduce((a,b)=>a+b,0)/lower.length<max*.82?h/w:0;
 }catch{return 0;}
}
export type PlayerOpts = { sport?: "soccer" | "basketball"; kind?: "cutout" | "render"; fullBody?:boolean; timeoutMs?:number; attempts?:number; skipCutoutFallback?:boolean };
export async function pickCardsFeatured(ordered: FootballMatch[], headers: Record<string, string>, opts: PlayerOpts = {}) {
  if(opts.fullBody){
    let best:{featured:FootballMatch;player:NonNullable<Awaited<ReturnType<typeof fetchCardsPlayer>>>}|null=null;
    for(const m of ordered.slice(0,3)){
      const player=await fetchCardsPlayer(m,headers,opts);
      if(!player)continue;
      if(!best||(player.fullBodyAspect??0)>(best.player.fullBodyAspect??0))best={featured:m,player};
      if((player.fullBodyAspect??0)>=2.35)break;
    }
    return best??{featured:ordered[0],player:null};
  }
  for (const m of ordered.slice(0, 3)) {
    const player = await fetchCardsPlayer(m, headers, opts);
    if (player) return { featured: m, player };
  }
  return { featured: ordered[0], player: null };
}
export async function fetchCardsPlayer(match: FootballMatch, headers: Record<string, string>, opts: PlayerOpts = {}): Promise<{ image: string; name: string; team: string; fullBodyAspect?:number } | null> {
  const sport = opts.sport || "soccer", kind = opts.kind || "cutout";
  let reject = "";
  for (let attempt = 0; attempt < (opts.attempts??4); attempt++) {
    try {
      const q = new URLSearchParams({ home: match.home, away: match.away });
      if (reject) q.set("reject", reject);
      if (sport !== "soccer") q.set("sport", sport);
      if (kind !== "cutout") q.set("kind", kind);
      const res = await fetch(`${ENDPOINT}?${q}`, { headers, cache: "no-store", signal: AbortSignal.timeout(opts.timeoutMs??25000) });
      const type = res.headers.get("content-type") || "";
      if (!res.ok || !/^image\//.test(type)) return kind === "render" && !opts.fullBody && !opts.skipCutoutFallback ? fetchCardsPlayer(match, headers, { ...opts, sport, kind: "cutout" }) : null;
      const image = await toDataUrl(await res.blob());
      const aspect=opts.fullBody?await fullBodyAspect(image):undefined;
      if(opts.fullBody&&!aspect)return null;
      const id = res.headers.get("x-player-id") || "";
      if (id && kind === "cutout" && await looksHeadOnly(image)) { reject = id; continue; }
      return { image, name: decodeURIComponent(res.headers.get("x-player") || ""), team: "",fullBodyAspect:aspect };
    } catch { return null; }
  }
  return null;
}

// Gold must not fail when smaller competitions lack an athlete image.
// Search every fixture in its own group first, then a small same-day fallback.
export async function pickGoldPlayer(group:FootballMatch[],sameDay:FootballMatch[],headers:Record<string,string>){
 const own=[...new Map(group.map(m=>[m.id,m])).values()].slice(0,6);
 const ids=new Set(own.map(m=>m.id));
 const extra=sameDay.filter(m=>!ids.has(m.id)).slice(0,3);
 for(const [list,kind] of [[own,"cutout"],[own,"render"],[extra,"cutout"],[extra,"render"]] as const){
   if(!list.length)continue;
   const results=await Promise.all(list.map(m=>fetchCardsPlayer(m,headers,{sport:"soccer",kind,timeoutMs:6500,attempts:2,skipCutoutFallback:true})));
   const player=results.find(Boolean);
   if(player)return player;
 }
 return null;
}
