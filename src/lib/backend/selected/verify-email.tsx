import { Link, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { MailCheck, Activity } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { WelcomeDemoIntro } from "@/components/subscription/welcome-demo-intro";
import { NewUserTelegramSupport } from "@/components/subscription/new-user-telegram-support";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

export default function VerifyEmail() {
  const { email: emailFromUrl } = useSearch({ from: "/verify-email" });
  const [email, setEmail] = useState(emailFromUrl ?? "");
  const [loading, setLoading] = useState(false);

  async function resend() {
    if (!email) return toast.error("Informe o e-mail cadastrado");
    setLoading(true);
    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: `${window.location.origin}/app` },
    });
    setLoading(false);
    if (error) return toast.error(error.message);
    toast.success("E-mail de verificação reenviado");
  }

  return (
    <div className="min-h-screen grid-bg flex items-center justify-center p-4">
      <div className="w-full max-w-4xl">
        <Link to="/" className="flex items-center gap-2 justify-center mb-8 text-foreground">
          <Activity className="h-6 w-6 text-primary" />
          <span className="font-bold text-xl tracking-tight">stream<span className="text-primary">monitor</span></span>
        </Link>
        <Card id="confirmar-email" className="mx-auto max-w-md p-6 sm:p-8 border-border/60 backdrop-blur bg-card/80 text-center space-y-6">
          <div className="mx-auto h-14 w-14 rounded-full bg-primary/10 flex items-center justify-center">
            <MailCheck className="h-7 w-7 text-primary" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold">Verifique seu e-mail</h1>
            <p className="text-sm text-muted-foreground">
              Enviamos um link de confirmação para <strong>{email || "seu e-mail"}</strong>. Clique no link para ativar sua conta.
            </p>
          </div>
          <div className="space-y-3 text-left">
            <Label>Não recebeu?</Label>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="seu@email.com" />
            <Button onClick={resend} disabled={loading} className="w-full">
              {loading ? "Reenviando..." : "Reenviar e-mail de verificação"}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Já verificou? <Link to="/auth" className="text-primary hover:underline">Fazer login</Link>
          </p>
        </Card>
        <div className="mt-8 space-y-4"><p className="text-center text-sm text-muted-foreground">Enquanto confirma seu e-mail, conheça os recursos. Depois, você poderá adicionar seu WhatsApp se quiser ativar aplicativos por lá.</p><WelcomeDemoIntro activationHref="/ativacao-de-aplicativos#catalogo" bannersHref="#previa-banners" subscriptionHref="#confirmar-email" showPlan={false}/><section id="previa-banners" className="scroll-mt-4 rounded-2xl border border-border bg-card p-4"><h2 className="text-lg font-bold">Exemplos de banners</h2><div className="mt-3 grid grid-cols-3 gap-2 sm:gap-4">{[{title:"Filmes e séries",src:"/examples/vitrine-banner-lancamento-20261115.jpg"},{title:"Futebol",src:"/examples/demo-jogos-do-dia.jpg"},{title:"Basquete",src:"/examples/demo-basquete.jpg"}].map(item=><div key={item.title} className="min-w-0"><img src={item.src} alt={"Exemplo de "+item.title} loading="lazy" className="aspect-[4/5] w-full rounded-lg object-contain bg-slate-950"/><p className="mt-1 text-xs font-semibold text-muted-foreground">{item.title}</p></div>)}</div><p className="mt-3 text-xs text-muted-foreground">Artes ilustrativas. A criação personalizada está disponível aos assinantes.</p></section></div><div className="mx-auto mt-4 max-w-md"><NewUserTelegramSupport compact/></div>
      </div>
    </div>
  );
}
