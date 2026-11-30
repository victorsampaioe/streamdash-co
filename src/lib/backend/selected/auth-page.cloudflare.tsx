import {Activity,Mail,LockKeyhole,ArrowRight,ShieldCheck,ServerIcon,Sparkles,Smartphone} from "lucide-react";
import {useNavigate,useSearch} from "@tanstack/react-router";
import {useEffect,useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {Card} from "@/components/ui/card";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {Button} from "@/components/ui/button";
import {backendConfig} from "@/lib/backend/mode";
import {CloudflareApiError,cloudflareApi,cloudflarePasswordLogin,requestCloudflareLoginLink,fetchCloudflareSession} from "@/lib/backend/cloudflare-client";
export default function AuthPage(){
 if(backendConfig.mode!=="cloudflare"||!backendConfig.apiBase)throw Error("Native backend unavailable");
 return <CloudflareAuthPage apiBase={backendConfig.apiBase}/>;
}
function CloudflareAuthPage({ apiBase }: { apiBase: string }) {
  const navigate = useNavigate();
  const { redirect } = useSearch({ from: "/auth" });
  const destination = redirect && /^\/app(?:\/|$)/.test(redirect) ? redirect : "/app";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [linkMode, setLinkMode] = useState(true);
  const capabilities=useQuery({queryKey:["cloudflare-auth-capabilities",apiBase],queryFn:async()=>{const c=await cloudflareApi<{mode:string;mailLink:boolean;password:boolean;productionReady:boolean}>(apiBase,"/auth/capabilities");if(c.mode!=="STAGING_PILOT"||c.productionReady!==false||typeof c.mailLink!=="boolean"||typeof c.password!=="boolean")throw Error("Configuração não validada.");return c;},retry:false,refetchInterval:30000});
  const useLink=capabilities.data?.password===true?(capabilities.data.mailLink===true?linkMode:false):true;
  const available=capabilities.data&&!capabilities.isError&&!capabilities.isPending&&(useLink?capabilities.data.mailLink:capabilities.data.password);
  useEffect(() => {
    let cancelled = false;
    void fetchCloudflareSession(apiBase).then(session => {
      if (session && !cancelled) void navigate({ to: destination, replace: true });
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [apiBase, destination, navigate]);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if(!available)return;
    setBusy(true); setMessage("");
    try {
      if (useLink) {
        await requestCloudflareLoginLink(apiBase, email);
        setMessage("Se o e-mail estiver habilitado, você receberá um link de acesso. Verifique sua caixa de entrada.");
      } else {
        await cloudflarePasswordLogin(apiBase, email, password);
        await navigate({ to: destination, replace: true });
      }
    } catch (error) {
      setMessage(error instanceof CloudflareApiError && error.status === 401 ? "E-mail ou senha inválidos." : "Acesso indisponível no momento. Tente novamente.");
    } finally { setPassword(""); setBusy(false); }
  }
  return <main className="min-h-dvh bg-background px-4 py-8 text-foreground sm:px-8 lg:flex lg:items-center lg:justify-center">
  <div className="mx-auto grid w-full max-w-[1040px] overflow-hidden rounded-[28px] border border-border bg-card shadow-xl lg:grid-cols-2">
   <section className="relative isolate overflow-hidden bg-gradient-to-br from-[#123c76] via-[#0c2550] to-[#081427] p-6 text-white sm:p-10"><div aria-hidden="true" className="absolute -right-24 -top-24 h-72 w-72 rounded-full border-[40px] border-sky-300/10"/><div className="relative"><div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-400/20"><Activity size={25}/></span><div><p className="text-xl font-extrabold tracking-tight">stream<span className="text-sky-300">monitor</span></p><p className="text-[10px] uppercase tracking-[.22em] text-sky-200/80">Workspace</p></div></div><h1 className="mt-8 text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl lg:mt-20">Sua operação.<br/>Em um só lugar.</h1><p className="mt-3 text-sm leading-relaxed text-slate-300">Organize seu monitoramento, suas ativações e suas ferramentas com praticidade.</p><div className="mt-8 hidden space-y-4 lg:block">{[{icon:ServerIcon,label:"Monitoramento de servidores"},{icon:Smartphone,label:"Ativação de aplicativos"},{icon:Sparkles,label:"Vitrine e artes"}].map(x=><div key={x.label} className="flex items-center gap-3 text-sm text-sky-100"><x.icon size={19}/>{x.label}</div>)}</div></div></section>
   <section className="p-6 sm:p-10"><p className="text-xs font-bold uppercase tracking-[.16em] text-sky-500">Acesso à plataforma</p><h2 className="mt-2 text-2xl font-bold">Bem-vindo de volta</h2><p className="mt-2 text-sm text-muted-foreground">Entre na sua conta para acessar o painel de testes.</p>
   <form className="mt-7 space-y-4" onSubmit={submit}><div className="space-y-2"><Label htmlFor="cf-email">Seu e-mail</Label><div className="relative"><Mail className="absolute left-3 top-3.5 text-muted-foreground" size={17}/><Input id="cf-email" type="email" placeholder="voce@exemplo.com" className="h-12 rounded-xl pl-10" required value={email} onChange={e=>setEmail(e.target.value)} autoComplete="username" maxLength={254}/></div></div>{!useLink&&<div className="space-y-2"><Label htmlFor="cf-password">Senha</Label><div className="relative"><LockKeyhole className="absolute left-3 top-3.5 text-muted-foreground" size={17}/><Input id="cf-password" className="h-12 rounded-xl pl-10" type="password" required value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" maxLength={72}/></div></div>}<Button className="h-12 w-full rounded-xl bg-blue-600 font-semibold text-white hover:bg-blue-500" disabled={busy||!available}>{busy?"Verificando...":useLink?"Enviar link de acesso":"Entrar"}<ArrowRight className="ml-2" size={17}/></Button></form>
   {capabilities.data?.password&&capabilities.data.mailLink&&<Button type="button" variant="outline" className="mt-3 w-full rounded-xl" disabled={busy} onClick={()=>{setLinkMode(v=>!v);setPassword("");setMessage("");}}>{useLink?"Entrar com senha":"Usar link de acesso"}</Button>}{capabilities.isError&&<p role="alert" className="mt-4 text-sm text-amber-500">Não foi possível verificar o acesso. <button type="button" className="underline" onClick={()=>void capabilities.refetch()}>Tentar novamente</button></p>}{message&&<p role="status" className="mt-4 rounded-xl border border-border bg-background p-3 text-sm">{message}</p>}
   <div className="mt-6 rounded-xl border border-border bg-background/50 p-3 text-xs leading-relaxed text-muted-foreground"><ShieldCheck className="mb-2 text-sky-500" size={19}/>Acesso de teste protegido. O cadastro e a recuperação de senha ainda não estão disponíveis neste ambiente.</div>
   </section></div></main>;
}
