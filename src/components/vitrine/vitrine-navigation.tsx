import {Link} from "@tanstack/react-router";
import {ArrowLeft,X} from "lucide-react";

/** Consistent exit navigation for standalone creative tools. */
export function VitrineNavigation(){
 return <nav aria-label="Navegação da vitrine" className="sticky top-0 z-30 flex min-w-0 items-center justify-between gap-2 border-b border-slate-700/80 bg-[#081121]/95 px-3 py-3 text-white backdrop-blur-xl sm:px-6">
   <Link to="/app" className="inline-flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-semibold text-slate-200 hover:bg-slate-800 hover:text-white"><ArrowLeft size={18}/> Voltar ao painel</Link>
   <span className="hidden text-xs font-bold uppercase tracking-widest text-blue-300 md:inline">Stream Monitor · Estúdio criativo</span>
   <Link to="/app" aria-label="Fechar vitrine e voltar ao painel" className="inline-flex items-center gap-2 rounded-xl border border-slate-600 bg-slate-800 px-3 py-2 text-sm font-bold hover:border-blue-400 hover:bg-slate-700"><X size={18}/> Fechar</Link>
 </nav>;
}
