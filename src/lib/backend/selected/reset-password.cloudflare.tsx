import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { backendConfig } from "@/lib/backend/mode";
import { CloudflareApiError, completeCloudflareRecovery, readFragmentToken, requestCloudflareRecovery } from "@/lib/backend/cloudflare-client";

export default function ResetPassword() {
  if (backendConfig.mode !== "cloudflare" || !backendConfig.apiBase) throw Error("Native backend unavailable");
  return <NativeReset apiBase={backendConfig.apiBase} />;
}

function NativeReset({ apiBase }: { apiBase: string }) {
  const navigate = useNavigate();
  const [token, setToken] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    setToken(readFragmentToken(window.location.hash));
    // Drop the one-time token from the address bar and history.
    if (window.location.hash) history.replaceState(null, "", window.location.pathname);
  }, []);
  async function request(e: React.FormEvent) {
    e.preventDefault(); setLoading(true);
    try { await requestCloudflareRecovery(apiBase, email); toast.success("Se o e-mail tiver conta, enviaremos um link de recuperação."); }
    catch (err) { toast.error(err instanceof CloudflareApiError && err.status === 503 ? "Recuperação indisponível no momento." : "Não foi possível enviar agora. Tente novamente."); }
    finally { setLoading(false); }
  }
  async function complete(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 6) return toast.error("Sua senha precisa ter pelo menos 6 caracteres.");
    if (password !== confirmation) return toast.error("As senhas digitadas são diferentes.");
    if (!token) return;
    setLoading(true);
    try { await completeCloudflareRecovery(apiBase, token, password); toast.success("Senha atualizada. Entre com a nova senha."); void navigate({ to: "/auth", replace: true }); }
    catch { toast.error("Link inválido ou expirado. Solicite um novo."); setToken(null); }
    finally { setLoading(false); }
  }
  return (
    <div className="min-h-screen grid-bg flex items-center justify-center p-4">
      <Card className="w-full max-w-md p-6">
        <h1 className="text-xl font-semibold mb-4">{token ? "Definir nova senha" : "Recuperar senha"}</h1>
        {token ? (
          <form onSubmit={complete} className="space-y-4">
            <div className="space-y-2"><Label>Nova senha</Label><Input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} /></div>
            <div className="space-y-2"><Label>Confirmar nova senha</Label><Input type="password" required minLength={6} value={confirmation} onChange={(e) => setConfirmation(e.target.value)} /></div>
            <Button type="submit" disabled={loading} className="w-full">{loading ? "Salvando..." : "Atualizar senha"}</Button>
          </form>
        ) : (
          <form onSubmit={request} className="space-y-4">
            <div className="space-y-2"><Label>E-mail da conta</Label><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            <Button type="submit" disabled={loading} className="w-full">{loading ? "Enviando..." : "Enviar link de recuperação"}</Button>
          </form>
        )}
      </Card>
    </div>
  );
}
