import {upcomingBasketball} from "@/lib/vitrine-basketball-upcoming";
import {currentUfcSaturday,availableUfcBouts} from "./vitrine-ufc-weekly";
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requirePaidFeature } from "@/lib/premium-feature-access";
import { extractFtwbBroadcasts } from "@/lib/vitrine-ftwb-broadcasts";
import { cleanVerifiedBroadcasts } from "@/lib/vitrine-football-broadcast-cache";
import { isFinishedFootballStatus,matchFinalScore,preferFootballFixture } from "@/lib/vitrine-football-results";
import { ftwbTeamCrest } from "@/lib/vitrine-ftwb-crests";
import { basketballTeamBadge } from "@/lib/vitrine-basketball-team-badges";
import { verifiedBasketballChannels,verifiedUfcCardSchedule,verifiedFootballExtraFixtures } from "@/lib/vitrine-verified-daily-sports";

/**
 * FTWB is the primary fixture provider for subscribed users.
 * The API key stays server-side; SportScore is retained only for the
 * separate admin player lookup and licensed-image workflow.
 */
const API_BASE = "https://sportscore.com/api/v1";
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(
  (d) => !Number.isNaN(Date.parse(`${d}T12:00:00Z`)),
  "Informe uma data válida.",
);
const leagues = [
  { id: "brazilian-serie-a", name: "Brasileirão Série A", group: "Brasil" },
  { id: "brazilian-serie-b", name: "Brasileirão Série B", group: "Brasil" },
  { id: "brazilian-cup", name: "Copa do Brasil", group: "Brasil" },
  { id: "conmebol-copa-libertadores", name: "Copa Libertadores", group: "América do Sul" },
  { id: "conmebol-copa-sudamericana", name: "Copa Sul-Americana", group: "América do Sul" },
  { id: "spanish-la-liga", name: "La Liga", group: "Europa" },
  { id: "english-premier-league", name: "Premier League", group: "Europa" },
  { id: "uefa-champions-league", name: "Champions League", group: "Europa" },
  { id: "uefa-europa-league", name: "Europa League", group: "Europa" },
  { id: "italian-serie-a", name: "Serie A Italiana", group: "Europa" },
  { id: "bundesliga", name: "Bundesliga", group: "Europa" },
  { id: "french-ligue-1", name: "Ligue 1", group: "Europa" },
  { id: "portuguese-primera-liga", name: "Liga Portugal", group: "Europa" },
  { id: "uefa-nations-league", name: "Nations League", group: "Seleções" },
  { id: "international-friendly", name: "Amistosos de Seleções", group: "Seleções" },
  { id: "fifa-world-cup", name: "Copa do Mundo", group: "Seleções" },
] as const;
export const footballLeagueOptions: { id: string; name: string; group: string }[] = [...leagues];
type RemoteMatch = {
  url?: string; slug?: string;
  home?: string; away?: string;
  home_logo?: string; away_logo?: string;
  competition?: string; competition_logo?: string;
  time?: string; status?: string;
};
type RemotePlayer = { name?: string; slug?: string; logo?: string; url?: string; image?: string; photo?: string; photo_url?: string; image_url?: string; position?: string; team?: string | { name?: string }; club?: string | { name?: string }; team_name?: string };
const cache = new Map<string, { at: number; events: FootballMatch[] }>();

export type FootballMatch = {
  id: string;
  home: string;
  away: string;
  homeId: string;
  awayId: string;
  homeBadge: string;
  awayBadge: string;
  leagueBadge?: string;
  cardStartTime?: string;
  eventTitle?: string;
  eventVenue?: string;
  fightDivision?: string;
  homeBadgeFallback?: string;
  awayBadgeFallback?: string;
  league: string;
  leagueId?: string;
  time: string;
  iso: string;
  day: string;
  broadcasts?: string[];
  playerPhoto?: string;
  playerName?: string;
  status?: string;
  scoreLabel?: string;
};
export type FootballPlayer = {
  id: string;
  name: string;
  position: string;
  image: string;
  creativeCommons: boolean;
  team?: string;
  portraitType?: "cutout" | "photo";
};

async function requireFootballAdmin(context: {
  supabase: any;
  userId: string;
  claims: Record<string, unknown>;
}) {
  if (String(context.claims.email || "").toLowerCase() === "victorsampaio133@gmail.com") return;
  const { data, error } = await context.supabase.rpc("has_role", {
    _user_id: context.userId, _role: "admin",
  });
  if (error || data !== true) throw new Error("Esta ferramenta é exclusiva do administrador.");
}
function kickoff(value?: string) {
  const date = value && !Number.isNaN(Date.parse(value)) ? new Date(value) : null;
  if (!date) return { iso: "", day: "", time: "A confirmar" };
  return {
    iso: date.toISOString(),
    day: new Intl.DateTimeFormat("sv-SE", {
      timeZone: "America/Fortaleza", year: "numeric", month: "2-digit", day: "2-digit",
    }).format(date),
    time: new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Fortaleza", hour: "2-digit", minute: "2-digit", hour12: false,
    }).format(date),
  };
}
async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(API_BASE + path, {
    signal: AbortSignal.timeout(9000),
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`SportScore respondeu HTTP ${res.status}`);
  return res.json() as Promise<T>;
}
async function loadLeague(date: string, league: (typeof leagues)[number]) {
  const key = `${date}:${league.id}`;
  const saved = cache.get(key);
  if (saved && Date.now() - saved.at < 5 * 60_000) return saved.events;
  const query = new URLSearchParams({
    sport: "football", date, competition: league.id, limit: "200",
  });
  const result = await getJson<{ matches?: RemoteMatch[] }>(`/fixtures/?${query}`);
  const events = (result.matches ?? []).filter((m) => !!m.home && !!m.away)
    .map((m): FootballMatch => ({
      id: m.url || `${league.id}:${date}:${m.home}:${m.away}`,
      home: m.home!,
      away: m.away!,
      homeId: "",
      awayId: "",
      homeBadge: m.home_logo || "",
      awayBadge: m.away_logo || "",
      leagueBadge: m.competition_logo || "",
      league: league.name,
      leagueId: league.id,
      ...kickoff(m.time),
    }));
  cache.set(key, { at: Date.now(), events });
  if (cache.size > 130) cache.delete(cache.keys().next().value!);
  return events;
}

/** FTWB fixtures are fetched on the server for authenticated paid resellers. */
const FOOTBALL_API_URL = "https://ftwb.notiffly.com.br/jogos";
const simplify = (input: unknown) => String(input ?? "").normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
function pick(record: unknown, ...fields: string[]): unknown {
  if (!record || typeof record !== "object") return undefined;
  const data = record as Record<string, unknown>;
  return fields.map((key) => data[key]).find((value) => value !== null && value !== undefined && value !== "");
}
function teamName(source: unknown): string {
  return typeof source === "string" ? source : String(pick(source,"nome","name","short_name","shortName","team_name","teamName","title") || "");
}
/** A FTWB fixture can supply team images inside the team or in separate match fields. */
function teamLogo(source: unknown): string {
  const candidate = typeof source === "string" ? source :
    pick(source,"escudo","logo","image","badge","crest","shield","escudo_url","logo_url","url_escudo","logoUrl","badge_url","image_url","imageUrl","foto");
  const value=typeof candidate==="string"?candidate:String(pick(candidate,"url","src","href","original")||"");
  if(!value.trim())return "";
  try {
    const parsed=new URL(value.trim().startsWith("//")?"https:"+value.trim():value.trim(),"https://ftwb.notiffly.com.br");
    if(!["http:","https:"].includes(parsed.protocol))return "";
    // Preserve the actual URL from FTWB; never fabricate a new image address.
    if(parsed.protocol==="http:")return "";
    return parsed.toString();
  }catch{return "";}
}

function apiFixture(record: unknown, index: number, date: string): FootballMatch | null {
  const nested=pick(record,"times","equipes","teams");
  const homeObj = pick(record,"mandante","time_casa","home_team","casa","home","teamHome","team_home","equipe_mandante","timeA","equipeA","time1","time_1","team1","equipe1","clube1")
    ?? pick(nested,"mandante","casa","home","homeTeam","time1","team1","timeA")??(Array.isArray(nested)?nested[0]:undefined);
  const awayObj = pick(record,"visitante","time_fora","away_team","fora","away","teamAway","team_away","equipe_visitante","timeB","equipeB","time2","time_2","team2","equipe2","clube2")
    ?? pick(nested,"visitante","fora","away","awayTeam","time2","team2","timeB")??(Array.isArray(nested)?nested[1]:undefined);
  const home = teamName(homeObj), away = teamName(awayObj);
  if (!home || !away) return null;
  const competition = pick(record,"campeonato","competicao","league","competition","tournament","torneio","nome_campeonato","campeonato_nome","leagueName","competitionName");
  const league = typeof competition === "string" ? competition : String(pick(competition,"nome","name","title","descricao","description")||"Futebol");
  // Respect kickoff time even if the match is already finished; never manufacture "00:00".
  const clock = pick(record,"horario","hora","hora_inicio","horario_inicio","horaJogo",
    "horarioJogo","hora_jogo","inicio_hora","start_time","match_time","time");
  const dateTime = pick(record,"data_hora","datetime","inicio","kickoff","starts_at",
    "dataHora","date_time","matchDateTime","data_e_hora");
  const dateTimeText=String(dateTime||"").trim();
  const inputTime=/(?:T|\s)\d{1,2}:\d{2}/.test(dateTimeText)
    ?dateTimeText:String(clock||dateTime||"").trim();
  const timeWithZone = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}.*(?:Z|[+-]\d{2}:?\d{2})$/i.test(inputTime);
  const absolute = timeWithZone && !Number.isNaN(Date.parse(inputTime))
    ? kickoff(inputTime) : null;
  // Trust the provider's explicit fixture date when it is present. The requested
  // date is only a fallback for records without their own date field.
  const sourceDate=String(pick(record,"data","data_jogo","date","match_date","matchDate","dataPartida","dia")||"").trim();
  const isoSource=/^(\d{4}-\d{2}-\d{2})(?:[T\s]|$)/.exec(sourceDate)?.[1];
  const brazilianSource=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(sourceDate);
  const sourceDay=isoSource||(brazilianSource
    ?brazilianSource[3]+"-"+brazilianSource[2]+"-"+brazilianSource[1]:date);
  const dayFromValue=/^(\d{4}-\d{2}-\d{2})[T ]/.exec(inputTime)?.[1] || sourceDay;
  const clockMatch=/(?:^|[T\s])(\d{1,2}):(\d{2})(?::\d{2})?(?:\s|$|[Z+-])/.exec(inputTime)
    || /^(\d{1,2}):(\d{2})$/.exec(String(clock||"").trim());
  const formattedClock = clockMatch && Number(clockMatch[1])<24 && Number(clockMatch[2])<60
    ? clockMatch[1].padStart(2,"0")+":"+clockMatch[2] : "A confirmar";
  const when=absolute||{iso:"",day:dayFromValue,time:formattedClock};
  const id = String(pick(record,"id","jogo_id","match_id")||[date,home,away,index].join(":"));
  const rawStatus=pick(record,"status","situacao","state","match_status");
  const status=typeof rawStatus==="string"?rawStatus:String(pick(rawStatus,"nome","name","slug")||"");
  const score=pick(record,"placar","score","resultado","resultado_final","final_score");
  const homeScore=pick(record,"placar_mandante","placar_casa","home_score","score_home",
    "gols_mandante","gols_casa","homeScore","homeGoals","golsMandante") ??
    pick(score,"mandante","casa","home","home_score","homeScore","gols_casa") ??
    pick(homeObj,"gols","score","placar");
  const awayScore=pick(record,"placar_visitante","placar_fora","away_score","score_away",
    "gols_visitante","gols_fora","awayScore","awayGoals","golsVisitante") ??
    pick(score,"visitante","fora","away","away_score","awayScore","gols_fora") ??
    pick(awayObj,"gols","score","placar");
  // Never publish an inferred result: both FTWB's final status AND numeric
  // scores for both sides must be present. A live score is not final.
  const finalScore=isFinishedFootballStatus(status)
    ?matchFinalScore(homeScore,awayScore,score):null;
  const scoreLabel=finalScore?.label||"";
  const player = pick(record,"jogador_destaque","jogador","featured_player");
  const playerPhoto = teamLogo({image:pick(player,"foto","imagem","image","photo")});
  return {id,home,away,homeId:"",awayId:"",homeBadge:ftwbTeamCrest(record,homeObj,"home"),awayBadge:ftwbTeamCrest(record,awayObj,"away"),
    league,leagueId:simplify(league),...when,broadcasts:extractFtwbBroadcasts(record),
    playerPhoto,playerName:playerPhoto ? teamName(player) : "",status,scoreLabel};
}
/** Select the headline competitions for Brazilian viewers, never youth or simulated games. */
function basketballPriority(m:FootballMatch):number{
  const league=simplify(m.league),teams=simplify(m.home+" "+m.away);
  if(/\b(?:u\d{2}|sub \d{2}|under \d{2}|juvenil|junior|juniors|reserva|reserves|simulado|simulated|esports|e basketball|virtual|summer league|g league|gleague)\b/.test(league))return -1;
  if(/\b(?:brasil|brazil|selecao brasileira)\b/.test(teams)&&/\b(?:fiba|mundial|world cup|eliminatorias|qualifiers|olimpiadas|olympic|americup|copa america|amistoso|basquete)\b/.test(league))return 0;
  if(/\bnba\b/.test(league)||(/\b(?:basquete|basketball)\b/.test(league)&&/\b(?:lakers|celtics|knicks|warriors|nuggets|cavaliers|timberwolves|thunder|clippers|grizzlies|mavericks|76ers|pacers|pelicans|trail blazers|sacramento kings|phoenix suns|orlando magic|miami heat|chicago bulls|brooklyn nets|toronto raptors|milwaukee bucks|atlanta hawks|charlotte hornets|detroit pistons|houston rockets|utah jazz|washington wizards|san antonio spurs)\b/.test(teams)))return 1;
  if(/\b(?:nbb|novo basquete brasil|lbf|liga de basquete feminino|copa super 8)\b/.test(league))return 2;
  if(/\b(?:wnba|euroliga|euroleague|basketball champions league|bcl americas)\b/.test(league))return 3;
  if(/\b(?:fiba|mundial|world cup|olimpiadas|olympic|americup|eurobasket|eurocup|ncaa|liga acb|copa intercontinental)\b/.test(league))return 4;
  return -1;
}
async function fillBasketballBroadcasts(matches:FootballMatch[],date:string,forceRefresh:boolean){
  const missing=matches.filter(m=>!cleanVerifiedBroadcasts(m.broadcasts).length);
  // Dated official NBB schedule; exact team identity, date and time only.
  const officialDate="2026-12-12";
  const identity=(s:string)=>simplify(s);
  const verified=[
    {time:"16:00",home:["sao jose","sao jose basketball","sao jose basquete","farma conde sao jose"],away:["flamengo","clube de regatas do flamengo"],channels:["XSPORTS","Flamengo TV"]},
    {time:"20:00",home:["mogi basquete","mogi","mogi das cruzes"],away:["botafogo","botafogo de futebol e regatas"],channels:["NBB (YouTube)","Botafogo TV"]}
  ];
  // https://lnb.com.br/noticias/onde-assistir-ao-nbb-caixa-2026-27-agenda-de-transmissoes-da-semana-7/
  if(date===officialDate)for(const m of missing){
    if(!/\bnbb\b/.test(identity(m.league)))continue;
    const h=identity(m.home),a=identity(m.away);
    const entry=verified.find(v=>v.time===m.time&&((v.home.includes(h)&&v.away.includes(a))||(v.away.includes(h)&&v.home.includes(a))));
    if(entry)m.broadcasts=[...entry.channels];
  }
  const unresolved=missing.filter(m=>!m.broadcasts?.length);
  if(!unresolved.length)return;
  const authorization=getRequest()?.headers.get("authorization")||"";
  const apikey=process.env.SUPABASE_PUBLISHABLE_KEY||"";
  if(!authorization.startsWith("Bearer ")||!apikey)return;
  const batches:FootballMatch[][]=[];
  for(let i=0;i<unresolved.length;i+=4)batches.push(unresolved.slice(i,i+4));
  await Promise.allSettled(batches.map(async batch=>{
    const response=await fetch("https://streammonitor-football-broadcast.victorsampaio133.workers.dev/basketball-broadcasts",{
      method:"POST",headers:{authorization,apikey,"content-type":"application/json"},
      body:JSON.stringify({forceRefresh,matches:batch.map(m=>({id:m.id,home:m.home,away:m.away,league:m.league,date,time:m.time}))}),
      cache:"no-store",signal:AbortSignal.timeout(20000)
    });
    if(!response.ok)return;
    const payload=await response.json() as {results?:Array<{id:string;channels:unknown;verified:boolean}>};
    if(!Array.isArray(payload.results))return;
    for(const m of batch){
      const found=payload.results.find(x=>x.id===m.id&&x.verified===true);
      if(found)m.broadcasts=cleanVerifiedBroadcasts(found.channels).filter(ch=>!/(?:https?:\/\/|www\.|m3u8|\.mpd\b)/i.test(ch));
    }
  }));
}

/** Server-side: the FTWB key never reaches the browser or git. */
export const getVitrineFootballMatches = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({
    date: dateSchema,
    leagues: z.array(z.string().max(70)).max(16).optional(),
    refreshTransmissions: z.boolean().optional(),
    sport: z.enum(["football","basketball","ufc"]).optional().default("football"),
    ufcPreview: z.boolean().optional().default(false),
  }).parse(input))
  .handler(async ({data, context}) => {
    await requirePaidFeature(context);
    if(data.ufcPreview&&data.sport!=="ufc")throw Error("Modalidade inválida.");
    const localDay=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Fortaleza",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
    const basketTomorrow=data.sport==="basketball"&&data.date!==localDay;
    if(basketTomorrow)await requireFootballAdmin(context);
    const bearer=getRequest()?.headers.get("authorization")||"";
    const publicKey=process.env.SUPABASE_PUBLISHABLE_KEY||"";
    return loadVitrineSportMatches({...data,ufcPreview:data.sport==="ufc",basketTomorrow},{fixtureHeaders:bearer.startsWith("Bearer ")&&publicKey?{authorization:bearer,apikey:publicKey}:null});
  });

/** Shared fixture loader: the panel (user session) and the WhatsApp art renderer (signed token). */
async function loadVitrineSportMatches(data:{date:string;leagues?:string[];refreshTransmissions?:boolean;sport:"football"|"basketball"|"ufc";ufcPreview?:boolean;basketTomorrow?:boolean},auth:{fixtureHeaders:Record<string,string>|null}){
    // Separate providers by sport; never mix fixture lists or research broadcasters.
    const dayInFortaleza=(delta=0)=>new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Fortaleza",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(Date.now()+delta*86400000));
    if(data.sport==="basketball"&&data.date!==dayInFortaleza()&&!(data.basketTomorrow&&data.date===dayInFortaleza(1)))throw new Error("Os eventos desta modalidade estão disponíveis para hoje.");
    if(data.sport==="ufc"&&data.ufcPreview){
      if(data.date!==currentUfcSaturday())throw Error("A agenda UFC está disponível somente para o sábado da semana atual.");
    }else if(![dayInFortaleza(),dayInFortaleza(1)].includes(data.date))throw new Error("A nova API disponibiliza apenas jogos de hoje e amanhã.");
    type SportFeed={matches?:FootballMatch[];source?:string;sport?:string;queriedDate?:string;checkedAt?:string;providerRecords?:number;excludedRecords?:number;providerFields?:string[]};
    let feed:SportFeed;
    if(data.sport==="basketball"){
      const tomorrowPreview=data.basketTomorrow===true&&data.date===dayInFortaleza(1);
      // Complementary NBA schedule for admin preview only. ESPN dates use US calendar days.
      const nbaPreview=async():Promise<SportFeed>=>{
        const previous=new Date(data.date+"T12:00:00Z");previous.setUTCDate(previous.getUTCDate()-1);
        const dates=[previous.toISOString().slice(0,10),data.date];
        const results=await Promise.allSettled(dates.map(async date=>{
          const url=new URL("https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard");
          url.searchParams.set("dates",date.replace(/-/g,""));
          const res=await fetch(url,{headers:{Accept:"application/json"},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000)});
          if(!res.ok)throw Error("nba_preview_http");
          const body=await res.json() as {events?:{id?:string;date?:string;status?:{type?:{state?:string;name?:string}};competitions?:{competitors?:{homeAway?:string;team?:{id?:string;displayName?:string}}[]}[]}[]};
          if(!Array.isArray(body.events))throw Error("nba_preview_shape");
          const list:FootballMatch[]=[];
          for(const event of body.events.slice(0,100)){
            const when=kickoff(event.date),status=event.status?.type;
            if(when.day!==data.date||status?.state!=="pre"||!event.id)continue;
            const competitors=event.competitions?.[0]?.competitors??[];
            const home=competitors.find(x=>x.homeAway==="home")?.team,away=competitors.find(x=>x.homeAway==="away")?.team;
            if(!home?.displayName||!away?.displayName)continue;
            list.push({id:"espn-nba:"+event.id,home:home.displayName,away:away.displayName,homeId:String(home.id||""),awayId:String(away.id||""),homeBadge:basketballTeamBadge(home.displayName,"NBA"),awayBadge:basketballTeamBadge(away.displayName,"NBA"),league:"NBA",...when,status:"scheduled",broadcasts:[]});
          }
          return list;
        }));
        if(results.every(r=>r.status==="rejected"))throw Error("nba_preview_unavailable");
        const matches=[...new Map(results.flatMap(r=>r.status==="fulfilled"?r.value:[]).map(m=>[m.id,m])).values()];
        return {matches,source:"ESPN",sport:"basketball",queriedDate:data.date,checkedAt:new Date().toISOString(),providerRecords:matches.length,excludedRecords:0};
      };
      // FTWB is used only for basketball. Keep the existing secret server-side.
      const key=process.env.FTWB_API_KEY;
      if(!key)throw Error("Não foi possível consultar os eventos de basquete. Contate o suporte.");
      try{
        const url=new URL(FOOTBALL_API_URL);
        // Exact daily basketball endpoint supplied by the provider.
        url.searchParams.set("esporte","basquete");
        if(tomorrowPreview)url.searchParams.set("data",data.date);
        const response=await fetch(url,{headers:{"x-api-key":key,Accept:"application/json"},redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(15000)});
        if(!response.ok)throw Error("HTTP "+response.status);
        const payload:unknown=await response.json();
        const list=Array.isArray(payload)?payload:pick(payload,"jogos","data","results","partidas","events","matches","basquete");
        const items=Array.isArray(list)?list:pick(list,"jogos","matches","data","partidas","events","basquete");
        if(!Array.isArray(items)||items.length>1000)throw Error("invalid_list");
        const matches:FootballMatch[]=[];
        let excludedRecords=0;
        for(const [index,row] of items.entries()){
          // Never assign tomorrow to undated records from the daily provider.
          const m=apiFixture(row,index,tomorrowPreview?"":data.date);
          if(!m){excludedRecords++;continue;}
          const sport=simplify(teamName(pick(row,"esporte","sport","modalidade","categoria")));
          const league=simplify(m.league);
          const teams=simplify(m.home+" "+m.away);
          const evidence=sport+" "+league;
          const invalid=/\b(?:futebol|football|soccer|futbol|futsal|libertadores|brasileirao|uefa|fifa)\b/.test(evidence);
          const confirmed=/\b(?:basquete|basketball|basket|baloncesto|nba|wnba|fiba|nbb|ncaa|euroleague|eurocup|g league|liga acb|bcl|lbf)\b/.test(evidence)||
            /\b(?:lakers|celtics|knicks|warriors|nuggets|cavaliers|timberwolves|thunder|clippers|grizzlies|mavericks|76ers|pacers|pelicans|trail blazers|sacramento kings|phoenix suns|orlando magic|miami heat|chicago bulls|brooklyn nets|toronto raptors|milwaukee bucks|atlanta hawks|charlotte hornets|detroit pistons|houston rockets|utah jazz|washington wizards|san antonio spurs)\b/.test(teams);
          if(invalid||!confirmed||m.day!==data.date){excludedRecords++;continue;}
          const homeNba=basketballTeamBadge(m.home,m.league),awayNba=basketballTeamBadge(m.away,m.league);
          matches.push({...m,homeBadge:homeNba||m.homeBadge,awayBadge:awayNba||m.awayBadge,homeBadgeFallback:homeNba&&m.homeBadge!==homeNba?m.homeBadge:undefined,awayBadgeFallback:awayNba&&m.awayBadge!==awayNba?m.awayBadge:undefined,broadcasts:cleanVerifiedBroadcasts(m.broadcasts??[]),playerPhoto:undefined,playerName:undefined});
        }
        if(items.length&&matches.length===0&&!tomorrowPreview)throw Error("no_verified_basketball");
        feed={matches,source:"FTWB",sport:"basketball",queriedDate:data.date,checkedAt:new Date().toISOString(),providerRecords:items.length,excludedRecords};
        if(tomorrowPreview&&!upcomingBasketball(matches,data.date).some(m=>basketballPriority(m)>=0)){try{const extra=await nbaPreview();if(extra.matches?.length)feed=extra;}catch{/* Keep truthful empty FTWB result. */}}
      }catch(error){
        console.warn("[sports-feed] basketball lookup failed",error instanceof Error?error.message:"unknown");
        if(tomorrowPreview){try{feed=await nbaPreview();}catch{throw Error("Não foi possível consultar a agenda de amanhã nas fontes disponíveis.");}}
        else throw Error("Não foi possível confirmar os eventos de basquete. Atualize novamente.");
      }
    }else{
    if(!auth.fixtureHeaders)throw new Error("Sessão indisponível. Entre novamente.");
    let response:Response;
    try{
      response=await fetch("https://streammonitor-football-broadcast.victorsampaio133.workers.dev/fixtures",{
        method:"POST",headers:{...auth.fixtureHeaders,"content-type":"application/json"},
        body:JSON.stringify({date:data.date,sport:data.sport}),cache:"no-store",signal:AbortSignal.timeout(22000)
      });
    }catch{throw new Error("Não foi possível consultar os eventos agora. Tente atualizar novamente.");}
    if(!response.ok){
      const payload=await response.json().catch(()=>null);
      const message=payload?.error==="not_configured"?"credencial não configurada":payload?.error==="unsupported_feed_shape"?"formato de dados não reconhecido":payload?.error==="provider_unavailable"?"fornecedor indisponível":payload?.error==="unauthorized"?"acesso não autorizado":"consulta indisponível";
      console.warn("[sports-feed] Consulta indisponível", {sport:data.sport,status:response.status,reason:message});
      throw new Error("Não foi possível consultar os eventos agora. Tente atualizar novamente.");
    }
    feed=await response.json() as SportFeed;
    }
    if(!(feed.source===(data.sport==="basketball"?"FTWB":"TROPA")||data.sport==="basketball"&&data.basketTomorrow===true&&feed.source==="ESPN")||feed.sport!==data.sport||feed.queriedDate!==data.date||!Array.isArray(feed.matches)||!Number.isInteger(feed.providerRecords)||
      feed.matches.length+(data.sport!=="football"?Number(feed.excludedRecords??0):0)!==feed.providerRecords||
      feed.matches.some(m=>!m||typeof m.home!=="string"||typeof m.away!=="string"||!m.home||(data.sport!=="ufc"&&!m.away)||m.day!==data.date||typeof m.league!=="string"||typeof m.time!=="string"||!Array.isArray(m.broadcasts)))
      throw new Error("A consulta retornou dados incompletos. Tente atualizar os eventos novamente.");
    const unique=new Map<string,FootballMatch>();
    for(const m of feed.matches){
      const match={...m,broadcasts:cleanVerifiedBroadcasts(m.broadcasts)};
      if(data.sport==="basketball"){
        const confirmed=verifiedBasketballChannels(m.home,m.away,m.league,data.date);
        if(confirmed.length)match.broadcasts=cleanVerifiedBroadcasts([...confirmed,...match.broadcasts]);
      }
      if(data.sport==="ufc"){
        const verified=verifiedUfcCardSchedule(data.date,m.league,m.home,m.away);
        if(verified){match.cardStartTime=verified.cardStartTime;match.broadcasts=cleanVerifiedBroadcasts(verified.broadcasts);}
      }
      // Explicit, club/competition-scoped override for the supplied incorrect Vila Nova crest.
      // Source: Vila Nova FC's brand manual, mirrored at Wikimedia Commons.
      if(data.sport==="football"&&/brasileir|serie b|goiano|copa do brasil/i.test(m.league.normalize("NFD").replace(/[\u0300-\u036f]/g,""))){
        const vilaNova="https://upload.wikimedia.org/wikipedia/commons/c/c3/Vila_Nova_Logo_Oficial.svg";
        const isVilaNova=(name:string)=>/^(?:vilanova|vilanovafc|vilanovago|vilanovafcgo)$/.test(simplify(name).replace(/[^a-z0-9]/g,""));
        if(isVilaNova(m.home))match.homeBadge=vilaNova;
        if(isVilaNova(m.away))match.awayBadge=vilaNova;
      }
      const id=[simplify(m.home),simplify(m.away),m.day].join("|");
      const previous=unique.get(id);
      unique.set(id,previous?preferFootballFixture(previous,match):match);
    }
    // Club-confirmed headline games the provider left out (e.g. Palmeiras x Toluca, 09/12).
    if(data.sport==="football"){
      const sameTeams=(a:string,b:string)=>[simplify(a),simplify(b)].sort().join("|");
      const present=new Set([...unique.values()].map(m=>sameTeams(m.home,m.away)));
      for(const extra of verifiedFootballExtraFixtures(data.date))
        if(!present.has(sameTeams(extra.home,extra.away)))unique.set(extra.id,extra);
    }
    const allMatches=[...unique.values()];
    const matches=data.sport==="basketball"?upcomingBasketball(allMatches,data.date).filter(m=>basketballPriority(m)>=0)
      .sort((a,b)=>basketballPriority(a)-basketballPriority(b)||a.time.localeCompare(b.time)).slice(0,12)
      :data.sport==="ufc"?allMatches:allMatches.sort((a,b)=>a.time.localeCompare(b.time));
    if(data.sport==="basketball"){
      await fillBasketballBroadcasts(matches,data.date,data.refreshTransmissions===true);
      matches.sort((a,b)=>basketballPriority(a)-basketballPriority(b)||a.time.localeCompare(b.time));
    }
    const {signFootballCrestUrl}=await import("@/lib/vitrine-football-crest-proof.server");
    const crestProofs:Record<string,string>={};
    const proofKey=process.env.FOOTBALL_CREST_PROOF_SECRET||process.env.FTWB_API_KEY||"";
    for(const match of matches)for(const url of [match.homeBadge,match.awayBadge,match.homeBadgeFallback,match.awayBadgeFallback]){
      if(typeof url!=="string"||!url.startsWith("https://")||crestProofs[url])continue;
      const proof=signFootballCrestUrl(url,data.date,proofKey);
      if(proof)crestProofs[url]=proof;
    }
    return {matches,crestProofs,leagues:footballLeagueOptions,source:feed.source as "FTWB"|"TROPA"|"ESPN",sport:data.sport,partial:false,sourcesSucceeded:1,
      queriedDate:data.date,checkedAt:feed.checkedAt||new Date().toISOString(),timeZone:"America/Fortaleza",
      fixtureCount:matches.length,providerRecords:feed.providerRecords!,excludedRecords:feed.excludedRecords??0,providerFields:feed.providerFields??[],
      withoutBroadcast:matches.filter(m=>!m.broadcasts?.length).length,
      missingBadges:matches.filter(m=>!m.homeBadge||!m.awayBadge).length,
      missingKickoff:matches.filter(m=>!/^\d{2}:\d{2}$/.test(m.time)).length};
}

/** Resolve only known public image hosts. Do not turn the feature into a URL proxy. */
function playerImageUrl(raw:unknown):string{
 if(typeof raw!=="string"||!raw.trim())return "";
 try{
  const u=new URL(raw,"https://sportscore.com");
  if(u.protocol!=="https:"||u.username||u.password||u.port)return "";
  const host=u.hostname.toLowerCase();
  if(["www.thesportsdb.com","thesportsdb.com","r2.thesportsdb.com"].includes(host)&&/^\/images\/media\/player\/(?:cutout|render)\/[a-z0-9_./-]+\.(?:png|webp)$/i.test(u.pathname))return u.href;
  if(host==="img.thesports.com"&&/^\/(?:football\/)?(?:player|players)\/[a-z0-9_./-]+\.(?:png|jpe?g|webp)$/i.test(u.pathname))return u.href;
  if((host==="sportscore.com"||host==="www.sportscore.com")&&/^\/(?:media|static|images|uploads|assets)\/[a-z0-9_./-]+\.(?:png|jpe?g|webp)$/i.test(u.pathname))return u.href;
  if(host==="media.api-sports.io"&&/^\/football\/players\/\d+\.png$/i.test(u.pathname))return u.href;
  if(host==="a.espncdn.com"&&/^\/i\/headshots\/soccer\/players\/full\/\d+\.png$/i.test(u.pathname))return u.href;
  return "";
 }catch{return "";}
}
function playerTeam(p:RemotePlayer){return teamName(p.team)||teamName(p.club)||p.team_name||"";}
/** Player images from other providers may require permission for commercial use. */
export const getVitrineFootballPlayers = createServerFn({ method: "POST" })
 .middleware([requireSupabaseAuth])
 .inputValidator((input:unknown)=>z.object({query:z.string().trim().min(2).max(70),team:z.string().trim().max(100).optional(),cutoutOnly:z.boolean().optional()}).parse(input))
 .handler(async({data,context})=>{
  await requireFootballAdmin(context);
  if(data.cutoutOnly){
   try{
    const key=process.env.THESPORTSDB_API_KEY||"123";
    const url="https://www.thesportsdb.com/api/v1/json/"+encodeURIComponent(key)+"/searchplayers.php?p="+encodeURIComponent(data.query);
    const response=await fetch(url,{signal:AbortSignal.timeout(10000),headers:{Accept:"application/json"},redirect:"error"});
    if(!response.ok)return {players:[] as FootballPlayer[],source:"TheSportsDB",rightsVerificationRequired:true};
    const json=await response.json() as {player?:Array<{idPlayer?:string;strPlayer?:string;strTeam?:string;strSport?:string;strPosition?:string;strCutout?:string}>};
    const wanted=simplify(data.team||"");const results:FootballPlayer[]=[];
    for(const p of json.player||[]){const actual=simplify(p.strTeam||""),image=playerImageUrl(p.strCutout);if(!p.strPlayer||!image||p.strSport!=="Soccer"||!actual||wanted&&!(actual===wanted||actual.includes(wanted)||wanted.includes(actual)))continue;results.push({id:p.idPlayer||image,name:p.strPlayer,position:p.strPosition||"",image,team:p.strTeam,creativeCommons:false,portraitType:"cutout"});}
    return {players:results.slice(0,10),source:"TheSportsDB",rightsVerificationRequired:true};
   }catch{return {players:[] as FootballPlayer[],source:"TheSportsDB",rightsVerificationRequired:true};}
  }
  const q=new URLSearchParams({q:data.query,sport:"football",limit:"20"});
  const remote=await getJson<{players?:RemotePlayer[]}>(`/search/?${q}`);
  const wanted=simplify(data.team||"");
  const unique=new Map<string,FootballPlayer>();
  for(const x of remote.players||[]){
   if(!x.name)continue;
   const image=[x.photo,x.photo_url,x.image,x.image_url,x.logo].map(playerImageUrl).find(Boolean)||"";
   if(!image)continue;
   const team=playerTeam(x);
   const actual=simplify(team);
   if(wanted&&actual&&!(wanted===actual||actual.includes(wanted)||wanted.includes(actual)))continue;
   const player:FootballPlayer={id:x.slug||x.url||image,name:x.name,position:typeof x.position==="string"?x.position:"",image,team,creativeCommons:false};
   if(!unique.has(image))unique.set(image,player);
  }
  const players=[...unique.values()].sort((a,b)=>Number(!!b.team)-Number(!!a.team)||Number(simplify(b.name)===simplify(data.query))-Number(simplify(a.name)===simplify(data.query))).slice(0,12);
  return {players,source:"SportScore",rightsVerificationRequired:true};
 });
/** Only an authenticated admin may download an explicitly authorized photo. */
export const getVitrineFootballImage=createServerFn({method:"POST"})
 .middleware([requireSupabaseAuth])
 .inputValidator((input:unknown)=>z.object({url:z.string().url().max(2048),rightsConfirmed:z.literal(true)}).parse(input))
 .handler(async({data,context})=>{
  await requireFootballAdmin(context);
  try{
   let url=playerImageUrl(data.url);
   if(!url)return {dataUrl:"",error:"A fonte não forneceu uma foto válida do jogador."};
   let res:Response|null=null;
   for(let i=0;i<=2;i++){
    res=await fetch(url,{redirect:"manual",signal:AbortSignal.timeout(12000),headers:{Accept:"image/png,image/jpeg,image/webp","User-Agent":"StreamMonitor/1.0",Referer:"https://sportscore.com/"}});
    if(res.status>=300&&res.status<400){
     const location=res.headers.get("location");
     await res.body?.cancel();
     url=location?playerImageUrl(new URL(location,url).href):"";
     if(!url)return {dataUrl:"",error:"O provedor redirecionou a foto para uma origem não autorizada."};
     res=null;continue;
    }break;
   }
   if(!res?.ok)return {dataUrl:"",error:"Foto indisponível no provedor"+(res?" (HTTP "+res.status+")":"")+". Selecione outra ou envie um arquivo."};
   const limit=5*1024*1024;
   if(Number(res.headers.get("content-length")||0)>limit)return {dataUrl:"",error:"Foto acima de 5 MB."};
   const reader=res.body?.getReader();if(!reader)return {dataUrl:"",error:"O provedor retornou uma imagem vazia."};
   const chunks:Uint8Array[]=[];let length=0;
   try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>limit){await reader.cancel();return {dataUrl:"",error:"Foto acima de 5 MB."};}chunks.push(value);}}finally{reader.releaseLock();}
   const bytes=Buffer.concat(chunks.map(c=>Buffer.from(c)),length);
   const type=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?"image/png":bytes[0]===255&&bytes[1]===216&&bytes[2]===255?"image/jpeg":bytes.toString("ascii",0,4)==="RIFF"&&bytes.toString("ascii",8,12)==="WEBP"?"image/webp":"";
   if(!type)return {dataUrl:"",error:"O endereço não retornou uma foto PNG, JPEG ou WebP."};
   return {dataUrl:`data:${type};base64,${bytes.toString("base64")}`,error:""};
  }catch{return {dataUrl:"",error:"Não foi possível baixar a foto do provedor. Tente outra foto ou envie um arquivo autorizado."};}
 });

/** Admin-only suggestions for real players with available cutouts. Never assume photo rights or match participation. */
const spotlightRosterCache=new Map<string,{at:number;players:FootballPlayer[]}>();
export const getVitrineSpotlightRoster=createServerFn({method:"POST"})
 .middleware([requireSupabaseAuth])
 .inputValidator((input:unknown)=>z.object({teams:z.array(z.string().trim().min(2).max(100)).max(12)}).parse(input))
 .handler(async({data,context})=>{
  await requireFootballAdmin(context);
  // Without a paid key the public test key answers with ~10 players per club (alphabetical).
  const premium=Boolean(process.env.THESPORTSDB_API_KEY);
  const key=process.env.THESPORTSDB_API_KEY||"123";
  const result:Record<string,FootballPlayer[]>={};
  async function lookup(path:string){const res=await fetch("https://www.thesportsdb.com/api/v1/json/"+encodeURIComponent(key!)+"/"+path,{redirect:"error",signal:AbortSignal.timeout(8000),headers:{Accept:"application/json"}});if(!res.ok)throw Error("Fonte indisponível");return res.json() as Promise<any>;}
  const canonical=(v:string)=>simplify(v).replace(/\b(?:fc|ec|sc|cf|ac|football club|futebol clube)\b/g,"").replace(/\s+/g," ").trim();
  const teams=[...new Set(data.teams)];
  for(let i=0;i<teams.length;i+=3)await Promise.all(teams.slice(i,i+3).map(async team=>{
   const name=canonical(team),saved=spotlightRosterCache.get(name);
   if(saved&&Date.now()-saved.at<6*3600000){result[team]=saved.players;return;}
   try{
    const search=await lookup("searchteams.php?t="+encodeURIComponent(team));
    const soccer=(Array.isArray(search.teams)?search.teams:[]).filter((t:any)=>t.strSport==="Soccer");
    let found=soccer.filter((t:any)=>[t.strTeam,t.strTeamAlternate,t.strTeamShort].some(v=>typeof v==="string"&&canonical(v)===name));
    // Provider names are often shorter ("Inter" vs "Inter Milan"): accept a single partial match.
    if(!found.length){const partial=soccer.filter((t:any)=>[t.strTeam,t.strTeamAlternate].some(v=>typeof v==="string"&&v.trim()&&(canonical(v).includes(name)||name.includes(canonical(v)))));if(partial.length===1)found=partial;}
    if(found.length!==1||!/^\d+$/.test(String(found[0].idTeam)))return;
    const roster=await lookup("lookup_all_players.php?id="+found[0].idTeam);
    const players:FootballPlayer[]=(Array.isArray(roster.player)?roster.player:[]).flatMap((p:any)=>{
      const image=playerImageUrl(p.strCutout);if(!image||!p.strPlayer||canonical(p.strTeam||"")!==canonical(found[0].strTeam))return [];
      return [{id:String(p.idPlayer||image),name:String(p.strPlayer),position:String(p.strPosition||""),image,team:String(p.strTeam),creativeCommons:false,portraitType:"cutout" as const}];
    }).filter((p:FootballPlayer)=>!/manager|coach|goalkeeper/i.test(p.position)).sort((a:FootballPlayer,b:FootballPlayer)=>Number(/forward|striker|winger|attacker/i.test(b.position))-Number(/forward|striker|winger|attacker/i.test(a.position))).slice(0,6);
    result[team]=players;if(spotlightRosterCache.size>120)spotlightRosterCache.delete(spotlightRosterCache.keys().next().value!);spotlightRosterCache.set(name,{at:Date.now(),players});
   }catch{result[team]=[];}
  }));
  return {configured:true,premium,players:result};
 });

/** Admin-only: one TheSportsDB cutout as a data URL, so the canvas can export it (no CORS taint). */
export const getVitrineSpotlightCutout=createServerFn({method:"POST"})
 .middleware([requireSupabaseAuth])
 .inputValidator((input:unknown)=>z.object({url:z.string().url().max(400)}).parse(input))
 .handler(async({data,context})=>{
  await requireFootballAdmin(context);
  const url=playerImageUrl(data.url);
  if(!url||!/thesportsdb\.com$/i.test(new URL(url).hostname))throw new Error("Imagem não permitida.");
  const res=await fetch(url,{redirect:"error",signal:AbortSignal.timeout(12000)});
  const type=(res.headers.get("content-type")||"").split(";")[0];
  if(!res.ok||!/^image\/(png|webp)$/.test(type))throw new Error("Imagem indisponível.");
  const buf=new Uint8Array(await res.arrayBuffer());
  if(buf.byteLength>4_000_000)throw new Error("Imagem muito grande.");
  let bin="";for(let i=0;i<buf.length;i+=0x8000)bin+=String.fromCharCode(...buf.subarray(i,i+0x8000));
  return {dataUrl:`data:${type};base64,${btoa(bin)}`};
 });

/**
 * Data for one automatic WhatsApp art (render page). Only a valid, unexpired
 * token signed by the WhatsApp worker unlocks it; the token names the owner,
 * sport, theme and day, so nothing here is chosen by the browser.
 */
export const getWhatsappArtBundle = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ token: z.string().min(20).max(1200) }).parse(input))
  .handler(async ({ data }) => {
    const { verifyArtToken } = await import("@/lib/whatsapp-art-token.server");
    const p = await verifyArtToken(data.token);
    if (!p) throw new Error("invalid_token");
    const { resolveCinematicBannerBrand } = await import("@/lib/vitrine-cinematic.functions");
    const { inlineVettedImages, isAllowedPosterImageUrl } = await import("@/lib/vitrine-football-export.functions");
    const [brandResult, feed] = await Promise.all([
      resolveCinematicBannerBrand(p.o),
      loadVitrineSportMatches({ date: p.d, sport: p.s, ufcPreview: p.s === "ufc" }, { fixtureHeaders: { "x-wa-auth": data.token } }),
    ]);
    const brand = brandResult.brands[0];
    // Two artworks at most per sport: football arena holds 8, the others 3.
    const { pickFixturesForArt } = await import("@/lib/whatsapp-art-rank");
    const matches = p.s === "football" ? pickFixturesForArt(feed.matches, p.th.startsWith("gold-") ? 12 : 16) : p.s === "ufc" ? availableUfcBouts(feed.matches,currentUfcSaturday()).slice(0,8) : feed.matches.slice(0, 6);
    const crestUrls = [...new Set(matches.flatMap((m) =>
      [m.homeBadge, m.awayBadge, m.homeBadgeFallback, m.awayBadgeFallback]))]
      .filter((u): u is string => typeof u === "string" && u.startsWith("https://"));
    const logoUrl = /^https:\/\//i.test(brand.logo_url) && isAllowedPosterImageUrl(brand.logo_url) ? brand.logo_url : "";
    const images = await inlineVettedImages(logoUrl ? [...crestUrls, logoUrl] : crestUrls, p.d, feed.crestProofs);
    const logo = logoUrl ? images[logoUrl] ?? "" : "";
    if (logoUrl) delete images[logoUrl];
    return {
      sport: p.s, theme: p.th, day: p.d,
      brand: { name: brand.name, whatsapp: brand.whatsapp, color: brand.color, logo,
        logoUrl: /^https:\/\//i.test(brand.logo_url) ? brand.logo_url : "" },
      matches, images,
      // Light list of every fixture of the day, for checking what the provider sent.
      allFixtures: feed.matches.map((m) => ({ home: m.home, away: m.away, league: m.league, time: m.time })),
      providerRecords: feed.providerRecords,
    };
  });
