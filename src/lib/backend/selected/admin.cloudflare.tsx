import {useState} from "react";
import {NatalPromoAdmin} from "@/components/admin/natal-promo-admin";
import {redirect,Link,Outlet,useRouterState} from "@tanstack/react-router";
import {useQuery} from "@tanstack/react-query";
import {Card} from "@/components/ui/card";
import {Button} from "@/components/ui/button";
import {backendConfig} from "@/lib/backend/mode";
import {cloudflareApi,CloudflareApiError,fetchCloudflareSession} from "@/lib/backend/cloudflare-client";
import {formatBRL} from "@/lib/payments";
const keys=["total_users","active_subscribers","active_paid_resellers","unique_active_paying","approved_payments","approved_revenue_cents"] as const;
type Key=typeof keys[number];type Stats=Record<Key,number>;
export async function requireAdmin(){
 const base=backendConfig.apiBase;if(!base)throw Error("Backend unavailable");
 const session=await fetchCloudflareSession(base);
 if(!session)throw redirect({to:"/auth"});
 if(!session.roles.includes("admin"))throw redirect({to:"/app"});
}
export default function AdminPage(){
 const pathname=useRouterState({select:s=>s.location.pathname});
 if(pathname.replace(/\/$/,"")==="/app/admin/telegram-guard")return <Outlet/>;
 return <AdminSummary/>;
}
function AdminSummary(){
 const [showNatal,setShowNatal]=useState(false);
 const base=backendConfig.apiBase;
 const q=useQuery({queryKey:["cloudflare-admin-summary",base],queryFn:async()=>{
 if(!base)throw Error("Backend unavailable");
 const a=await cloudflareApi<{ok:boolean;mode:string;stats:Stats}>(base,"/v1/admin/summary");
 if(a.ok!==true||a.mode!=="STAGING_READ_ONLY"||!a.stats||keys.some(k=>!Number.isSafeInteger(a.stats[k])||a.stats[k]<0))throw new CloudflareApiError(502,"invalid_admin_summary");
 return a.stats;
 },staleTime:20000,retry:false});
 const labels=["Contas registradas","Assinantes ativos no espelho","Revendedores pagantes ativos no espelho","Pagantes ativos únicos no espelho","Pagamentos aprovados","Receita histórica aprovada"];
 return <div className="space-y-5"><h1 className="text-2xl font-bold">Administração</h1><Button variant="outline" onClick={()=>setShowNatal(v=>!v)}>{showNatal?"Fechar gerador":"Gerenciar modelos de promoções"}</Button>{showNatal&&<NatalPromoAdmin/>}<Link to="/app/admin/telegram-guard" className="text-primary">Fila de alertas Telegram</Link><p className="text-muted-foreground">Resumo financeiro sincronizado. Alterações de contas, créditos, pagamentos e demais ferramentas administrativas ainda não foram migradas.</p>{q.isPending?<p role="status">Consultando resumo...</p>:q.isError?<Card className="p-4"><p role="alert">Resumo indisponível. Nenhuma alteração foi realizada.</p><Button onClick={()=>void q.refetch()}>Tentar novamente</Button></Card>:<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{keys.map((k,i)=><Card key={k} className="p-5"><p className="text-muted-foreground text-sm">{labels[i]}</p><p className="text-2xl font-semibold">{k==="approved_revenue_cents"?formatBRL(q.data[k]):q.data[k].toLocaleString("pt-BR")}</p></Card>)}</div>}</div>;
}
