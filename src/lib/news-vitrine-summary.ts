// Presentation-safe excerpts: only use facts present in the publisher metadata.
function plain(value:string){
 const entities:Record<string,string>={amp:"&",lt:"<",gt:">",quot:'"',apos:"'",nbsp:" ",hellip:"…",ndash:"–",mdash:"—",ldquo:"“",rdquo:"”",lsquo:"‘",rsquo:"’"};
 let text=value.slice(0,6000);
 for(let pass=0;pass<2;pass++)text=text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi,(match,key:string)=>{
  if(key[0]!=="#")return entities[key.toLowerCase()]??match;
  const hex=key[1]?.toLowerCase()==="x",n=parseInt(key.slice(hex?2:1),hex?16:10);
  return Number.isInteger(n)&&n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):" ";
 });
 return text.replace(/<!\[CDATA\[|\]\]>/g," ")
  .replace(/<!--[\s\S]*?-->/g," ")
  .replace(/<(script|style|figure|figcaption)\b[^>]*>[\s\S]*?<\/\1\s*>/gi," ")
  .replace(/<\/?(?:p|div|br|li|h[1-6])\b[^>]*>/gi,"\n")
  .replace(/<[^>]*>/g," ")
  .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g," ")
  .replace(/[^\S\n]+/g," ").trim();
}
const normalized=(s:string)=>s.toLocaleLowerCase("pt-BR").replace(/[\p{P}\p{S}\s]+/gu," ").trim();
const credit=/\b(?:divulgação|reprodução|foto|imagem|crédito(?:s)?)\s*(?:[:/]|—)\s*[\p{L}\d_.-]+(?:\/[\p{L}\d_.-]+)*/iu;
/** Select complete, concise sentences; never turn a visibly truncated fragment into a fact. */
export function summarizeNews(value:string|undefined,title:string,max=220):string{
 if(!value)return "";
 let clean=plain(value);
 // Some RSS feeds flatten an image caption and credit into the start of the article.
 const mark=credit.exec(clean);
 if(mark&&mark.index<260){
  const rest=clean.slice(mark.index+mark[0].length).trim();
  const article=rest.match(/(?:^|\n|\s)(?=(?:O|A|Os|As|Um|Uma|Nesta|Neste|Na|No|Em|Após|Com|Segundo)\s+[\p{Lu}\p{Ll}])/u);
  if(article?.index!==undefined)clean=rest.slice(article.index).trim();
  else if(rest)clean=rest;
 }
 const titleKey=normalized(title),sentences:string[]=[];
 // Preserve normal punctuation and ignore common abbreviations and decimal numbers.
 const text=clean.replace(/\s+/g," ").trim();
 // A single forward scan avoids pathological regex backtracking on long RSS text.
 const matches:string[]=[];
 let from=0;
 for(let i=0;i<text.length;i++){
  const ch=text[i];
  if(ch!=="."&&ch!=="!"&&ch!=="?"&&ch!=="…")continue;
  if(ch==="."&&/\d/.test(text[i-1]||"")&&/\d/.test(text[i+1]||""))continue;
  if(ch==="."&&/\b(?:Sr|Sra|Dr|Dra|Prof|etc|Av)$/i.test(text.slice(Math.max(0,i-8),i)))continue;
  let to=i+1;
  while(to<text.length&&".!?…".includes(text[to]))to++;
  while(to<text.length&&"”\"’".includes(text[to]))to++;
  if(to<text.length&&!/\s/.test(text[to])){i=to-1;continue;}
  const part=text.slice(from,to).trim();
  if(part&&!/(?:\.{2,}|…)[”"’]*$/.test(part))matches.push(part);
  from=to;i=to-1;
 }
 for(const raw of matches){
  const part=raw.trim();
  if(part.length<25||part.length>max||normalized(part)===titleKey||credit.test(part)||/^[\W_]*$/u.test(part)||/^(?:leia também|veja também|saiba mais|clique aqui|assista|confira também)\b/i.test(part))continue;
  if(sentences.some(s=>normalized(s)===normalized(part)))continue;
  if((sentences.join(" ")+" "+part).trim().length>max)break;
  sentences.push(part);
  if(sentences.length===2)break;
 }
 if(sentences.length)return sentences.join(" ");
 // Publisher metadata sometimes omits the final punctuation. Keep short,
 // apparently complete descriptions only, never fragments ending in ellipses.
 if(text.length>=30&&text.length<=max&&!/[.!?…]$/.test(text)&&!/\b(?:de|do|da|dos|das|e|ou|para|com|em|por|que|um|uma|o|a)$/i.test(text)&&!credit.test(text)&&normalized(text)!==titleKey&&!/\.\.\.|…/.test(text))return text+".";
 return "";
}
