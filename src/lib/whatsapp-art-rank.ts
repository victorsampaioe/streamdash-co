/**
 * The daily WhatsApp art holds at most 16 football fixtures (2 arts). On busy
 * days the earliest kick-offs used to fill it and late headline games (e.g.
 * Palmeiras on the title run) were left out. Pick the most relevant games
 * first, then show them in kick-off order.
 */
const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function fixtureRelevance(m: { league: string; home: string; away: string }): number {
  const league = plain(m.league || "");
  const teams = plain(`${m.home} ${m.away}`);
  if (/\b(sub[- ]?\d{2}|u\d{2}|feminino|women|juvenil|reserv)/.test(league)) return 9;
  if (/brasileir(ao)?\s*(serie a|a\b)|serie a.*brasil|brasileirao$/.test(league) ||
      (/brasileir/.test(league) && !/serie [b-d]/.test(league))) return 0;
  if (/libertadores|copa do brasil|copa do mundo|world cup|selecao brasileira/.test(league)) return 0;
  if (/\b(flamengo|palmeiras|corinthians|sao paulo|santos|gremio|internacional|atletico-mg|atletico mineiro|cruzeiro|vasco|botafogo|fluminense|bahia|fortaleza)\b/.test(teams)) return 1;
  if (/champions|sul-?americana|sudamericana|mundial de clubes|club world cup/.test(league)) return 1;
  if (/premier league|la liga|laliga|serie a it|italian|bundesliga|ligue 1|liga portugal|europa league/.test(league)) return 2;
  if (/serie b|brasileir.*b\b|estadual|paulista|carioca|mineiro|gaucho/.test(league)) return 3;
  return 4;
}

export function pickFixturesForArt<T extends { league: string; home: string; away: string; time: string }>(matches: T[], limit: number): T[] {
  return matches
    .map((m, i) => ({ m, i, r: fixtureRelevance(m) }))
    .sort((a, b) => a.r - b.r || a.m.time.localeCompare(b.m.time) || a.i - b.i)
    .slice(0, limit)
    .sort((a, b) => a.m.time.localeCompare(b.m.time) || a.i - b.i)
    .map((x) => x.m);
}
