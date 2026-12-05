/** NBA team identities and crest URLs verified against the ESPN teams directory:
 * https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams?limit=100
 * Exact aliases only, restricted to the NBA. No football or other-league guesses.
 */
const clubs=[
 ["atl","Atlanta Hawks","Hawks","Atlanta"],
 ["bos","Boston Celtics","Celtics","Boston"],
 ["bkn","Brooklyn Nets","Nets","Brooklyn","BRK"],
 ["cha","Charlotte Hornets","Hornets","Charlotte"],
 ["chi","Chicago Bulls","Bulls","Chicago"],
 ["cle","Cleveland Cavaliers","Cavaliers","Cleveland","Cavs"],
 ["dal","Dallas Mavericks","Mavericks","Dallas","Mavs"],
 ["den","Denver Nuggets","Nuggets","Denver"],
 ["det","Detroit Pistons","Pistons","Detroit"],
 ["gs","Golden State Warriors","Warriors","Golden State","GSW","G S Warriors"],
 ["hou","Houston Rockets","Rockets","Houston"],
 ["ind","Indiana Pacers","Pacers","Indiana"],
 ["lac","LA Clippers","Los Angeles Clippers","Clippers","L A Clippers"],
 ["lal","Los Angeles Lakers","LA Lakers","Lakers","L A Lakers"],
 ["mem","Memphis Grizzlies","Grizzlies","Memphis"],
 ["mia","Miami Heat","Heat","Miami"],
 ["mil","Milwaukee Bucks","Bucks","Milwaukee"],
 ["min","Minnesota Timberwolves","Timberwolves","Minnesota","Wolves"],
 ["no","New Orleans Pelicans","Pelicans","New Orleans","NOP","NO Pelicans"],
 ["ny","New York Knicks","Knicks","New York","NYK","NY Knicks"],
 ["okc","Oklahoma City Thunder","Thunder","Oklahoma City"],
 ["orl","Orlando Magic","Magic","Orlando"],
 ["phi","Philadelphia 76ers","76ers","Philadelphia","Sixers"],
 ["phx","Phoenix Suns","Suns","Phoenix","PHO"],
 ["por","Portland Trail Blazers","Trail Blazers","Blazers","Portland"],
 ["sac","Sacramento Kings","Kings","Sacramento"],
 ["sa","San Antonio Spurs","Spurs","San Antonio","SAS","SA Spurs"],
 ["tor","Toronto Raptors","Raptors","Toronto"],
 ["utah","Utah Jazz","Jazz","Utah","UTA"],
 ["wsh","Washington Wizards","Wizards","Washington","WAS","WSH"],
] as const;
const normalize=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const aliases=new Map<string,string>();
for(const [code,...names] of clubs)for(const alias of [code,...names])aliases.set(normalize(alias),code);
export function nbaTeamBadge(team:string,league:string):string{
 const competition=normalize(league);
 if(!(/\bnba\b|\bnational basketball association\b/.test(competition))||/\b(?:wnba|g league|2k|esports|summer league|virtual|simulad[oa]s?|fantasy)\b/.test(competition))return "";
 const code=aliases.get(normalize(team));
 return code?"https://a.espncdn.com/i/teamlogos/nba/500/"+code+".png":"";
}
