// Metadata only. The supplier credential is a Worker secret, never sent to clients.
const BASE="https://apisport.tropatech.com.br/user/ver_json.php";
const norm=s=>String(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
const obj=x=>x&&typeof x==="object"&&!Array.isArray(x);
function pick(x,...names){if(!obj(x))return undefined;const entries=Object.entries(x);for(const name of names){const found=entries.find(([k,v])=>norm(k)===norm(name)&&v!==null&&v!==undefined&&v!=="");if(found)return found[1];}}
function label(x,max=120){if(obj(x))x=pick(x,"nome","name","titulo","title","label","descricao");if(typeof x!=="string")return "";const s=x.trim().replace(/\s+/g," ");return s.length<=max&&!/https?:\/\/|<[^>]*>|(?:token|apikey|password)=/i.test(s)?s:"";}
// Read only explicitly identified team image fields, never broadcaster logos.
const imageFields=["escudo","logo","imagem","image","img","badge","crest","shield","foto","icon","icone","url","src","href","original","escudo_url","logo_url","image_url","img_url","url_escudo","url_logo","thumbnail"];
function logo(x,depth=0){
 if(depth>4)return "";
 if(Array.isArray(x)){for(const v of x.slice(0,4)){const found=logo(v,depth+1);if(found)return found;}return "";}
 if(obj(x)){for(const field of imageFields){const found=logo(pick(x,field),depth+1);if(found)return found;}return "";}
 if(typeof x!=="string")return "";
 const s=x.trim().replaceAll("&amp;","&");
 if(/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=]+$/i.test(s)&&s.length<=160000)return s;
 if(!s||s.length>2048||!(/^(?:https?:\/\/|\/\/|\/)/i.test(s)||/^(?:img|imgs|images|imagens|assets|uploads|escudos|logos|times|teams)\//i.test(s)||/\.(?:png|jpe?g|webp|gif|svg|avif)(?:\?|$)/i.test(s)))return "";
 try{
  const u=new URL(s,BASE);
  if(u.protocol==="http:")u.protocol="https:";
  if(u.protocol!=="https:"||u.username||u.password||u.port||!/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/i.test(u.hostname)||/\.(?:local|internal|lan|test|invalid|onion|localhost|example)$/i.test(u.hostname))return "";
  // Only harmless image transformation parameters may reach the browser.
  for(const [key,value] of u.searchParams){
   if(!/^(?:w|h|width|height|size|quality|q|v|ver|version|format|fm|fit|crop|dpr|s)$/i.test(key)||!/^[a-z0-9._,-]{1,35}$/i.test(value))return "";
  }
  u.hash="";
  if(/\.(?:m3u8|mpd|ts|mp4|php|html?)$/i.test(u.pathname))return "";
  return u.href;
 }catch{return "";}
}
function teamCrest(row,team,side){
 if(obj(team)){const found=logo(team);if(found)return found;}
 const aliases=side==="home"?["mandante","casa","home","home_team","homeTeam","time1","time_1","timeA","team1","teamA","equipe1","equipeA","clube1","time_casa","time_mandante","1","a"]:["visitante","fora","away","away_team","awayTeam","time2","time_2","timeB","team2","teamB","equipe2","equipeB","clube2","time_fora","time_visitante","2","b"];
 const kinds=["logo","escudo","imagem","image","img","badge","crest","shield","foto","icon","icone","logotipo"];
 for(const a of aliases)for(const k of kinds){
  for(const field of [k+"_"+a,a+"_"+k,k+"_"+a+"_url",a+"_"+k+"_url",k+"_url_"+a,"url_"+k+"_"+a]){
   const found=logo(pick(row,field));if(found)return found;
  }
 }
 for(const name of ["escudos","logos","imagens","images","badges","crests","team_logos","team_badges"]){
  const group=pick(row,name);
  if(Array.isArray(group)){const found=logo(group[side==="home"?0:1]);if(found)return found;}
  else if(obj(group)){const found=logo(pick(group,...aliases));if(found)return found;}
 }
 return "";
}
function channels(x){const out=[];const scan=(v,d=0)=>{if(d>4||out.length>=3)return;if(Array.isArray(v)){v.slice(0,30).forEach(y=>scan(y,d+1));return;}if(obj(v)){scan(pick(v,"nome","name","canal","channel","emissora","titulo","label"),d+1);return;}if(typeof v!=="string")return;for(const p of v.split(/[,;|]/)){const n=label(p,75);if(n&&!/^(?:sem transmiss[aã]o|transmiss[aã]o n[aã]o (?:informada|confirmada)|a confirmar|n\/a|null|nenhum|indispon[ií]vel)$/i.test(n)&&!out.some(z=>norm(z)===norm(n)))out.push(n);if(out.length>=3)break;}};scan(x);return out;}
// Accept a basketball fixture only with affirmative sport/competition evidence.
export function isBasketballFixture(row,league,home,away){
 const normalized=s=>String(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 const sport=normalized(label(pick(row,"modalidade","esporte","sport","sport_name","category","categoria")));
 const l=normalized(league),teams=normalized(home+" "+away);
 if(/\b(?:futebol|football|soccer|futbol|futsal)\b/.test(sport+" "+l))return false;
 if(/\b(?:copa do mundo|world cup|copa america|libertadores|brasileirao|eliminatorias|qualificacoes|nations league|uefa|fifa|amistosos internacionais)\b/.test(l)&&!/\b(?:fiba|basquete|basketball|basket)\b/.test(l))return false;
 return /\b(?:basquete|basketball|basket|baloncesto|nba|wnba|fiba|nbb|ncaa|euroleague|eurocup|gleague|g league|liga acb|bcl|lbf)\b/.test(sport+" "+l)||
 /\b(?:lakers|celtics|knicks|warriors|nuggets|cavaliers|timberwolves|thunder|clippers|grizzlies|mavericks|76ers|pacers|pelicans|trail blazers|sacramento kings|phoenix suns|orlando magic|miami heat|chicago bulls|brooklyn nets|toronto raptors|milwaukee bucks|atlanta hawks|charlotte hornets|detroit pistons|houston rockets|utah jazz|washington wizards|san antonio spurs)\b/.test(teams);
}
// UFC's provider returns one event with separate nested fight cards.
function fighterName(value){
 if(obj(value))return label(pick(value,"nome","name","nome_lutador","fighter_name","athlete_name","displayName","fullName","lutador","fighter","atleta","athlete"));
 return label(value);
}
function fightObjects(row){
 const group=pick(row,"lutadores","fighters","atletas","athletes","competitors","participantes","combatentes","confronto");
 const a=pick(row,"lutador1","lutador_1","lutador_a","lutador_vermelho","fighter1","fighter_a","fighter_red","red_corner","red","atleta1","atleta_a","nome_lutador1","nome_lutador_1","nome1","name1","time1","home")??pick(group,"lutador1","fighter1","red","home","a","1")??(Array.isArray(group)?group[0]:undefined);
 const b=pick(row,"lutador2","lutador_2","lutador_b","lutador_azul","fighter2","fighter_b","fighter_blue","blue_corner","blue","atleta2","atleta_b","nome_lutador2","nome_lutador_2","nome2","name2","time2","away")??pick(group,"lutador2","fighter2","blue","away","b","2")??(Array.isArray(group)?group[1]:undefined);
 return [a,b];
}
function fightPair(row){
 const [a,b]=fightObjects(row);
 if(fighterName(a)&&fighterName(b))return [fighterName(a),fighterName(b)];
 // Only explicit matchup text, never unrelated event metadata.
 const raw=typeof row==="string"?row:pick(row,"luta","fight","confronto","matchup","combate","titulo","title","nome","name");
 if(typeof raw==="string"){
  const pair=raw.split(/\s+(?:x|×|vs\.?|versus)\s+/i);
  if(pair.length===2&&label(pair[0])&&label(pair[1]))return pair.map(x=>label(x));
 }
 // Some suppliers use different names for two athlete objects. Accept
 // exactly two explicitly named objects, excluding unrelated metadata.
 if(obj(row)){
  const names=Object.entries(row).filter(([k,v])=>obj(v)&&/lutador|fighter|atleta|athlete|corner|competitor/i.test(k)).map(([,v])=>fighterName(v)).filter(Boolean);
  if(names.length===2)return names;
 }
 return null;
}
// Match an athlete by its own name before reading any portrait, never a
// promoter logo or an opponent's image. Accept the supplier's nested schemas.
const portraitFields=["foto","imagem","image","img","photo","portrait","headshot","cutout","render","thumbnail","foto_url","imagem_url","img_url","image_url","photo_url","url_foto","url_imagem","url_image","imagem_lutador","fighter_image","fighter_photo","profile_image","profile_photo","picture","photo_path"];
function athletePortrait(athlete,depth=0){
 if(!obj(athlete)||depth>3)return "";
 for(const key of portraitFields){
  const v=logo(pick(athlete,key));if(v)return v;
 }
 for(const key of ["lutador","fighter","atleta","athlete","perfil","profile","media","dados","data"]){
  const v=athletePortrait(pick(athlete,key),depth+1);if(v)return v;
 }
 return "";
}
function fighterPhoto(row,side){
 const pair=fightObjects(row),index=side-1;
 const athlete=pair[index];
 const direct=athletePortrait(athlete);
 if(direct)return direct;
 const names=fightPair(row);
 const wanted=norm(names?.[index]||"");
 if(wanted){
  const scan=(v,d=0)=>{
   if(d>4||!v||typeof v!=="object")return "";
   if(obj(v)&&norm(fighterName(v))===wanted){const found=athletePortrait(v);if(found)return found;}
   for(const [k,child] of Object.entries(v).slice(0,60)){
    if(/token|secret|password|stream|embed|canal|channel|logo_canal/i.test(k))continue;
    const found=scan(child,d+1);if(found)return found;
   }
   return "";
  };
  const found=scan(row);if(found)return found;
 }
 const aliases=side===1?["1","a","red","vermelho","home","lutador1","lutador_1","lutador_a","fighter1","fighter_1","fighter_a","atleta1","atleta_1","atleta_a","red_corner"]:["2","b","blue","azul","away","lutador2","lutador_2","lutador_b","fighter2","fighter_2","fighter_b","atleta2","atleta_2","atleta_b","blue_corner"];
 for(const key of portraitFields)for(const alias of aliases){
  for(const field of [key+alias,key+"_"+alias,alias+"_"+key,"url_"+key+"_"+alias,key+"_"+alias+"_url"]){
   const value=logo(pick(row,field));if(value)return value;
  }
 }
 for(const key of ["fotos_lutadores","imagens_lutadores","fighter_images","fighter_photos","photos","portraits","imagens","fotos"]){
  const group=pick(row,key);
  // Only named fighter objects/explicit side mapping, never guess array order.
  if(obj(group)){const found=logo(pick(group,...aliases));if(found)return found;}
 }
 return "";
}
function ufcPhotoSchema(row){
 const paths=[];
 const scan=(v,p,d=0)=>{
  if(d>4||paths.length>=70||!v||typeof v!=="object")return;
  for(const [k,child] of Object.entries(v).slice(0,35)){
   if(!/^[a-zA-Z0-9_ -]{1,60}$/.test(k)||/token|secret|password|stream|embed|key/i.test(k))continue;
   const name=p?p+"."+k:k;
   const type=Array.isArray(child)?"array":typeof child;
   const isImage=typeof child==="string"&&/^https?:\/\//i.test(child)&&/foto|photo|image|imagem|img|portrait|headshot|render|cutout|picture/i.test(name);
   let host="";
   if(isImage){try{host=new URL(child).hostname;}catch{}}
   paths.push({field:name,type,...(host?{imageHost:host,accepted:!!logo(child)}:{})});
   if(Array.isArray(child)){if(child.length)scan(child[0],name+"[]",d+1);}
   else if(obj(child))scan(child,name,d+1);
  }
 };
 scan(row,"");return paths;
}
function ufcVenue(row){
 const v=pick(row,"local_evento","local","venue","arena","location");
 if(obj(v))return [...new Set([label(pick(v,"nome","name","arena","venue"),100),label(pick(v,"cidade","city"),80),label(pick(v,"pais","country"),60)].filter(Boolean))].join(" · ").slice(0,220);
 return label(v,220);
}
export function expandUfcEvents(list){
 return list.flatMap(event=>{
  if(!obj(event))return [event];
  const title=label(pick(event,"evento","event","event_name","titulo","title","nome","name"));
  const groups=[["Card principal",pick(event,"card_principal","main_card","mainCard")],["Preliminares",pick(event,"preliminares","card_preliminar","prelims","preliminary_card")]];
  const fights=[];
  for(const [stage,raw] of groups){
   const rows=Array.isArray(raw)?raw:pick(raw,"lutas","fights","combates","matches","items");
   if(!Array.isArray(rows))continue;
   for(const [i,row] of rows.slice(0,40).entries()){
    const pair=fightPair(row);
    if(!pair||pair[0]===pair[1])continue;
    // Event start is not an individual bout time. Only use explicit bout time.
    const time=label(pick(row,"horario","hora","time","inicio","start_time"),35);
    const weight=label(pick(row,"categoria","peso","weight_class","division"),55);
    fights.push({...event,lutador1:pair[0],lutador2:pair[1],_fighterPhoto1:fighterPhoto(row,1),_fighterPhoto2:fighterPhoto(row,2),_ufcWeight:weight,campeonato:"UFC · "+stage+(weight?" · "+weight:""),horario:time||"A confirmar",evento:title,card_principal:undefined,preliminares:undefined,_ufcExpanded:true,_ufcOrder:fights.length});
   }
  }
  if(!fights.length)return [event];
  // If provider omits headliner from the nested array, recover only the
  // explicit matchup from the verified event title, without inventing names.
  const main=title.replace(/^UFC(?:\s+\d+| Fight Night| on ESPN)?\s*:\s*/i,"");
  const pair=fightPair(main);
  if(pair){
   const same=(full,short)=>norm(full)===norm(short)||full.trim().split(/\s+/).some(part=>norm(part)===norm(short));
   const index=fights.findIndex(f=>same(f.lutador1,pair[0])&&same(f.lutador2,pair[1])||same(f.lutador1,pair[1])&&same(f.lutador2,pair[0]));
   if(index>=0){const [main]=fights.splice(index,1);fights.unshift({...main,campeonato:"UFC · Luta principal",_ufcOrder:-1});}
   else fights.unshift({...event,lutador1:pair[0],lutador2:pair[1],_fighterPhoto1:"",_fighterPhoto2:"",campeonato:"UFC · Luta principal",horario:"A confirmar",card_principal:undefined,preliminares:undefined,_ufcExpanded:true,_ufcOrder:-1});
  }
  return fights;
 });
}
export function normalizeTropaFeed(payload,date,sport="football"){
 let list=Array.isArray(payload)?payload:pick(payload,"jogos","partidas","matches","events","data","results",sport==="ufc"?"ufc":sport==="basketball"?"basquete":"futebol",sport==="ufc"?"lutas":"nba","eventos","fights");
 if(obj(list))list=pick(list,"jogos","partidas","matches","events","data","results","eventos","lutas","fights");
 if(!Array.isArray(list)||list.length>500)throw Error("unsupported_feed_shape");
 if(sport==="ufc")list=expandUfcEvents(list);
 const matches=[];let excludedRecords=0;
 for(const [index,row] of list.entries()){
  if(!obj(row))continue;
  const teams=pick(row,"times","equipes","teams");
  const home=pick(row,"mandante","casa","home","home_team","time1","time_1","timeA","equipe1","team1","time_casa","time_mandante")??pick(teams,"home","mandante","casa","time1")??(Array.isArray(teams)?teams[0]:undefined);
  const away=pick(row,"visitante","fora","away","away_team","time2","time_2","timeB","equipe2","team2","time_fora","time_visitante")??pick(teams,"away","visitante","fora","time2")??(Array.isArray(teams)?teams[1]:undefined);
  const fighter1=pick(row,"lutador1","lutador_1","fighter1","fighter_a","red_corner","red","atleta1")??home;
  const fighter2=pick(row,"lutador2","lutador_2","fighter2","fighter_b","blue_corner","blue","atleta2")??away;
  const event=label(pick(row,"evento","event","event_name","titulo","title","nome","name"));
  const h=sport==="ufc"?(label(fighter1)||event):label(home),a=sport==="ufc"?label(fighter2):label(away);
  if(!h||(!a&&sport!=="ufc"))continue;
  const eventDate=sport==="ufc"?label(pick(row,"data_evento","event_date","eventDate"),80):"";
  const day=eventDate||label(pick(row,"data","date","data_jogo","match_date","dia"),30);
  const isoDay=/^(\d{4}-\d{2}-\d{2})(?:[T\s,]|$)/.exec(day);
  const brazilDay=/^(\d{2})\/(\d{2})\/(\d{4})(?:[T\s,]|$)/.exec(day);
  const parsedDay=isoDay?isoDay[1]:brazilDay?[brazilDay[3],brazilDay[2],brazilDay[1]].join("-"):"";
  if(sport==="ufc"&&!parsedDay)throw Error("event_date_unconfirmed");
  const explicit=parsedDay||date;
  if(explicit!==date){if(sport==="ufc")excludedRecords++;continue;}
  const clock=label(pick(row,"horario","hora","time","inicio","start_time","horario_jogo"),35)||(sport==="ufc"?eventDate.match(/(?:,\s*|\s)([0-2]\d:[0-5]\d)(?::[0-5]\d)?$/)?.[1]||"":"");
  const time=/^([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/.exec(clock);
  const suppliedLeague=label(pick(row,"campeonato","competicao","league","competition","torneio","liga"));
  if(sport==="basketball"&&!isBasketballFixture(row,suppliedLeague,h,a)){excludedRecords++;continue;}
  const discipline=label(pick(row,"modalidade","esporte","sport","sport_name","category","categoria"));
  if(sport==="ufc"){
   const evidence=[suppliedLeague,discipline,event,h].join(" ");
   if(/\b(?:futebol|football|soccer|basquete|basketball|nba|fifa|libertadores)\b/i.test(evidence)||!/\bUFC\b/i.test(evidence)){excludedRecords++;continue;}
  }
  const league=suppliedLeague||(sport==="ufc"?"UFC":sport==="basketball"?"Basquete":"Futebol");
  const status=label(pick(row,"status","situacao","state"),40);
  const score=label(pick(row,"placar","score","resultado"),20);
  const homeBadge=sport==="ufc"?(logo(row._fighterPhoto1)||(!row._ufcExpanded?fighterPhoto(row,1):"")):teamCrest(row,home,"home");
  const awayBadge=sport==="ufc"?(logo(row._fighterPhoto2)||(!row._ufcExpanded?fighterPhoto(row,2):"")):teamCrest(row,away,"away");
  const broadcasts=channels(pick(row,"canais","canal","canais_tv","canal_transmissao","transmissao","transmissoes","onde_assistir","broadcasts","channels","tv","emissoras","plataformas"));
  matches.push({id:[date,norm(h),norm(a),index].join(":"),home:h,away:a,homeId:"",awayId:"",homeBadge,awayBadge,...(sport==="ufc"?{eventTitle:event,eventVenue:ufcVenue(row),fightDivision:label(row._ufcWeight,55)||label(pick(row,"peso","weight_class","division"),55),cardStartTime:eventDate.match(/(?:,\s*|\s)([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/)?.[0]?.trim().replace(/^,\s*/,"").slice(0,5)||""}:{}),league,leagueId:norm(league),time:time?time[1].padStart(2,"0")+":"+time[2]:"A confirmar",iso:"",day:date,broadcasts,status,scoreLabel:/^(?:encerrad[oa]|finalizad[oa]|finished|ft|final)$/i.test(status)&&/^\d{1,2}\s*[x×:-]\s*\d{1,2}$/.test(score)?score:""});
 }
 if(list.length&&!matches.length&&!(sport!=="football"&&excludedRecords===list.length))throw Error("unsupported_fixture_fields");
 return {matches,providerRecords:list.length,excludedRecords,providerFields:Object.keys(list.find(obj)??{}).filter(k=>!/(token|secret|password|key|url|stream|embed)/i.test(k)).slice(0,60)};
}
function localDay(delta=0){return new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Fortaleza",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(Date.now()+delta*86400000));}
export async function tropaFixtures(request,env,internal=false){
 if(!env.TROPA_SPORT_TOKEN)return Response.json({error:"not_configured"},{status:503,headers:{"cache-control":"private,no-store"}});
 let input;try{input=await request.json();}catch{return Response.json({error:"invalid_json"},{status:400});}
 const date=input?.date,sport=input?.sport??"football";
 if(!["football","basketball","ufc"].includes(sport))return Response.json({error:"unsupported_sport"},{status:400});
 const modality=sport==="ufc"?(Array.from({length:8},(_,i)=>localDay(i)).includes(date)?"ufc":null):sport==="basketball"?(date===localDay()?"basquete":null):date===localDay()?"futbolhoje":date===localDay(1)?"futbolamanha":null;
 if(!modality)return Response.json({error:"only_today_and_tomorrow"},{status:400});
 try{
  const url=new URL(BASE);url.searchParams.set("token",env.TROPA_SPORT_TOKEN);url.searchParams.set("modalidade",modality);
  const r=await fetch(url,{redirect:"manual",signal:AbortSignal.timeout(12000),headers:{Accept:"application/json"},cache:"no-store"});
  if(!r.ok)return Response.json({error:"provider_unavailable",upstreamStatus:r.status},{status:502});
  const text=await r.text();if(text.length>2000000)throw Error("feed_too_large");
  const payload=JSON.parse(text);
  const inspect=internal&&sport!=="football"?(Array.isArray(payload)?payload:pick(payload,"jogos","partidas","events","data","results","basquete","ufc")):null;
  const details=Array.isArray(inspect)?inspect.slice(0,15).map(row=>({league:label(pick(row,"campeonato","competicao","league","competition","torneio","liga")),sport:label(pick(row,"modalidade","esporte","sport","category","categoria")),home:label(pick(row,"time1","home","mandante")),away:label(pick(row,"time2","away","visitante")),event:label(pick(row,"evento","event","titulo","title")),day:label(pick(row,"data_jogo","data","date"),50),eventDay:label(pick(row,"data_evento"),80),time:label(pick(row,"horario","hora","time"),50),broadcast:channels(pick(row,"canal_transmissao","canais","canal")),mainCard:Array.isArray(pick(row,"card_principal"))?pick(row,"card_principal").slice(0,3).map(v=>obj(v)?Object.fromEntries(Object.keys(v).filter(k=>/^(?:lutador_?[12]|fighter_?[12]|nome|horario|hora|categoria|peso|luta|titulo)$/i.test(k)).map(k=>[k,label(v[k])])):label(v)):undefined,cardFields:obj(pick(row,"card_principal"))?Object.keys(pick(row,"card_principal")).slice(0,15):undefined})):undefined;
  const ufcSchema=internal&&sport==="ufc"&&Array.isArray(inspect)?inspect.slice(0,2).map(event=>{const main=pick(event,"card_principal","main_card","mainCard"),rows=Array.isArray(main)?main:pick(main,"lutas","fights","combates","matches","items");return {eventFields:ufcPhotoSchema(event).filter(x=>!/^card_principal\.|^preliminares\./.test(x.field)),fightFields:Array.isArray(rows)?rows.slice(0,2).map(ufcPhotoSchema):[]};}):undefined;
  let result;
  try{result=normalizeTropaFeed(payload,date,sport);}catch{
   const list=Array.isArray(payload)?payload:pick(payload,"jogos","partidas","matches","events","data","results","futebol");
   const safeKeys=v=>obj(v)?Object.keys(v).filter(k=>/^[a-zA-Z_][a-zA-Z0-9_ -]{0,60}$/.test(k)&&!/(token|secret|password|key|url|stream|embed)/i.test(k)).slice(0,60):[];
   const rows=Array.isArray(list)?list:pick(list,"jogos","partidas","matches","events","data","results");
   return Response.json({error:"unsupported_feed_shape",topFields:safeKeys(payload),nestedFields:safeKeys(list),rowFields:Array.isArray(rows)?safeKeys(rows.find(obj)):[],...(internal?{details}: {})},{status:502,headers:{"cache-control":"private,no-store"}});
  }
  if(JSON.stringify(result).includes(env.TROPA_SPORT_TOKEN))throw Error("unsafe_metadata");
  // No credential, stream address, or raw feed is returned.
  return Response.json({...result,source:"TROPA",sport,queriedDate:date,checkedAt:new Date().toISOString(),...(internal?{details,ufcSchema}: {})},{headers:{"cache-control":"private,no-store"}});
 }catch{return Response.json({error:"feed_unavailable_or_unsupported"},{status:502,headers:{"cache-control":"private,no-store"}});}
}

/** Periodic server-side validation and short-lived metadata cache. */
export async function validateTropaFeeds(env){
 const report=[];
 for(const {date,sport} of [{date:localDay(),sport:"football"},{date:localDay(1),sport:"football"},{date:localDay(),sport:"basketball"},{date:localDay(),sport:"ufc"},{date:localDay(1),sport:"ufc"},{date:localDay(2),sport:"ufc"}]){
  try{
   const response=await tropaFixtures(new Request("https://internal.invalid/fixtures",{method:"POST",body:JSON.stringify({date,sport})}),env,true);
   const data=await response.json();
   if(response.ok&&Array.isArray(data.matches)){
    await env.VERIFIED_BROADCASTS.put(sport==="football"?"tropa:v1:fixtures:"+date:"tropa:v2:"+sport+":"+date,JSON.stringify(data),{expirationTtl:600});
    report.push({date,sport,ok:true,count:data.matches.length,records:data.providerRecords,excluded:data.excludedRecords,channels:data.matches.filter(m=>m.broadcasts.length).length,crests:data.matches.filter(m=>m.homeBadge&&m.awayBadge).length,kickoffs:data.matches.filter(m=>m.time!=="A confirmar").length,photoPairs:sport==="ufc"?data.matches.filter(m=>m.homeBadge&&m.awayBadge).length:undefined,venues:sport==="ufc"?[...new Set(data.matches.map(m=>m.eventVenue).filter(Boolean))]:undefined,fields:data.providerFields,details:data.details,ufcSchema:data.ufcSchema});
   }else report.push({date,sport,ok:false,status:response.status,error:data.error,upstreamStatus:data.upstreamStatus,topFields:data.topFields,nestedFields:data.nestedFields,rowFields:data.rowFields,details:data.details});
  }catch{report.push({date,sport,ok:false,error:"validation_failed"});}
 }
 await env.VERIFIED_BROADCASTS.put("tropa:v1:validation",JSON.stringify({checkedAt:new Date().toISOString(),report}),{expirationTtl:3600});
}
