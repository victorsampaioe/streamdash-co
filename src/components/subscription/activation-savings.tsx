import {useState} from "react";
import type {ActivationApp} from "@/lib/backend/selected/activation-catalog-access";
import {formatBRL} from "@/lib/payments";
import {FIRST_MONTH_OFFER} from "@/lib/first-month-offer";

export function ActivationSavings({apps,onSubscribe,busy=false}:{apps:ActivationApp[];onSubscribe?:()=>void;busy?:boolean}){
 const [name,setName]=useState(""),[qty,setQty]=useState("2"),[current,setCurrent]=useState("");
 const app=apps.find(a=>a.name===name);
 const count=Number(qty), input=current.trim().replace(",", "."), cents=Math.round(Number(input)*100);
 const valid=!!app&&/^\d{1,6}(?:\.\d{1,2})?$/.test(input)&&Number.isSafeInteger(cents)&&cents>0&&Number.isInteger(count)&&count>=1&&count<=1000;
 const delta=valid?(cents-app!.priceCents)*count:0;
 const first=delta-FIRST_MONTH_OFFER.priceCents, regular=delta-FIRST_MONTH_OFFER.regularCents;
 return <section aria-label="Calculadora de economia" className="rounded-3xl border border-emerald-400/30 bg-[#082525] p-4 text-white sm:p-6">
  <p className="text-xs font-bold uppercase tracking-widest text-emerald-300">Faça as contas da sua revenda</p>
  <h2 className="mt-2 text-xl font-black sm:text-2xl">Quanto você pode economizar nas ativações?</h2>
  <p className="mt-2 text-sm text-slate-300">Compare o que você paga hoje com o preço do catálogo. A simulação inclui a assinatura e as licenças.</p>
  <div className="mt-4 grid gap-3 sm:grid-cols-3">
   <label className="grid gap-1 text-sm">Aplicativo<select className="min-h-11 w-full rounded-xl border border-emerald-400/30 bg-slate-900 p-2 text-white" value={name} onChange={e=>setName(e.target.value)}><option value="">Selecione o aplicativo</option>{apps.map((a,i)=><option key={a.name+i} value={a.name}>{a.name} — {formatBRL(a.priceCents)}</option>)}</select></label>
   <label className="grid gap-1 text-sm">Ativações por mês<input type="number" min={1} max={1000} step={1} value={qty} onChange={e=>setQty(e.target.value)} className="min-h-11 w-full rounded-xl border border-emerald-400/30 bg-slate-900 p-2 text-white"/></label>
   <label className="grid gap-1 text-sm">Quanto paga por licença (R$)<input inputMode="decimal" placeholder="Ex.: 25,00" value={current} onChange={e=>setCurrent(e.target.value)} className="min-h-11 w-full rounded-xl border border-emerald-400/30 bg-slate-900 p-2 text-white"/></label>
  </div>
  {valid?<div aria-live="polite" className="mt-4 grid gap-3 sm:grid-cols-2"><div className="rounded-xl bg-slate-950/60 p-4"><p className="text-sm text-slate-300">Seu gasto atual: {formatBRL(cents*count)}</p><p className="mt-1 text-sm text-slate-300">Com Stream Monitor: {formatBRL(app!.priceCents*count+FIRST_MONTH_OFFER.priceCents)}</p><p className="mt-2 text-xs text-slate-300">Primeiro mês para novos elegíveis</p><p className={"text-2xl font-black "+(first>=0?"text-emerald-300":"text-amber-300")}>{formatBRL(Math.abs(first))} {first>=0?"de economia":"a mais"}</p></div><div className="rounded-xl bg-slate-950/60 p-4"><p className="text-sm text-slate-300">Nos meses seguintes: {formatBRL(app!.priceCents*count+FIRST_MONTH_OFFER.regularCents)}</p><p className="mt-2 text-xs text-slate-300">Com mensalidade normal</p><p className={"text-2xl font-black "+(regular>=0?"text-emerald-300":"text-amber-300")}>{formatBRL(Math.abs(regular))} {regular>=0?"de economia":"a mais"}</p></div></div>:<p className="mt-3 text-xs text-slate-300">{apps.length?"Selecione um aplicativo e informe seu preço e quantidade.":"Aguardando os preços do catálogo."}</p>}
  <p className="mt-3 text-xs leading-5 text-slate-300">Simulação com preços do catálogo e valores informados por você. Compare licenças equivalentes. Primeiro mês {formatBRL(FIRST_MONTH_OFFER.priceCents)} para novos elegíveis; depois {formatBRL(FIRST_MONTH_OFFER.regularCents)}/mês. Licenças pagas separadamente. Não inclui conteúdo de streaming.</p>
  {onSubscribe&&<button type="button" disabled={busy} onClick={onSubscribe} className="mt-4 min-h-12 w-full rounded-xl bg-emerald-400 px-4 py-3 font-extrabold text-slate-950 disabled:opacity-60">Assinar e aproveitar os preços de revenda</button>}
 </section>;
}
