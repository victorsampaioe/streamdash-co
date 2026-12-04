import {useId,useState} from "react";
import {MapPin} from "lucide-react";

// Simplified country outline from Natural Earth, public-domain low-resolution
// boundaries. Regional labels are approximate centers, not monitoring sites.
const outline="M238.9,403.8 L236.3,398.5 240.4,394 235,387.6 217.9,376.4 214.5,376.7 205,369.4 198.9,370.4 222.1,348.5 236.3,339.5 236.5,332 231.8,326.5 227.1,328.3 230.2,312.2 226.9,310.5 219.8,311.6 216.1,296.6 209.8,294 205.9,295.9 196,294 196.6,281.3 193.8,276.1 196.8,274.1 195.9,268.8 200.1,257.2 197.9,251.4 192.8,248.8 191.8,245 193.1,239.6 175.1,239.2 171.5,228.3 174.2,228.1 171.9,215.9 166.4,213.1 160.5,213.2 150.3,208.6 146.6,205.1 136,203.5 125.8,195.1 126.4,178.2 114.1,179.8 100.9,187.1 98.9,189.9 77.4,189.9 78.1,175.6 70.4,181.1 62.1,180.9 58.5,175.9 52.3,175.3 54.3,171.3 49,165.6 45.1,157.1 47.6,155.4 47.6,151.4 53.3,148.7 52.3,143.6 55.4,136 75.1,126.4 83.6,126.8 88,97 86.6,91.6 82.4,88.1 82.5,81.3 89.6,80.7 89.9,77.1 84.4,76.2 84.3,70.3 102.6,70.5 105.7,67.3 110.2,75.8 112,74.6 117.1,79.6 124.4,79 126.3,76.1 137.1,72.4 138.2,68.4 144.9,65.7 144.4,63.7 136.5,62.9 135.5,50.7 131.3,48.3 133.1,47.4 147.5,51 150.2,48.7 167.5,43.8 170.9,40.2 169.7,37.5 174.6,37.1 176.8,39.3 175.6,43.4 178.8,44.8 180.9,49.2 178.3,52.5 176.8,60.5 179.9,69.6 185.7,74 190.3,74.5 201.6,68.1 214.2,69.3 214.5,62.8 222.7,62.7 232.2,66.6 235.1,64.1 238.5,67.1 243,66.4 246.6,62.9 255,47.3 258.2,46.9 265.8,68.5 270.8,70.1 271.1,76.6 264,84.3 267,87.1 283.6,88.6 283.9,98 291,91.9 318.5,101 323.1,106.5 321.5,111.7 332.5,108.8 350.8,113.8 364.8,113.4 378.7,121.2 390.7,131.7 397.9,134.4 406,134.8 409.4,137.8 414.1,155.4 410.4,171 392.4,190.2 379.4,209 377.1,209.1 374.4,216.1 375.1,233.7 371.5,254.4 368.5,258.1 366.8,270.6 357.3,282.9 355.7,292.6 348.1,296.7 345.9,302.3 335.7,302.3 320.9,305.9 314.3,310.1 303.8,312.8 292.7,320.3 284.7,329.6 283.4,336.7 284.9,341.9 281,355.9 274.5,361.1 264,377.7 249.4,389.5 245.1,398.4 Z";
const regions=[
 {name:"Norte",x:158,y:133},
 {name:"Nordeste",x:355,y:171},
 {name:"Centro-Oeste",x:233,y:227},
 {name:"Sudeste",x:327,y:284},
 {name:"Sul",x:261,y:350},
] as const;
type RegionName=typeof regions[number]["name"];
export type ReferencePingRow={region:string;city:string;network:string;asn:number;tests:number;answered:number;validTests:number;latencyMs:number|null;lossPct:number|null};
export function regionPing(rows:ReferencePingRow[],region:string){
 const all=rows.filter(r=>r.region===region&&r.validTests>0);
 const tests=all.reduce((n,r)=>n+r.validTests,0),networks=new Set(all.map(r=>r.asn)).size;
 if(!tests)return {color:"#94a3b8",label:"Sem medições válidas",tests,networks};
 const partial=all.some(r=>r.lossPct!==0),answered=all.some(r=>r.answered>0);
 return {color:!answered?"#f87171":partial?"#fbbf24":"#4ade80",label:!answered?"Sem resposta ao ping":partial?"Perda de pacotes observada":"Ping respondeu sem perda",tests,networks};
}
export function RadarBrasilMap({rows=[]}:{rows?:ReferencePingRow[]}){
 const id=useId().replace(/:/g,"");
 const [selected,setSelected]=useState<RegionName>("Nordeste");
 const sample=regionPing(rows,selected);
 return <section className="relative overflow-hidden rounded-2xl border border-cyan-400/70 bg-[#041321] p-3 shadow-[inset_0_0_24px_#00bfff20,0_0_20px_#00bfff30] sm:p-6" aria-label="Mapa do Brasil">
 <div className="flex flex-wrap items-start justify-between gap-2">
 <div><h3 className="flex items-center gap-2 text-lg font-bold text-white"><MapPin size={19} className="text-cyan-300"/> Mapa de cobertura</h3><p className="text-xs text-slate-400">Selecione uma das cinco regiões</p></div>
 <span className="rounded-full border border-slate-600 bg-slate-800/80 px-3 py-1 text-xs text-slate-300">{rows.length?"Ping de referência":"Aguardando sondas"}</span>
 </div>
 <svg viewBox="0 0 460 440" className="mx-auto block w-full max-w-[560px]" role="img" aria-label="Mapa do Brasil: resultados de ping por região, sem diagnóstico geral de operadoras">
 <defs>
 <pattern id={id+"grid"} width="23" height="23" patternUnits="userSpaceOnUse"><path d="M23 0H0V23" fill="none" stroke="#38bdf8" strokeOpacity=".20" strokeWidth=".65"/></pattern>
 <radialGradient id={id+"fill"}><stop stopColor="#10435a"/><stop offset="1" stopColor="#0a233b"/></radialGradient>
 <filter id={id+"glow"} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3.5"/></filter>
 </defs>
 <rect width="460" height="440" fill={"url(#"+id+"grid)"}/>
 <g fill="none" stroke="#38bdf8" strokeOpacity=".10">{[60,120,180,240].map(r=><circle key={r} cx="230" cy="220" r={r}/>)}</g>
 <path d={outline} fill="none" stroke="#22d3ee" strokeWidth="5" opacity=".55" filter={"url(#"+id+"glow)"}/>
 <path d={outline} fill={"url(#"+id+"fill)"} stroke="#67e8f9" strokeWidth="2.3" strokeLinejoin="round"/>
 {regions.map(r=>{const color=regionPing(rows,r.name).color;return <g key={r.name} transform={"translate("+r.x+" "+r.y+")"}>
 <circle r={selected===r.name?19:13} fill={color} fillOpacity=".16" stroke={selected===r.name?"#67e8f9":color} strokeWidth="1" strokeDasharray="3 3"/>
 <circle r="11" fill={color} opacity=".55" filter={"url(#"+id+"glow)"}/><circle r="8" fill="#142b3e" stroke={color} strokeWidth="2"/><circle r="5" fill={color}/>
 <text y="-22" fill="#dbeafe" textAnchor="middle" fontSize="11" fontWeight="600" letterSpacing=".5" stroke="#061321" strokeWidth="3" paintOrder="stroke">{r.name.toUpperCase()}</text>
 </g>})}
 </svg>
 <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs text-slate-300">
 {([["#4ade80","Ping sem perda"],["#fbbf24","Perda observada"],["#f87171","Sem resposta"],["#94a3b8","Sem dados"]] as const).map(([c,label])=><span className="inline-flex items-center gap-1.5" key={label}><span className="h-2.5 w-2.5 rounded-full" style={{background:c}}/>{label}</span>)}
 </div>
 <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Regiões do Brasil">{regions.map(r=><button key={r.name} type="button" aria-pressed={selected===r.name} onClick={()=>setSelected(r.name)} className={"rounded-lg border px-3 py-2 text-xs transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 "+(selected===r.name?"border-cyan-400/70 bg-cyan-400/10 text-cyan-200":"border-slate-700 bg-slate-900 text-slate-300 hover:border-cyan-500/50")}>{r.name}</button>)}</div>
 <div className="mt-3 rounded-xl border border-slate-700/70 bg-slate-900/80 p-3" aria-live="polite"><p className="font-semibold text-slate-100">{selected} · {sample.label}</p><p className="mt-1 text-xs text-slate-400">{sample.tests?`${sample.tests} teste(s) válido(s) em ${sample.networks} rede(s). Apenas ping ao domínio streammonitor.site; não representa toda a região nem confirma reprodução de canais.`:"Ainda não há medições recentes válidas nesta região."}</p></div>
 <p className="mt-3 text-[10px] text-slate-500">Contorno geográfico simplificado: Natural Earth.</p>
 </section>;
}
