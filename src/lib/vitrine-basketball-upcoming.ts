/** Keep only basketball fixtures on the selected Brazilian day that have not started. */
export function upcomingBasketball<T extends {day:string;time:string;iso?:string;status?:string}>(matches:T[],day:string,now=Date.now()):T[]{
 const localDay=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Fortaleza",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
 if(day<localDay)return [];
 return matches.filter(m=>{
   if(m.day!==day||!/^([01]\d|2[0-3]):[0-5]\d$/.test(m.time))return false;
   // The daily promotional agenda excludes midnight kickoffs, including tomorrow previews.
   if(m.time==="00:00")return false;
   const status=(m.status||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
   if(/cancel|postpon|adiad|suspend|encerr|finaliz|finished|completed|^ft$|^final$|^live$|em andamento|em jogo|in.progress/.test(status))return false;
   const start=Date.parse(m.iso||day+"T"+m.time+":00-03:00");
   return Number.isFinite(start)&&start>now;
 }).sort((a,b)=>a.time.localeCompare(b.time));
}
