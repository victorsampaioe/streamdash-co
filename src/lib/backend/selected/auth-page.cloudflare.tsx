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
  return <main className="min-h-screen grid-bg flex items-center justify-center p-4"><Card className="w-full max-w-md p-6 space-y-4 border-border/60 bg-card/90"><h1 className="text-2xl font-bold">Stream Monitor</h1><p className="text-sm text-muted-foreground">Acesso Cloudflare — ambiente de migração restrito. Cadastro e recuperação de senha ainda não estão disponíveis neste ambiente.</p><form className="space-y-3" onSubmit={submit}><Label htmlFor="cf-email">E-mail</Label><Input id="cf-email" type="email" required value={email} onChange={e=>setEmail(e.target.value)} autoComplete="username" maxLength={254}/>{!useLink && <><Label htmlFor="cf-password">Senha</Label><Input id="cf-password" type="password" required value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" maxLength={72}/></>}<Button className="w-full" disabled={busy||!available}>{busy ? "Verificando..." : useLink ? "Enviar link de acesso" : "Entrar com senha"}</Button></form>{capabilities.data?.password&&capabilities.data.mailLink&&<Button type="button" variant="outline" className="w-full" disabled={busy} onClick={()=>{setLinkMode(v=>!v);setPassword("");setMessage("");}}>{useLink ? "Usar senha" : "Usar link de acesso"}</Button>}{capabilities.isError&&<p role="alert" className="text-sm">Não foi possível verificar o serviço de autenticação. <button type="button" className="underline" onClick={()=>void capabilities.refetch()}>Tentar novamente</button></p>}{message && <p role="status" className="text-sm">{message}</p>}</Card></main>;
}

