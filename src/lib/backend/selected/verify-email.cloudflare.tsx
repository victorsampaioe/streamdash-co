import { Link, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { MailCheck, Activity } from "lucide-react";
import { backendConfig } from "@/lib/backend/mode";
import { requestCloudflareSignup } from "@/lib/backend/cloudflare-client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { NewUserTelegramSupport } from "@/components/subscription/new-user-telegram-support";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

export default function VerifyEmail() {
  if (backendConfig.mode !== "cloudflare" || !backendConfig.apiBase) throw Error("Native backend unavailable");
  const apiBase = backendConfig.apiBase;
  const { email: emailFromUrl } = useSearch({ from: "/verify-email" });
  const [email, setEmail] = useState(emailFromUrl ?? "");
  const [loading, setLoading] = useState(false);

  async function resend() {
    if (!email) return toast.error("Informe o e-mail cadastrado");
    setLoading(true);
    try { await requestCloudflareSignup(apiBase, email); }
    catch { setLoading(false); return toast.error("Não foi possível reenviar agora. Tente novamente."); }
    setLoading(false);
    toast.success("Se o cadastro estiver pendente, enviamos um novo link de confirmação.");
  }

  return (
    <div className="min-h-screen grid-bg flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <Link to="/" className="flex items-center gap-2 justify-center mb-8 text-foreground">
          <Activity className="h-6 w-6 text-primary" />
          <span className="font-bold text-xl tracking-tight">stream<span className="text-primary">monitor</span></span>
        </Link>
        <Card className="p-8 border-border/60 backdrop-blur bg-card/80 text-center space-y-6">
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
        <div className="mt-4"><NewUserTelegramSupport compact/></div>
      </div>
    </div>
  );
}
