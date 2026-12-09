import {basketballIdentity} from "./vitrine-basketball-team-badges";
// Published dated Brazil schedules, not league-wide assumptions.
// Source: https://lnb.com.br/nbb/tabela-de-jogos/ (NBB 2026/27).
// NBA Cup: https://www.nba.com/news/emirates-nba-cup-key-dates-schedule
// and https://auvaromaia.com/2026/12/05/agenda-esportiva-deste-sabado-05-12-2026-onde-assistir-na-tv-e-streaming/
// This record expires by date and never applies to another day's fixtures.
const december5=[
 ["NBB","Paulistano","Pinheiros",["NBB (YouTube)"]],
 ["NBB","Pato Basquete","Sesi Franca",["NBB (YouTube)","TV Sesi Franca Basquete"]],
 ["NBB","Minas Storm","São José Basketball",["NBB (YouTube)"]],
 ["NBA","Boston Celtics","Detroit Pistons",["Prime Video"]],
 ["NBA","Memphis Grizzlies","Portland Trail Blazers",["Prime Video"]],
] as const;
const comp=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
export function verifiedBasketballChannels(home:string,away:string,league:string,date:string):string[]{
 if(date!=="2026-12-05")return [];
 const l=comp(league);
 if(/\b(?:wnba|g league|2k|virtual|simulado|esports|sub \d+|u\d+|feminino)\b/.test(l))return [];
 for(const [kind,a,b,channels] of december5){
  if(kind==="NBA"?!/\bnba\b/.test(l):!/\b(?:nbb|novo basquete brasil|liga nacional de basquete)\b/.test(l))continue;
  const pair=[basketballIdentity(home,kind),basketballIdentity(away,kind)].sort().join("|");
  const target=[basketballIdentity(a,kind),basketballIdentity(b,kind)].sort().join("|");
  if(pair===target)return [...channels];
 }
 return [];
}
// Official UFC Brazil schedule dated 05/12/2026.
// https://www.ufc.com.br/news/ufc-arabia-saudita-2026-card-completo-horario-onde-assistir-ao-vivo
export function verifiedUfcCardSchedule(date:string,league:string,home:string,away:string){
 if(date!=="2026-12-05"||!/\bufc\b/i.test(league))return null;
 if(/preliminar/i.test(league))return {cardStartTime:"12:00",broadcasts:["Paramount+"]};
 if(/principal/i.test(league)||/adesanya/i.test(home+" "+away)&&/kopylov/i.test(home+" "+away))return {cardStartTime:"15:00",broadcasts:["Paramount+"]};
 return null;
}
/**
 * Headline games the fixture provider did not list, confirmed by the clubs.
 * Added only on their own date and only if the provider has not sent them.
 * Palmeiras x Toluca, Copa Intercontinental da FIFA 2026 (Dérbi das Américas):
 * https://palmeiras.com.br/calendario/ — 09/12/2026 14h (Brasília), Doha.
 */
const extraFootball:Record<string,{home:string;away:string;homeBadge:string;awayBadge:string;league:string;time:string;iso:string;broadcasts:string[]}[]>={
 "2026-12-09":[{home:"Palmeiras",away:"Toluca",
  homeBadge:"https://a.espncdn.com/i/teamlogos/soccer/500/2029.png",awayBadge:"https://a.espncdn.com/i/teamlogos/soccer/500/223.png",
  league:"Copa Intercontinental da FIFA · Dérbi das Américas",time:"14:00",iso:"2026-12-09T17:00:00Z",
  broadcasts:["TV Globo","SporTV","Globoplay","CazéTV"]}],
};
export function verifiedFootballExtraFixtures(date:string){
 return (extraFootball[date]??[]).map((m,i)=>({id:`verified:${date}:${i}:${comp(m.home)}-${comp(m.away)}`,homeId:"",awayId:"",day:date,status:"",...m,broadcasts:[...m.broadcasts]}));
}
