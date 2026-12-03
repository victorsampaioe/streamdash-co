export type NewsCategory="football"|"movie"|"series";
type NewsLike={title:string;url:string;seenAt:string;image:string|null;releaseDate?:string};
const normalize=(value:string)=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const rules:Record<NewsCategory,{label:string;pattern:RegExp;weight:number}[]>={
 football:[
  {label:"Rebaixamento",pattern:/\b(rebaixad[oa]s?|rebaixamento|rebaixou|caiu para a serie b|queda para a serie b|queda confirmada|queda decretada|cai para a serie b)\b/,weight:120},
  {label:"Contratação",pattern:/\b(contrata(?:cao|coes|do|da|r|ta|tou)?|reforco|reforcos|acerta com|fecha com|anuncia|assinou|transferencia)\b/,weight:95},
  {label:"Decisão",pattern:/\b(final|semifinal|campeao|campea|titulo|classificacao|acesso|eliminacao|conquista)\b/,weight:78},
  {label:"Mudança importante",pattern:/\b(demite|demitido|demissao|novo tecnico|lesao|lesionado|suspensao|desfalque|despedida|despedidas)\b/,weight:70},
  {label:"Resultado",pattern:/\b(vence|venceu|goleia|goleada|derrota|empatou|vitoria|recorde)\b/,weight:55}
 ],
 movie:[
  {label:"Em breve",pattern:/\b(em breve|proxim[oa]s? lancamentos?|data de estreia|estreia marcada|estreara|vai estrear|chegara|sera lancad[oa])\b/,weight:105},
  {label:"Estreia",pattern:/\b(estreia|estreias|lancamento|lancamentos|chega aos cinemas|chega ao cinema|chega ao streaming)\b/,weight:90},
  {label:"Trailer",pattern:/\b(trailer|teaser)\b/,weight:85},
  {label:"Anúncio",pattern:/\b(confirmad[oa]s?|confirma|anuncia|elenco|sequencia|continuacao|novo filme)\b/,weight:80},
  {label:"Produção confirmada",pattern:/\b(filmagens|em producao|em desenvolvimento|data de lancamento)\b/,weight:75}
 ],
 series:[
  {label:"Em breve",pattern:/\b(em breve|data de estreia|estreia marcada|estreara|vai estrear|chegara|sera lancad[oa])\b/,weight:105},
  {label:"Nova temporada",pattern:/\b(nova temporada|temporada confirmada|renovad[oa]s?|renovacao|renova|temporada final|ultima temporada)\b/,weight:95},
  {label:"Estreia",pattern:/\b(estreia|estreias|lancamento|nova serie|chega ao streaming|chega a netflix|chega ao prime)\b/,weight:90},
  {label:"Anúncio",pattern:/\b(confirma|confirmad[oa]s?|anuncia|trailer|elenco)\b/,weight:80},
  {label:"Novos episódios",pattern:/\b(episodio|episodios|final de temporada|final da serie)\b/,weight:70}
 ]
};
export function newsPriority(category:NewsCategory,title:string,url=""){
 const t=normalize(title);
 if(category==="football"&&(/\/jogo\//i.test(url)||/\/futebol-americano\/|\/nfl\//i.test(url)||/\bnfl\b|aaron rodgers|super bowl/.test(t)))return {score:-100,label:""};
 if(category!=="football"&&/\b(morre|morreu|morte|falecimento|obituario|legado|relembre|curiosidades|lista de|melhores filmes|melhores series|anos atras)\b/.test(t))return {score:-100,label:""};
 const matched=rules[category].filter(rule=>rule.pattern.test(t)).sort((a,b)=>b.weight-a.weight);
 const rumor=/\b(rumor|rumores|especulacao|sondagem|sondou|pode contratar|pode anunciar|interesse|negocia|negociacao|possivel|possiveis)\b/.test(t);
 const generic=/\b(onde assistir|horario e|veja onde|lista de|curiosidade|relembre|quiz)\b/.test(t);
 if(category!=="football"&&!matched.length)return {score:-100,label:""};
 let score=matched[0]?.weight??10;
 if(rumor)score-=42;
 const relegationRisk=category==="football"&&matched[0]?.label==="Rebaixamento"&&/\b(risco|ameaca|ameacado|ameacados|pode|podem|chance|chances|luta|contra|evitar|escapar|cenario|cenarios|possibilidade|se livrar|torce|em caso|combinacoes)\b/.test(t);
 if(relegationRisk)return {score:58,label:"Luta contra o rebaixamento"};
 if(generic)score-=20;
 if(!rumor&&/\b(oficial|oficialmente|confirmou|confirmada|confirmado)\b/.test(t))score+=12;
 return {score,label:score>=65?(matched[0]?.label||"Destaque"):""};
}
export function rankNews<T extends NewsLike>(category:NewsCategory,items:readonly T[],limit=18):T[]{
 const seen=new Set<string>();
 const latest=items.reduce((max,item)=>Math.max(max,Date.parse(item.seenAt)||0),0);
 return items.filter(item=>{
   const key=normalize(item.title).replace(/\s+/g," ").trim();
   if(seen.has(key)||newsPriority(category,item.title,item.url).score<0)return false;
   seen.add(key);return true;
 }).map(item=>({item,priority:newsPriority(category,item.title,item.url).score+(item.image?12:0)+(item.releaseDate?20:0)-(category==="football"?Math.min(150,Math.max(0,(latest-(Date.parse(item.seenAt)||latest))/3600000)*7):0)}))
 .sort((a,b)=>b.priority-a.priority||Date.parse(b.item.seenAt)-Date.parse(a.item.seenAt))
 .slice(0,limit).map(row=>row.item);
}
