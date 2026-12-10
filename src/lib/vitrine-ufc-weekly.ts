/** Current Monday–Sunday calendar week in Fortaleza; the event window
 * opens Monday and closes after Saturday. Sunday never advertises next week. */
export function currentUfcSaturday(now=new Date()):string|null{
 const local=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Fortaleza",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
 const date=new Date(local+"T12:00:00Z");
 const weekday=date.getUTCDay();
 if(weekday===0)return null;
 date.setUTCDate(date.getUTCDate()+6-weekday);
 return date.toISOString().slice(0,10);
}
export function availableUfcBouts<T extends {day:string;home:string;away:string;status?:string}>(matches:T[],saturday:string|null):T[]{
 if(!saturday)return [];
 return matches.filter(m=>m.day===saturday&&m.home.trim()&&m.away.trim()&&!/cancel|postpon|adiad|suspend|reschedul|reagend|encerrad|finalizad|finished|^ft$|^final$/i.test(m.status||""));
}
