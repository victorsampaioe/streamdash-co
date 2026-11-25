import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { Activity, Eye, EyeOff, KeyRound, RefreshCw, Zap } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { backendConfig } from "@/lib/backend/mode";
import { CloudflareApiError, cloudflarePasswordLogin, requestCloudflareLoginLink, fetchCloudflareSession } from "@/lib/backend/cloudflare-client";
import { getSignupConfig } from "@/lib/signup.functions";
import { normalizeUsername, validateEmail, validatePassword, validateUsername } from "@/lib/signup-validation";
import { TurnstileWidget, resetTurnstile } from "@/components/auth/turnstile-widget";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { NewUserTelegramSupport } from "@/components/subscription/new-user-telegram-support";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { trackMetaCompleteRegistration } from "@/lib/meta-pixel";
import { trackPosthogEvent } from "@/lib/posthog-analytics";
import { readAttribution, readAttributionPlatform, readAttributionSource } from "@/lib/ad-attribution";
import {trackAcquisitionPage} from "@/lib/acquisition-page";
import {onConsentChange,readChoice} from "@/lib/consent";

const searchSchema = z.object({ redirect: z.string().optional(), ref: z.string().regex(/^[A-Za-z0-9]{4,16}$/).optional(), partner: z.string().regex(/^[a-z0-9][a-z0-9-]{1,47}$/).optional(), tab: z.enum(["signin","signup"]).optional() }).partial();

export const Route = createFileRoute("/auth")({
  validateSearch: searchSchema,
  head: () => ({ meta: [
    { title: "Entrar ou criar conta — StreamMonitor" },
    { name: "description", content: "Entre ou crie sua conta no StreamMonitor." },
    { property: "og:title", content: "Acesso — StreamMonitor" },
    { property: "og:description", content: "Entre ou crie sua conta no StreamMonitor." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: AuthPage,
});

type Availability = "idle" | "checking" | "available" | "taken" | "invalid";

function generatePassword() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$";
  const values = crypto.getRandomValues(new Uint32Array(14));
  return Array.from(values, (value) => alphabet[value % alphabet.length]).join("");
}

function AuthPage() {
  if (backendConfig.mode === "cloudflare" && backendConfig.apiBase) return <CloudflareAuthPage apiBase={backendConfig.apiBase} />;
  return <LegacyAuthPage />;
}

function CloudflareAuthPage({ apiBase }: { apiBase: string }) {
  const navigate = useNavigate();
  const { redirect } = useSearch({ from: "/auth" });
  const destination = redirect && /^\\/app(?:\\/|$)/.test(redirect) ? redirect : "/app";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [linkMode, setLinkMode] = useState(true);
  useEffect(() => {
    let cancelled = false;
    void fetchCloudflareSession(apiBase).then(session => {
      if (session && !cancelled) void navigate({ to: destination, replace: true });
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [apiBase, destination, navigate]);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setMessage("");
    try {
      if (linkMode) {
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
  return <main className="min-h-screen grid-bg flex items-center justify-center p-4"><Card className="w-full max-w-md p-6 space-y-4 border-border/60 bg-card/90"><h1 className="text-2xl font-bold">Stream Monitor</h1><p className="text-sm text-muted-foreground">Acesso Cloudflare — ambiente de migração restrito. Cadastro e recuperação de senha ainda não estão disponíveis neste ambiente.</p><form className="space-y-3" onSubmit={submit}><Label htmlFor="cf-email">E-mail</Label><Input id="cf-email" type="email" required value={email} onChange={e=>setEmail(e.target.value)} autoComplete="username" maxLength={254}/>{!linkMode && <><Label htmlFor="cf-password">Senha</Label><Input id="cf-password" type="password" required value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" maxLength={72}/></>}<Button className="w-full" disabled={busy}>{busy ? "Verificando..." : linkMode ? "Enviar link de acesso" : "Entrar com senha"}</Button></form><Button type="button" variant="outline" className="w-full" disabled={busy} onClick={()=>{setLinkMode(v=>!v);setPassword("");setMessage("");}}>{linkMode ? "Usar senha" : "Usar link de acesso"}</Button>{message && <p role="status" className="text-sm">{message}</p>}</Card></main>;
}

function LegacyAuthPage() {
  const navigate = useNavigate();
  const { redirect, ref, partner, tab: initialTab } = useSearch({ from: "/auth" });
  const safeRedirect = redirect && /^\/app(?:\/|$)/.test(redirect) ? redirect : "/app";
  const [tab, setTab] = useState(ref || partner || initialTab === "signup" ? "signup" : "signin");
  const [loading, setLoading] = useState(false);
  const [identity, setIdentity] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [quickMode, setQuickMode] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [availability, setAvailability] = useState<Availability>("idle");
  const [emailExists, setEmailExists] = useState(false);
  const [honeypot, setHoneypot] = useState("");
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [inAppBrowser, setInAppBrowser] = useState(false);
  useEffect(() => {
    setInAppBrowser(/Instagram|FBAN|FBAV|FB_IAB|Messenger/i.test(navigator.userAgent));
  }, []);

  const { data: signupConfig } = useQuery({ queryKey: ["signup-config"], queryFn: () => getSignupConfig(), staleTime: 30 * 60 * 1000 });
  useEffect(() => {
    if(tab!=="signup")return;
    void trackAcquisitionPage("signup");
    return onConsentChange(()=>void trackAcquisitionPage("signup"));
  },[tab]);
    const siteKey = signupConfig?.turnstileSiteKey ?? null;
  const passwordCheck = useMemo(() => validatePassword(password), [password]);
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => { if (data.user) navigate({ to: safeRedirect, replace: true }); });
  }, [navigate, safeRedirect]);

  useEffect(() => {
    if (tab !== "signup") return;
    const checked = validateUsername(username);
    if (!checked.ok) {
      setAvailability(username ? "invalid" : "idle");
      return;
    }
    setAvailability("checking");
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/public/account-availability", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username: checked.value }),
          signal: controller.signal,
        });
        if (!response.ok) { setAvailability("idle"); return; }
        const result = await response.json() as { usernameAvailable?: boolean };
        setAvailability(result.usernameAvailable === false ? "taken" : "available");
      } catch {
        if (!controller.signal.aborted) setAvailability("idle");
      }
    }, 650);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [tab, username]);

  useEffect(() => { setEmailExists(false); }, [email]);

  async function signIn(loginIdentity = identity, loginPassword = password) {
    const response = await fetch("/api/public/login", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ identifier: loginIdentity, password: loginPassword }),
    });
    const result = await response.json() as { error?: string; code?: string; session?: { access_token: string; refresh_token: string } };
    if (result.code === "email_not_confirmed") {
      const typed = loginIdentity.trim().toLowerCase();
      navigate({ to: "/verify-email", search: typed.includes("@") ? { email: typed } : {} });
    }
    if (!response.ok || !result.session) throw new Error(result.error ?? "Usuário ou senha incorretos.");
    const { error } = await supabase.auth.setSession(result.session);
    if (error) throw new Error("Não conseguimos entrar agora. Tente novamente.");
  }

  async function handleSignIn(event: React.FormEvent) {
    event.preventDefault(); setLoading(true);
    try {
      await signIn();
      void trackPosthogEvent("sm_login_completed");
      toast.success("Bem-vindo de volta");
      let destination=safeRedirect;
      if(safeRedirect==="/app"){
        const {data:{user}}=await supabase.auth.getUser();
        if(user){
          const [membership,roles]=await Promise.all([
            supabase.from("app_partner_members" as any).select("partner_id").eq("user_id",user.id).limit(1),
            supabase.from("user_roles").select("role").eq("user_id",user.id)
          ]);
          const alsoManagesService=(roles.data||[]).some(r=>["admin","reseller","sub_reseller"].includes(r.role));
          if(membership.data?.length&&!alsoManagesService)destination="/app/parceiro-aplicativo";
        }
      }
      navigate({to:destination,replace:true});
    }
    catch (error) { toast.error(error instanceof Error ? error.message : "Não conseguimos entrar agora."); }
    finally { setLoading(false); }
  }

  const signupStartedRef = useRef(false);
  function markSignupStarted() {
    if (signupStartedRef.current) return;
    signupStartedRef.current = true;
    if (readChoice("advertising")==="granted")
      window.__lovableEvents?.track?.("project.signup_started", { source: readAttributionSource() });
    void trackPosthogEvent("sm_signup_started");
  }

  async function handleSignUp(event: React.FormEvent) {
    event.preventDefault();
    const usernameCheck = validateUsername(username);
    if (!usernameCheck.ok) return toast.error(usernameCheck.error);
    const emailCheck = validateEmail(email);
    if (!emailCheck.ok) return toast.error("Digite um e-mail válido.");
    if (!passwordCheck.ok) return toast.error(passwordCheck.error);
    if (password !== confirmPassword) return toast.error("As senhas digitadas são diferentes.");
    if (availability === "taken") return toast.error("Este usuário já está cadastrado.");
    if (signupConfig?.captchaSetupIssue) return toast.error("O cadastro está temporariamente indisponível. Entre em contato com o suporte.");
    if (siteKey && !turnstileToken) return toast.error(inAppBrowser ? "Confirme o desafio de segurança. Se ele não abrir, use o menu do Instagram ou Facebook e escolha Abrir no navegador." : "Conclua a verificação de segurança antes de continuar.");
    if (loading) return;
    setLoading(true);
    try {
      const requestId = crypto.randomUUID();
      const response = await fetch("/api/public/signup", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: usernameCheck.value, email: emailCheck.value, password, referralCode: partner ? undefined : ref?.toUpperCase(), partnerSlug: partner, turnstileToken, company_website: honeypot, requestId, attribution: readAttribution() }),
      });
      const result = await response.json() as { ok?: boolean; error?: string; code?: string; registrationEventId?: string; needsEmailConfirmation?: boolean };
      if (!response.ok) {
        if (result.code === "email_exists") setEmailExists(true);
        if (result.code === "password_weak") setShowPassword(true);
        throw new Error(result.error ?? "Não conseguimos criar sua conta agora. Tente novamente em alguns segundos.");
      }
      // Conta criada pelo servidor: único ponto que conta como cadastro concluído.
      if (readChoice("advertising")==="granted")
        window.__lovableEvents?.track?.("project.signup_completed", { source: readAttributionSource(), platform: readAttributionPlatform(), pending_activation: Boolean(result.needsEmailConfirmation) });
      if (result.ok && result.registrationEventId) void trackMetaCompleteRegistration(result.registrationEventId);
      void trackPosthogEvent("sm_signup_completed");
      if (result.needsEmailConfirmation) {
        toast.success("Conta criada! Confira seu e-mail para confirmar o acesso.");
        // Both registration modes must confirm email before entering the panel.
        setPassword("");
        setConfirmPassword("");
        navigate({ to: "/verify-email", search: { email: emailCheck.value }, replace: true });
        return;
      }
      try {
        await signIn(emailCheck.value, password);
        setIdentity(emailCheck.value);
        setPassword("");
        setConfirmPassword("");
        toast.success("Sua conta foi criada com sucesso!");
        navigate({ to: "/app", replace: true });
      } catch {
        setIdentity(emailCheck.value);
        setTab("signin");
        toast.success("Conta criada! Entre com seus novos dados para continuar.");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Não conseguimos criar sua conta agora.";
      // No modo acesso rápido o erro também precisa ser mostrado: ocultar
      // a falha dava a impressão de botão travado e incentivava novos cliques.
      toast.error(message);
      setTurnstileToken(null);
      resetTurnstile();
    } finally { setLoading(false); }
  }

  async function suggestUsername() {
    if (generating) return;
    setGenerating(true);
    setQuickMode(true);
    const suggestedPassword = generatePassword();
    setPassword(suggestedPassword);
    setConfirmPassword(suggestedPassword);
    setShowPassword(true);
    try {
      const response = await fetch("/api/public/account-availability", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ suggest: true }),
      });
      if (!response.ok) throw new Error("suggestion failed");
      const result = await response.json() as { suggestion?: string };
      const fallback = `cliente${crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000}`;
      setUsername(result.suggestion ?? fallback);
      toast.success("Usuário e senha sugeridos. Confira e guarde sua senha antes de concluir o cadastro.");
    } catch {
      setUsername(`cliente${crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000}`);
      toast.message("Acesso sugerido. Confirme se o nome de usuário está disponível.");
    } finally { setGenerating(false); }
  }

  async function handleReset(emailToReset = identity) {
    const checked = validateEmail(emailToReset);
    if (!checked.ok) return toast.error("Digite seu e-mail para recuperar a senha.");
    const { error } = await supabase.auth.resetPasswordForEmail(checked.value, { redirectTo: `${window.location.origin}/reset-password` });
    if (error) return toast.error("Não conseguimos enviar o link agora. Tente novamente.");
    toast.success("Enviamos um link de recuperação para seu e-mail.");
  }

  return <AuthShell><Card className="p-6 border-border/60 bg-card/90">
    <Tabs value={tab} onValueChange={setTab}>
      <TabsList className="grid grid-cols-2 w-full mb-6"><TabsTrigger value="signin">Entrar</TabsTrigger><TabsTrigger value="signup">Criar conta</TabsTrigger></TabsList>
      <TabsContent value="signin"><form onSubmit={handleSignIn} className="space-y-4">
        <Field label="Usuário ou e-mail"><Input required autoComplete="username" value={identity} onChange={(event) => setIdentity(event.target.value)} placeholder="seu usuário ou e-mail" /></Field>
        <PasswordField value={password} setValue={setPassword} show={showPassword} setShow={setShowPassword} />
        <Button type="button" variant="link" onClick={() => handleReset()} className="h-auto p-0 text-xs text-muted-foreground">Esqueci minha senha</Button>
        <Button type="submit" disabled={loading} className="w-full">{loading ? "Entrando..." : "Entrar"}</Button>
      </form></TabsContent>
      <TabsContent value="signup"><form onSubmit={handleSignUp} onFocusCapture={markSignupStarted} className="space-y-4">
        <div><h1 className="text-xl font-bold">Criar sua conta</h1><p className="mt-1 text-sm text-muted-foreground">{ref ? "Seu convite libera 2 dias de teste grátis." : "Crie sua conta grátis e conheça o painel e os recursos antes de assinar."}</p>{ref && <p className="mt-2 rounded-lg border border-blue-500/25 bg-blue-500/10 p-3 text-xs text-blue-500">🎁 Convite <strong>{ref.toUpperCase()}</strong> aplicado! Ganhe <strong>2 dias de teste grátis</strong> ao criar sua conta. Quem te indicou ganha 30% em créditos nas suas renovações pagas.</p>}</div>
        <Field label="Usuário"><Input required autoComplete="username" maxLength={24} value={username} onChange={(event) => setUsername(normalizeUsername(event.target.value))} placeholder="como quer ser chamado" /><AvailabilityLine state={availability} /></Field>
        <Field label="E-mail"><Input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="voce@empresa.com" />{emailExists && <div className="mt-2 text-xs text-destructive">Já encontramos uma conta com esse e-mail. <button type="button" className="underline" onClick={() => { setIdentity(email); setTab("signin"); }}>Entrar</button> ou <button type="button" className="underline" onClick={() => { setIdentity(email); handleReset(email); }}>recuperar senha</button>.</div>}</Field>
        <PasswordField value={password} setValue={setPassword} show={showPassword} setShow={setShowPassword} newAccount />
        <Field label="Confirmar senha"><Input required type={showPassword ? "text" : "password"} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />{confirmPassword && <StatusLine ok={passwordsMatch} good="As senhas conferem" bad="As senhas não conferem" />}</Field>
        {password && <StatusLine ok={passwordCheck.ok} good="Senha válida" bad={passwordCheck.ok ? "" : passwordCheck.error} />}
        <div aria-hidden="true" className="absolute left-[-9999px] h-0 w-0 overflow-hidden"><label htmlFor="company_website">Company website</label><input id="company_website" tabIndex={-1} autoComplete="off" value={honeypot} onChange={(event) => setHoneypot(event.target.value)} /></div>
        {inAppBrowser && <p className="rounded-lg border border-blue-500/25 bg-blue-500/10 p-3 text-xs text-blue-200">
          Você está no navegador interno do Instagram/Facebook. O cadastro funciona normalmente aqui. Se a verificação de segurança não carregar, abra esta mesma página no Safari ou Chrome pelo menu do aplicativo. Não é preciso aceitar cookies de publicidade.
        </p>}
        {signupConfig?.captchaSetupIssue && <p role="alert" className="rounded-md border border-destructive/30 p-3 text-xs text-destructive">A verificação de segurança está em manutenção. O suporte precisa concluir a configuração.</p>}
        {siteKey && <TurnstileWidget siteKey={siteKey} onToken={setTurnstileToken} />}
        <Button type="submit" disabled={loading || availability === "taken" || !passwordsMatch} className="w-full">{loading ? "Criando..." : "CRIAR MINHA CONTA"}</Button>
        <div className="border-t border-border pt-4 space-y-3"><Button type="button" variant="outline" className="w-full" disabled={generating || loading} onClick={suggestUsername}><Zap className="h-4 w-4" /> {generating ? "Gerando acesso..." : "Criar acesso rápido"}</Button>{quickMode && <Button type="button" variant="ghost" className="w-full" onClick={() => { const next = generatePassword(); setPassword(next); setConfirmPassword(next); setShowPassword(true); }}><KeyRound className="h-4 w-4" /> Gerar senha segura</Button>}</div>
        <p className="text-center text-sm text-muted-foreground">Já possui conta? <button type="button" onClick={() => setTab("signin")} className="font-medium text-primary">Entrar</button></p>
      </form></TabsContent>
    </Tabs>
  </Card></AuthShell>;
}

function AuthShell({ children }: { children: React.ReactNode }) { return <main className="min-h-screen grid-bg flex items-center justify-center p-4"><div className="w-full max-w-md"><Link to="/" className="flex items-center gap-2 justify-center mb-8 text-foreground"><Activity className="h-6 w-6 text-primary" /><span className="font-bold text-xl">stream<span className="text-primary">monitor</span></span></Link>{children}<div className="mt-4"><NewUserTelegramSupport compact/></div></div></main>; }
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <div className="space-y-2"><Label>{label}</Label>{children}</div>; }
function PasswordField({ value, setValue, show, setShow, newAccount = false }: { value: string; setValue: (value: string) => void; show: boolean; setShow: (value: boolean) => void; newAccount?: boolean }) { return <Field label="Senha"><div className="relative"><Input required minLength={newAccount ? 8 : 6} type={show ? "text" : "password"} autoComplete={newAccount ? "new-password" : "current-password"} value={value} onChange={(event) => setValue(event.target.value)} className="pr-10" placeholder={newAccount ? "Mínimo de 8 caracteres" : "Sua senha"} /><Button type="button" variant="ghost" size="icon" aria-label={show ? "Ocultar senha" : "Mostrar senha"} onClick={() => setShow(!show)} className="absolute right-0 top-0"><span className="sr-only">{show ? "Ocultar senha" : "Mostrar senha"}</span>{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button></div></Field>; }
function StatusLine({ ok, good, bad }: { ok: boolean; good: string; bad: string }) { return <p className={ok ? "text-xs text-success" : "text-xs text-destructive"}>{ok ? `✓ ${good}` : `✕ ${bad}`}</p>; }
function AvailabilityLine({ state }: { state: Availability }) { if (state === "idle") return null; if (state === "checking") return <p className="text-xs text-muted-foreground flex items-center gap-1"><RefreshCw className="h-3 w-3 animate-spin" /> Verificando...</p>; if (state === "available") return <StatusLine ok good="Usuário disponível" bad="" />; if (state === "taken") return <StatusLine ok={false} good="" bad="Este usuário já existe" />; return <StatusLine ok={false} good="" bad="Use 3 a 24 letras, números ou sublinhado" />; }