export const RADAR_SOURCE="radar_br_network_alert";
export const NETWORKS:Record<number,string>={28573:"Claro",18881:"Vivo",27699:"Vivo",26599:"Vivo",26615:"TIM",8167:"V.tal",7738:"V.tal",53006:"Algar Telecom"};
export type Sample={asn:number;city:string;region:string;lossPct:number|null;validTests:number;answered:number};
export type Track={slot:number;bad:boolean;good:boolean;active:boolean;episode:number};
export function evaluate(rows:Sample[],previous:Record<string,Track>,slot:number){
 const next={...previous},events:{key:string;episode:number;name:string;city:string;region:string;loss:number}[]=[];
 for(const r of rows){
  if(!NETWORKS[r.asn]||r.validTests<1||r.lossPct===null||!Number.isFinite(r.lossPct)||r.lossPct<0||r.lossPct>100||!r.city||!r.region)continue;
  const key=r.asn+":"+r.city,old=previous[key];
  if(old&&old.slot>=slot)continue;
  const good=r.lossPct===0&&r.answered>0;
  const control=rows.some(c=>c.asn!==r.asn&&c.validTests>0&&c.lossPct===0&&c.answered>0);
  const bad=r.lossPct>=25&&control;
  let active=old?.active??false,episode=old?.episode??0;
  if(old?.slot===slot-1&&old.bad&&bad&&!active){active=true;episode=slot;events.push({key,episode,name:NETWORKS[r.asn],city:r.city,region:r.region,loss:r.lossPct});}
  if(old?.slot===slot-1&&old.good&&good)active=false;
  next[key]={slot,bad,good,active,episode};
 }
 return {next,events};
}
export function paidAccess(subs:any[],profile:any,wallet:any,roles:any[],now=Date.now()){
 return subs.some(s=>s.status==="active"&&["monthly","quarterly","yearly","basic","reseller"].includes(s.plan)&&Date.parse(s.expires_at)>now)||((profile?.is_reseller===true||roles.some(r=>["reseller","sub_reseller"].includes(r.role)))&&Math.max(Number(profile?.credits)||0,Number(wallet?.credits)||0)>0);
}
