import { NatalPromoAdmin } from "@/components/admin/natal-promo-admin";
import { WelcomeArtAdmin } from "@/components/admin/welcome-art-admin";
import {WalletCourtesyDialog} from "@/components/admin/wallet-courtesy-dialog";
import {getAdminMonthlyReceipts} from "@/lib/operations-finance.functions";
import {ApiRenewalsPanel} from "@/components/admin/api-renewals-panel";
import { NewsVitrinePanel } from "@/components/admin/news-vitrine-panel";
import { useNavigate, redirect, Link } from "@tanstack/react-router";
import { ShoppingBag } from "lucide-react";

import { useMemo, useState, useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import {
  Activity,
  BadgeCheck,
  CalendarClock,
  CircleDollarSign,
  Crown,
  Gift,
  Search,
  Send,
  ServerCog,
  ShieldCheck,
  TrendingUp,
  UserPlus,
  Users,
  XCircle,
  Sparkles,
} from "lucide-react";


import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { formatBRL } from "@/lib/payments";
import { cn } from "@/lib/utils";
import { broadcastTelegram } from "@/lib/telegram-broadcast.functions";
import { broadcastVitrineFootballLaunch } from "@/lib/telegram-football-launch.functions";
import { FOOTBALL_3MODELS_ANNOUNCEMENT } from "@/lib/telegram-football-launch-copy";
import { verifyCustomerPix } from "@/lib/payment-recovery.functions";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PausedServersPanel } from "@/components/admin/paused-servers-panel";
import { RadarAdminPanel } from "@/components/admin/radar-admin-panel";
import { RadarClustersPanel } from "@/components/admin/radar-clusters-panel";
import { ReactivationPanel } from "@/components/admin/reactivation-panel";
import {ConversionAdmin} from "@/components/subscription/whatsapp-conversion";
import { CircuitBreakerPanel } from "@/components/admin/circuit-breaker-panel";
import { MonitorHealthPanel } from "@/components/admin/monitor-health-panel";
import { SignupSecurityPanel } from "@/components/admin/signup-security-panel";
import { AcquisitionPanel } from "@/components/admin/acquisition-panel";

import { UserCog, History, PlusCircle, UserCheck, UserRoundCog, Settings2, Trash2, ShoppingBag as StoreIcon, Wallet, ExternalLink, Zap } from "lucide-react";



import { StorageReportCard } from "@/components/storage-report-card";
import { AlertCircle } from "lucide-react";

import { convertToReseller } from "@/lib/reseller-conversion.functions";
import { updateReseller } from "@/lib/reseller-update.functions";
import { deleteUserAdmin } from "@/lib/admin-actions.functions";
import { updateClientAdmin } from "@/lib/admin-client-update.functions";


import { isAdminMaster } from "@/lib/permissions";

export async function requireAdmin() {
    const { supabase } = await import("@/integrations/supabase/client");
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw redirect({ to: "/auth" });
    
    // ADMIN MASTER bypass
    if (isAdminMaster(user.email)) return;
    
    const { data: isAdmin, error } = await supabase.rpc("has_role", { 
      _user_id: user.id, 
      _role: "admin" 
    });
    
    if (error || !isAdmin) {
      throw redirect({ to: "/app" });
    }
}


type AdminUser = {
  id: string;
  email: string | null;
  full_name: string | null;
  phone: string | null;
  created_at: string;
  is_admin: boolean;
  is_reseller: boolean;
  credits: number;
  parent_id: string | null;
  owner_id: string | null;
  plan: "trial" | "monthly" | "yearly" | "reseller" | "basic" | null;
  status: "trial" | "active" | "expired" | "cancelled" | "approved" | null;
  expires_at: string | null;
  days_remaining: number | null;
  total_paid_cents: number;
  last_payment_at: string | null;
};

type StatsRow = {
  total_users: number;
  new_users_7d: number;
  new_users_30d: number;
  signups_today: number;
  signups_pending_today?: number;
  new_paid_today: number;
  trial_active: number;
  paid_active: number;
  paid_resellers_active?: number;
  paying_active_unique?: number;
  paying_total_unique?: number;
  expired: number;
  cancelled: number;
  expiring_7d: number;
  monthly_subs: number;
  yearly_subs: number;
  payments_pending: number;
  payments_approved_total: number;
  revenue_cents_total: number;
  revenue_cents_30d: number;
  revenue_cents_7d: number;
  total_servers: number;
  servers_online: number;
  servers_warning: number;
  servers_offline: number;
  servers_unverified: number;
  servers_paused: number;
  paused_owners: number;
};

type FilterKey = "all" | "paid" | "trial" | "expired" | "admin" | "reseller" | "client";

function MonthlyReceipts(){
  const currentYear=Number(new Intl.DateTimeFormat("en",{timeZone:"America/Fortaleza",year:"numeric"}).format(new Date()));
  const [year,setYear]=useState(currentYear);
  const load=useServerFn(getAdminMonthlyReceipts);
  const q=useQuery({queryKey:["admin-monthly-receipts",year],queryFn:()=>load({data:{year}}),staleTime:15000,refetchInterval:60000,refetchOnWindowFocus:true,retry:1});
  const d=q.data;
  const monthName=(value:string)=>new Intl.DateTimeFormat("pt-BR",{month:"long",timeZone:"UTC"}).format(new Date(value+"-15T12:00:00Z"));
  const current=d?.months.find(m=>m.month===d.currentMonth);
  const max=Math.max(1,...(d?.months.map(m=>m.receivedCents)??[]));
  return <Card className="space-y-5 border-primary/25 p-4 sm:p-6">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 className="flex items-center gap-2 text-lg font-bold"><CircleDollarSign className="h-5 w-5 text-emerald-400"/> Recebimentos por mês</h2><p className="mt-1 text-xs text-muted-foreground">Assinaturas pagas por mês-calendário · horário de Brasília</p></div>
      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" size="sm" disabled={year<=2020} aria-label="Ano anterior" onClick={()=>setYear(v=>v-1)}>‹</Button>
        <select aria-label="Ano dos recebimentos" className="rounded-lg border bg-background px-3 py-2 text-sm font-semibold" value={year} onChange={e=>setYear(Number(e.target.value))}>{Array.from({length:currentYear+2-2020},(_,i)=>currentYear+1-i).map(y=><option key={y} value={y}>{y}</option>)}</select>
        <Button type="button" variant="outline" size="sm" disabled={year>=currentYear+1} aria-label="Próximo ano" onClick={()=>setYear(v=>v+1)}>›</Button>
        <Button type="button" variant="outline" size="sm" disabled={q.isFetching} onClick={()=>void q.refetch()}>{q.isFetching?"Atualizando…":"Atualizar"}</Button>
      </div>
    </div>
    {q.isPending?<p role="status" className="text-sm text-muted-foreground">Consultando pagamentos confirmados...</p>:q.isError?<p role="alert" className="text-sm text-destructive">Não foi possível carregar os recebimentos. Tente atualizar.</p>:d&&<>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4"><p className="text-xs text-muted-foreground">{current?"Recebido em "+monthName(current.month):"Total recebido em "+year}</p><p className="mt-1 text-3xl font-bold tabular-nums text-emerald-400">{formatBRL(current?.receivedCents??d.totalCents)}</p><p className="mt-1 text-xs text-muted-foreground">{current?.paymentCount??d.paymentCount} pagamentos confirmados</p></div>
        <div className="rounded-xl border bg-muted/20 p-4"><p className="text-xs text-muted-foreground">Acumulado no ano · {year}</p><p className="mt-1 text-2xl font-bold tabular-nums">{formatBRL(d.totalCents)}</p><p className="mt-1 text-xs text-muted-foreground">{d.paymentCount} pagamentos confirmados</p></div>
      </div>
      <div className="grid grid-cols-1 gap-2 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {d.months.map(m=>{const future=m.month>d.currentMonth,active=m.month===d.currentMonth;return <div key={m.month} className={cn("min-w-0 space-y-2 rounded-xl border p-3",active?"border-emerald-500/50 bg-emerald-500/5":"bg-background/50")}>
          <div className="flex items-center justify-between gap-2"><span className="capitalize text-sm font-semibold">{monthName(m.month)}</span>{active&&<span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">Atual</span>}</div>
          <div className="text-lg font-bold tabular-nums">{future?"—":formatBRL(m.receivedCents)}</div>
          <p className="text-xs text-muted-foreground">{future?"Mês futuro":m.paymentCount+" pagamentos"}</p>
          <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-emerald-500/70" style={{width:(m.receivedCents/max*100)+"%"}}/></div>
        </div>})}
      </div>
      {d.invalidRows>0&&<p role="alert" className="text-xs text-amber-400">Atenção: {d.invalidRows} registros inválidos foram excluídos. Consulte o histórico de pagamentos.</p>}
      <p className="text-xs leading-5 text-muted-foreground">Valores brutos efetivamente pagos em assinaturas aprovadas, antes de taxas do gateway. Não inclui ativações de aplicativos, créditos de carteira ou pagamentos pendentes. Meses futuros não representam previsão. Atualizado em {new Date(d.updatedAt).toLocaleString("pt-BR",{timeZone:"America/Fortaleza"})}.</p>
    </>}
  </Card>;
}

export default function AdminPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterKey>("all");
  const [adminTab,setAdminTab]=useState("overview");
  useEffect(()=>{const sync=()=>{if(window.location.hash==="#noticias")setAdminTab("news-vitrine");if(window.location.hash==="#artes-demonstracao")setAdminTab("welcome-arts");if(window.location.hash==="#gerador-natal"||window.location.hash==="#gerador-promocoes")setAdminTab("natal-promo");};sync();window.addEventListener("hashchange",sync);return ()=>window.removeEventListener("hashchange",sync)},[]);

  // Check admin role explicitly before anything else
  const adminCheckQ = useQuery({
    queryKey: ["is-admin"],
    staleTime: 1000 * 60 * 5, // 5 mins
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        console.warn("Admin check: No user found");
        return false;
      }
      
      // ADMIN MASTER bypass
      if (user.email === "victorsampaio133@gmail.com") return true;

      const { data, error } = await supabase.rpc("has_role", { _user_id: user.id, _role: "admin" });
      if (error) {
        console.error("Admin role check error:", error);
        throw error;
      }
      console.log("Admin check result for", user.email, ":", data);
      return !!data;
    },
  });

  const isAdmin = adminCheckQ.data === true;

  // Debug logs
  useEffect(() => {
    if (adminCheckQ.isSuccess) {
      console.log("Admin verification finished:", adminCheckQ.data);
    }
    if (adminCheckQ.isError) {
      console.error("Admin verification failed:", adminCheckQ.error);
    }
  }, [adminCheckQ.isSuccess, adminCheckQ.isError, adminCheckQ.data, adminCheckQ.error]);

  useEffect(() => {
    if (adminCheckQ.isSuccess && !isAdmin) {
      console.warn("User is not admin, redirecting...");
      toast.error("Acesso negado: você não tem permissão de administrador.");
    }
  }, [adminCheckQ.isSuccess, isAdmin]);

  const statsQ = useQuery({
    queryKey: ["admin-stats"],
    enabled: isAdmin,
    retry: 1,
    staleTime: 0,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      console.log("Fetching admin stats...");
      const { data, error } = await supabase.rpc("get_admin_stats");
      if (error) {
        console.error("Admin stats error:", error);
        throw error;
      }
      return data as unknown as StatsRow;
    },
  });

  const usersQ = useQuery({
    queryKey: ["admin-users"],
    enabled: isAdmin,
    retry: 1,
    staleTime: 0,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      console.log("Fetching admin users...");
      const { data, error } = await supabase.rpc("get_admin_users_v2");
      if (error) {
        console.error("Admin users error:", error);
        throw error;
      }
      return (data ?? []) as any[];
    },
  });

  const toggleAdmin = useMutation({
    mutationFn: async ({ userId, makeAdmin }: { userId: string; makeAdmin: boolean }) => {
      if (makeAdmin) {
        const { error } = await supabase.from("user_roles").insert({ user_id: userId, role: "admin" });
        if (error && !error.message.includes("duplicate")) throw error;
      } else {
        const { error } = await supabase.from("user_roles").delete().eq("user_id", userId).eq("role", "admin");
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-users"] });
      qc.invalidateQueries({ queryKey: ["admin-stats"] });
      toast.success("Papel atualizado");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const s = statsQ.data;
  const users = usersQ.data ?? [];

  const filtered = useMemo(() => {
    const now = Date.now();
    return users.filter((u) => {
      if (filter === "paid" && !(u.status === "active" && u.expires_at && new Date(u.expires_at).getTime() > now)) return false;
      if (filter === "trial" && !(u.status === "trial" && u.expires_at && new Date(u.expires_at).getTime() > now)) return false;
      if (filter === "expired" && !(u.expires_at && new Date(u.expires_at).getTime() <= now)) return false;
      if (filter === "admin" && !u.is_admin) return false;
      if (filter === "reseller" && !(u as any).is_reseller) return false;
      if (filter === "client" && (u as any).is_reseller) return false;
      if (search) {
        const q = search.toLowerCase();
        if (!(u.email?.toLowerCase().includes(q) || u.full_name?.toLowerCase().includes(q) || u.phone?.toLowerCase().includes(q))) return false;
      }
      return true;
    });
  }, [users, filter, search]);

  if (adminCheckQ.isLoading) {
    return <div className="p-8 text-center text-muted-foreground animate-pulse">Verificando permissões...</div>;
  }

  if (adminCheckQ.isError) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center space-y-4">
        <AlertCircle className="h-12 w-12 text-destructive" />
        <h1 className="text-xl font-bold">Erro ao verificar permissões</h1>
        <p className="text-muted-foreground max-w-sm">
          {adminCheckQ.error instanceof Error ? adminCheckQ.error.message : "Não foi possível confirmar seu acesso administrativo."}
        </p>
        <Button onClick={() => adminCheckQ.refetch()}>Tentar novamente</Button>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center space-y-4">
        <AlertCircle className="h-12 w-12 text-muted-foreground" />
        <h1 className="text-xl font-bold">Acesso restrito</h1>
        <p className="text-muted-foreground">Esta área é exclusiva para administradores.</p>
        <div className="bg-muted p-3 rounded-md text-xs font-mono max-w-sm overflow-auto text-left">
          Status: {adminCheckQ.status}<br/>
          Data: {JSON.stringify(adminCheckQ.data)}<br/>
          IsAdminVar: {isAdmin ? "true" : "false"}<br/>
          User: {adminCheckQ.data === false ? "Não encontrado ou não admin" : "Verificando..."}
        </div>
        <Button onClick={() => navigate({ to: "/app" })}>Voltar ao painel</Button>
      </div>
    );
  }



  return (
    <div className="space-y-6 sm:space-y-8 [&_[data-slot=card]]:rounded-2xl [&_[data-slot=card]]:border-border/65 [&_[data-slot=card]]:shadow-sm">
      <Button variant="outline" className="w-full sm:w-auto gap-2 border-primary/40" onClick={()=>{setAdminTab("news-vitrine");window.history.replaceState(window.history.state,"","#noticias");document.getElementById("admin-news-anchor")?.scrollIntoView({behavior:"smooth",block:"start"})}}><Sparkles className="h-4 w-4"/>Vitrine de Notícias · Beta Admin</Button>
      <div data-section="Administração" className="sm-workspace-header sm-section-hero">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary"><ShieldCheck className="h-7 w-7" /></div>
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-[.18em] text-primary">Administração / Visão executiva</p>
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Central de controle</h1>
            <p className="text-sm text-muted-foreground">Usuários, infraestrutura, assinaturas e operação em um só lugar.</p>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-border bg-background/70 px-4 py-3">
          <Activity className="h-4 w-4 text-primary" />
          <span className="text-xs font-semibold">Painel administrativo</span>
        </div>
      </div>

      <section className="rounded-2xl border border-blue-500/25 bg-gradient-to-r from-[#0c2444] to-[#081322] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-blue-300">Novidade · Vitrine Cinematográfica</p>
            <h2 className="mt-1 text-lg font-black text-white">Crie posts de filmes e séries com a imagem oficial TMDB</h2>
            <p className="mt-1 max-w-3xl text-xs leading-5 text-slate-300">
              Banner PNG/JPG e Vitrine Vídeo com trailer na prévia e exportação MP4 autorizada.
              Disponível somente para testes administrativos nesta fase.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href="/vitrine-video" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-500">Vitrine Vídeo MP4</a>
            <a href="/vitrine-banner" className="rounded-lg border border-blue-400/30 px-4 py-2 text-sm font-bold text-blue-100 hover:bg-blue-500/10">Vitrine Banner</a>
            <a href="/app/admin/modelos-video" className="rounded-lg border border-emerald-400/40 bg-emerald-500/10 px-4 py-2 text-sm font-bold text-emerald-200 hover:bg-emerald-500/20">Biblioteca de Vídeos · Revendas</a>
          </div>
        </div>
      </section>


      <section aria-label="Resultados de hoje" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold tracking-tight">Resultados de hoje</h2>
            <p className="text-xs text-muted-foreground">Contagem do Stream Monitor · dia no horário de Fortaleza (CE)</p>
          </div>
          <span className="text-[11px] text-muted-foreground">Atualização automática a cada 30 segundos</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Kpi icon={UserPlus} label="Cadastros concluídos hoje" value={s?.signups_today} tone="primary"
            sub={s ? `${s.signups_pending_today ?? 0} novos cadastros sem primeiro acesso` : "Contas novas com login realizado"} />
          <Kpi icon={BadgeCheck} label="Novos pagantes hoje" value={s?.new_paid_today} tone="success"
            sub="Primeira assinatura ou compra de pacote de revenda aprovada hoje · sem renovações" />
        </div>
        {statsQ.isError && <p className="text-sm text-destructive">Não foi possível carregar os indicadores de hoje. Atualize o painel para tentar novamente.</p>}
        <p className="text-xs leading-5 text-muted-foreground">
          Os números vêm dos cadastros e pagamentos confirmados no site. Não representam somente conversões atribuídas ao Facebook ou Instagram.
        </p>
      </section>

      <div className="sm-workspace-grid">
        <Kpi icon={Users} label="Usuários totais" value={s?.total_users} tone="primary" sub={s ? `+${s.new_users_7d} nos últimos 7 dias` : undefined} />
        <Kpi icon={BadgeCheck} label="Assinantes ativos" value={s?.paid_active} tone="success" sub={s ? `${s.monthly_subs} mensal · ${s.yearly_subs} anual` : undefined} />
        <Kpi icon={Wallet} label="Revendedores pagantes ativos" value={s?.paid_resellers_active} tone="success" />
        <Kpi icon={Users} label="Clientes pagantes ativos" value={s?.paying_active_unique} tone="success" sub="Sem duplicar assinantes e revendedores" />
        <Kpi icon={TrendingUp} label="Pagantes históricos" value={s?.paying_total_unique} tone="primary" />
        <Kpi icon={Gift} label="Em teste grátis" value={s?.trial_active} tone="warning" />
        <Kpi icon={XCircle} label="Expirados" value={s?.expired} tone="destructive" sub={s ? `${s.expiring_7d} vencem em 7 dias` : undefined} />
        <Kpi icon={Wallet} label="Créditos disponíveis" value="∞" tone="primary" sub="Créditos ilimitados" />
        <Kpi icon={CircleDollarSign} label="Receita 30 dias" value={s ? formatBRL(s.revenue_cents_30d) : undefined} tone="success" sub={s ? `${formatBRL(s.revenue_cents_7d)} nos últimos 7d` : undefined} />
        <Kpi icon={TrendingUp} label="Receita total" value={s ? formatBRL(s.revenue_cents_total) : undefined} tone="primary" sub={s ? `${s.payments_approved_total} pagamentos` : undefined} />
        <Kpi icon={ServerCog} label="✅ Monitorando agora" value={s ? (s.servers_online + s.servers_warning + s.servers_offline) : undefined} tone="success" sub="Com verificação HTTP nos últimos 15 minutos" />
      </div>

      <MonthlyReceipts />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Kpi icon={ServerCog} label="🟢 Online" value={s?.servers_online} tone="success" />
        <Kpi icon={ServerCog} label="🟡 Atenção" value={s?.servers_warning} tone="warning" />
        <Kpi icon={ServerCog} label="🔴 Offline" value={s?.servers_offline} tone="destructive" />
        <Kpi icon={AlertCircle} label="⚪ Sem verificação HTTP recente" value={s?.servers_unverified} tone="warning" sub="Última checagem há mais de 15 minutos · não contabilizados como online" />
        <Kpi
          icon={ServerCog}
          label="⚪ DNS Pausados"
          value={s?.servers_paused}
          sub="Servidores pausados manualmente"
        />
        <Kpi
          icon={XCircle}
          label="🔴 Contas expiradas"
          value={s?.paused_owners}
          tone="destructive"
          sub="Sem créditos ou assinatura"
        />
      </div>

      <div id="admin-news-anchor"/>
      <Tabs value={adminTab} onValueChange={setAdminTab} className="sm-admin-tabs sm-admin-control-tabs space-y-6">
        <div className="w-full pb-2">
          <TabsList className="flex flex-wrap w-full justify-start">
            <TabsTrigger value="overview" className="px-4">Usuários</TabsTrigger>
            <TabsTrigger value="resellers" className="px-4">Revendedores</TabsTrigger>
            <TabsTrigger value="radar" className="px-4">Radar Inteligente</TabsTrigger>
            <TabsTrigger value="reactivation" className="px-4">Reativação</TabsTrigger>
            <TabsTrigger value="conversion" className="px-4">Conversão de cadastros</TabsTrigger>
            <TabsTrigger value="diagnostics" className="px-4">Servidores</TabsTrigger>
            <TabsTrigger value="paused" className="px-4">DNS Pausados</TabsTrigger>
            <TabsTrigger value="storage" className="px-4">Armazenamento</TabsTrigger>
            <TabsTrigger value="acquisition" className="px-4">Aquisição de Clientes</TabsTrigger>
            <TabsTrigger value="signup-security" className="px-4">Segurança de Cadastro</TabsTrigger>
            <TabsTrigger value="api-renewals" className="px-4">Central de APIs</TabsTrigger>
            <TabsTrigger value="news-vitrine" className="px-4">Vitrine de Notícias · Beta</TabsTrigger>
            <TabsTrigger value="welcome-arts" className="px-4">Artes de demonstração</TabsTrigger>
            <TabsTrigger value="natal-promo" className="px-4">Gerenciar modelos de promoções</TabsTrigger>

          </TabsList>
        </div>



        <TabsContent value="api-renewals" className="space-y-6"><ApiRenewalsPanel /></TabsContent>
        <TabsContent value="news-vitrine" className="space-y-6"><NewsVitrinePanel /></TabsContent>
        <TabsContent value="welcome-arts" className="space-y-6"><WelcomeArtAdmin /></TabsContent>
        <TabsContent value="natal-promo" className="space-y-6"><NatalPromoAdmin /></TabsContent>
        <TabsContent value="acquisition" className="space-y-6">
          <AcquisitionPanel />
        </TabsContent>

        <TabsContent value="signup-security" className="space-y-6">
          <SignupSecurityPanel />
        </TabsContent>







        <TabsContent value="paused" className="space-y-6">
          <PausedServersPanel />
        </TabsContent>




        <TabsContent value="diagnostics" className="space-y-6">
          <MonitorHealthPanel />
          <CircuitBreakerPanel />
        </TabsContent>


        <TabsContent value="radar" className="space-y-6">
          <RadarAdminPanel />
          <RadarClustersPanel />
        </TabsContent>

        <TabsContent value="conversion" className="space-y-6"><ConversionAdmin/></TabsContent>
        <TabsContent value="reactivation" className="space-y-6">
          <ReactivationPanel />
        </TabsContent>

        <TabsContent value="overview" className="space-y-6">
          <TelegramBroadcastCard />
          
          <Card className="p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 sm:items-center sm:justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <Users className="h-4 w-4 text-muted-foreground shrink-0" />
                <h2 className="font-semibold truncate">Usuários cadastrados</h2>
                <Badge variant="outline" className="shrink-0">{filtered.length}</Badge>
              </div>
              <div className="w-full sm:w-auto">
                <div className="relative w-full sm:w-72">
                  <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                  <Input 
                    placeholder="Buscar por nome, e-mail, telefone..." 
                    value={search} 
                    onChange={(e) => setSearch(e.target.value)} 
                    className="pl-8 w-full" 
                    id="admin-user-search-main"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <FilterChip active={filter === "all"} onClick={() => setFilter("all")}>Todos</FilterChip>
              <FilterChip active={filter === "reseller"} onClick={() => setFilter("reseller")} tone="primary">🟣 Revendedores</FilterChip>
              <FilterChip active={filter === "client"} onClick={() => setFilter("client")} tone="success">🔵 Clientes</FilterChip>
              <FilterChip active={filter === "admin"} onClick={() => setFilter("admin")} tone="primary">Admins</FilterChip>
              <FilterChip active={filter === "expired"} onClick={() => setFilter("expired")} tone="destructive">Expirados</FilterChip>
            </div>

            <div className="overflow-x-auto rounded-md border scrollbar-hide">
              <table className="w-full text-sm min-w-[900px]">
                <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="text-left p-3 font-medium">Usuário</th>
                    <th className="text-left p-3 font-medium">Tipo de Conta</th>
                    <th className="text-left p-3 font-medium">Plano / Créditos</th>
                    <th className="text-left p-3 font-medium">Status</th>
                    <th className="text-left p-3 font-medium">Vencimento</th>
                    <th className="text-right p-3 font-medium">Total pago</th>
                    <th className="text-left p-3 font-medium">Cadastro</th>
                    <th className="text-right p-3 font-medium">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {usersQ.isLoading && <tr><td colSpan={7} className="p-6 text-center text-muted-foreground">Carregando...</td></tr>}
                  {!usersQ.isLoading && filtered.length === 0 && (
                    <tr><td colSpan={7} className="p-6 text-center text-muted-foreground">Nenhum usuário encontrado.</td></tr>
                  )}
                  {filtered.map((u) => {
                    const now = Date.now();
                    const expTs = u.expires_at ? new Date(u.expires_at).getTime() : 0;
                    const expired = expTs > 0 && expTs <= now;
                    const expiringSoon = !expired && u.days_remaining !== null && u.days_remaining <= 7;
                    return (
                      <tr key={u.id} className="border-t border-border/60 hover:bg-muted/20">
                        <td className="p-3">
                          <div className="flex items-center gap-2">
                            {u.is_admin && <Crown className="h-3.5 w-3.5 text-primary" />}
                            <div>
                              <div className="font-medium">{u.full_name ?? "—"}</div>
                              <div className="text-[11px] font-mono text-muted-foreground">{u.email}</div>
                            </div>
                          </div>
                        </td>
                        <td className="p-3">
                          {(u as any).is_reseller ? (
                            <Badge variant="outline" className="bg-purple-500/10 text-purple-500 border-purple-500/20">
                              🟣 Revendedor
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="bg-blue-500/10 text-blue-500 border-blue-500/20">
                              🔵 Cliente
                            </Badge>
                          )}
                        </td>
                        <td className="p-3">
                          {(u as any).is_reseller ? (
                            <div className="flex items-center gap-1.5 font-medium text-purple-500">
                              <Wallet className="h-3.5 w-3.5" />
                              {(u as any).credits || 0} créditos
                            </div>
                          ) : (
                            <PlanBadge plan={u.plan} />
                          )}
                        </td>
                        <td className="p-3">
                          <StatusBadge status={u.status} expired={expired} />
                          {!u.status && !u.is_admin && !(u as any).is_reseller && (
                            <div className="mt-2"><VerifyCustomerPixButton userId={u.id} /></div>
                          )}
                        </td>
                        <td className="p-3">
                          {(u as any).is_reseller ? (
                            <span className="text-xs text-muted-foreground">—</span>
                          ) : (
                            <>
                              <div className={cn("text-xs flex items-center gap-1", expired && "text-destructive", expiringSoon && "text-warning")}>
                                <CalendarClock className="h-3 w-3" />
                                {u.expires_at ? new Date(u.expires_at).toLocaleDateString("pt-BR") : "—"}
                              </div>
                              {u.days_remaining !== null && !expired && (
                                <div className="text-[10px] text-muted-foreground">{u.days_remaining} dia(s)</div>
                              )}
                            </>
                          )}
                        </td>
                        <td className="p-3 text-right font-mono text-xs">
                          {u.total_paid_cents > 0 ? formatBRL(u.total_paid_cents) : <span className="text-muted-foreground">—</span>}
                        </td>
                        <td className="p-3 text-xs text-muted-foreground">{new Date(u.created_at).toLocaleDateString("pt-BR")}</td>
                        <td className="p-3 text-right">
                          <div className="flex justify-end gap-2">
                            <VerifyCustomerPixButton userId={u.id} />
                            <GrantPlanDialog user={u} />
                            {!u.is_admin && !((u as any).is_reseller) && (
                              <>
                                <EditClientDialog 
                                  user={u} 
                                  isAdminUser={u.is_admin}
                                  onToggleAdmin={(id, val) => toggleAdmin.mutate({ userId: id, makeAdmin: val })}
                                  onDone={() => {
                                    usersQ.refetch();
                                  }} 
                                />
                                <ConvertToResellerDialog user={u} onDone={() => usersQ.refetch()} />
                              </>
                            )}
                            {((u as any).is_reseller) && (
                              <EditResellerDialog 
                                 reseller={{
                                  id: u.id,
                                  email: u.email,
                                  full_name: u.full_name,
                                  created_at: u.created_at,
                                  credits: u.credits || 0,
                                  parent_id: u.parent_id,
                                  owner_id: u.owner_id,
                                  sub_reseller_count: 0,
                                  client_count: 0,
                                  last_activity_at: null
                                }} 

                                isAdminUser={u.is_admin}
                                onToggleAdmin={(id, val) => toggleAdmin.mutate({ userId: id, makeAdmin: val })}
                                onDone={() => {
                                  usersQ.refetch();
                                }} 
                              />
                            )}
                            <WalletCourtesyDialog ownerId={u.id} email={u.email||""}/>
                            <Button size="sm" variant={u.is_admin ? "outline" : "default"} onClick={() => toggleAdmin.mutate({ userId: u.id, makeAdmin: !u.is_admin })}>
                              {u.is_admin ? "Remover admin" : "Tornar admin"}
                            </Button>
                            {!u.is_admin && (
                              <DeleteUserDialog userId={u.id} userEmail={u.email || ""} onDone={() => usersQ.refetch()} />
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="resellers">
          <ResellerManagementSection />
        </TabsContent>

        <TabsContent value="storage">
          <StorageReportCard />
        </TabsContent>


      </Tabs>

    </div>
  );
}

type AdminReseller = {
  id: string;
  email: string | null;
  full_name: string | null;
  created_at: string;
  credits: number;
  parent_id: string | null;
  owner_id: string | null;
  sub_reseller_count: number;
  client_count: number;
  last_activity_at: string | null;
};


function ResellerManagementSection() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");

  const resellersQ = useQuery({
    queryKey: ["admin-resellers-list"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_admin_resellers_v2");
      if (error) throw error;
      return (data ?? []) as AdminReseller[];
    },
  });

  const resellers = resellersQ.data ?? [];
  const filtered = resellers.filter(r => 
    r.email?.toLowerCase().includes(search.toLowerCase()) || 
    r.full_name?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <UserCog className="h-5 w-5 text-primary" />
            <h2 className="font-semibold text-lg">Gestão de Revendedores</h2>
            <Badge variant="outline">{filtered.length}</Badge>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
            <Input 
              placeholder="Buscar revendedor..." 
              value={search} 
              onChange={(e) => setSearch(e.target.value)} 
              className="pl-8" 
              id="admin-reseller-search"
            />
          </div>
        </div>

        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="text-left p-3 font-medium">Revendedor</th>
                <th className="text-left p-3 font-medium">Pertence a</th>
                <th className="text-left p-3 font-medium">Status</th>
                <th className="text-right p-3 font-medium">Créditos</th>
                <th className="text-right p-3 font-medium">Sub-Revendas</th>
                <th className="text-left p-3 font-medium">Última Atividade</th>

                <th className="text-right p-3 font-medium">Ações</th>
              </tr>
            </thead>
            <tbody>
              {resellersQ.isLoading && <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">Carregando...</td></tr>}
              {!resellersQ.isLoading && filtered.length === 0 && (
                <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">Nenhum revendedor encontrado.</td></tr>
              )}
              {filtered.map((r) => (
                <tr key={r.id} className="border-t border-border/60 hover:bg-muted/20">
                  <td className="p-3">
                    <div className="font-medium">{r.full_name ?? "—"}</div>
                    <div className="text-[11px] font-mono text-muted-foreground">{r.email}</div>
                  </td>
                  <td className="p-3">
                    {r.owner_id ? (
                      <div className="flex flex-col">
                        <span className="text-[11px] font-medium text-primary leading-tight">
                          {resellers.find(p => p.id === r.owner_id)?.full_name || "Dono desconhecido"}
                        </span>
                        <span className="text-[9px] text-muted-foreground leading-tight">
                          {r.parent_id === r.owner_id ? "Venda Direta" : "Sub-Rede"}
                        </span>
                      </div>
                    ) : (
                      <Badge variant="outline" className="text-[10px] py-0 h-4">Admin Global</Badge>
                    )}
                  </td>
                  <td className="p-3 text-center">
                    <Badge variant="default" className="bg-success text-success-foreground text-[10px] py-0 h-4">Ativo</Badge>
                  </td>

                  <td className="p-3 text-right">
                    <Badge variant="outline" className="font-mono text-[11px]">{r.credits}</Badge>
                  </td>

                  <td className="p-3 text-right font-mono">{r.sub_reseller_count}</td>
                  <td className="p-3 text-xs text-muted-foreground">
                    {r.last_activity_at ? new Date(r.last_activity_at).toLocaleDateString("pt-BR") : "—"}
                  </td>

                  <td className="p-3 text-right space-x-1">
                    <AdminAddCreditsDialog reseller={r} onDone={() => resellersQ.refetch()} />
                    <EditResellerDialog reseller={r} onDone={() => resellersQ.refetch()} />
                    <ResellerDetailsDialog reseller={r} />
                    <DeleteUserDialog userId={r.id} userEmail={r.email || ""} onDone={() => resellersQ.refetch()} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function AdminAddCreditsDialog({ reseller, onDone }: { reseller: AdminReseller; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("10");
  
  const add = useMutation({
    mutationFn: async (amt: number) => {
      const { error } = await supabase.rpc("admin_add_credits", {
        _user_id: reseller.id,
        _amount: amt
      });

      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Créditos adicionados com sucesso!");
      setOpen(false);
      onDone();
    },
    onError: (e: Error) => toast.error(e.message)
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline"><PlusCircle className="h-3.5 w-3.5 mr-1" /> Créditos</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Adicionar Créditos</DialogTitle>
          <DialogDescription>
            Revendedor: {reseller.full_name ?? reseller.email}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          <div className="rounded-md border p-3 bg-muted/30">
            <div className="text-xs text-muted-foreground uppercase tracking-wider">Saldo Atual</div>
            <div className="text-2xl font-bold">{reseller.credits} créditos</div>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">Quantidade a adicionar</label>
            <div className="flex gap-2">
              {[10, 30, 40, 100].map(v => (
                <Button key={v} type="button" variant="outline" size="sm" onClick={() => setAmount(String(v))}>
                  +{v}
                </Button>
              ))}
            </div>
            <Input 
              type="number" 
              value={amount} 
              onChange={(e) => setAmount(e.target.value)} 
              placeholder="Ex: 50"
            />
          </div>
          <Button 
            className="w-full" 
            onClick={() => add.mutate(Number(amount))}
            disabled={add.isPending || !Number(amount) || Number(amount) <= 0}
          >
            {add.isPending ? "Adicionando..." : "Confirmar Adição"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ResellerDetailsDialog({ reseller }: { reseller: AdminReseller }) {
  const [open, setOpen] = useState(false);
  
  const historyQ = useQuery({
    queryKey: ["admin-reseller-history", reseller.id],
    enabled: open,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("credit_history")
        .select("*")
        .eq("user_id", reseller.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    }
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline"><History className="h-3.5 w-3.5 mr-1" /> Detalhes</Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserCog className="h-5 w-5 text-primary" />
            Detalhes do Revendedor
          </DialogTitle>
          <DialogDescription>
            Informações e histórico de {reseller.full_name ?? reseller.email}
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-6 pt-2">
          <div className="grid grid-cols-3 gap-4">
            <div className="border rounded-md p-3">
              <div className="text-[10px] text-muted-foreground uppercase">Saldo</div>
              <div className="text-lg font-bold font-mono">{reseller.credits}</div>
            </div>
            <div className="border rounded-md p-3">
              <div className="text-[10px] text-muted-foreground uppercase">Sub-Revendas</div>
              <div className="text-lg font-bold font-mono">{reseller.sub_reseller_count}</div>
            </div>
            <div className="border rounded-md p-3">
              <div className="text-[10px] text-muted-foreground uppercase">Membro desde</div>
              <div className="text-lg font-bold">{new Date(reseller.created_at).toLocaleDateString("pt-BR")}</div>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="font-semibold flex items-center gap-2">
              <History className="h-4 w-4 text-muted-foreground" />
              Histórico de Créditos
            </h3>
            <div className="rounded-md border overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-muted/40">
                  <tr>
                    <th className="text-left p-2">Data</th>
                    <th className="text-left p-2">Tipo</th>
                    <th className="text-right p-2">Valor</th>
                    <th className="text-left p-2">Descrição</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {historyQ.isLoading && <tr><td colSpan={4} className="p-4 text-center">Carregando...</td></tr>}
                  {!historyQ.isLoading && historyQ.data?.length === 0 && (
                    <tr><td colSpan={4} className="p-4 text-center text-muted-foreground">Sem histórico registrado.</td></tr>
                  )}
                  {historyQ.data?.map((h: any) => (
                    <tr key={h.id} className="hover:bg-muted/20">
                      <td className="p-2 text-muted-foreground">{new Date(h.created_at).toLocaleString("pt-BR")}</td>
                      <td className="p-2">
                        <Badge variant="outline" className={h.type === "purchase" || h.type === "transfer_in" ? "text-success border-success/30" : "text-destructive border-destructive/30"}>
                          {h.type === "purchase" ? "Compra" : h.type === "transfer_in" ? "Entrada" : "Saída"}
                        </Badge>
                      </td>
                      <td className={cn("p-2 text-right font-mono font-medium", h.amount > 0 ? "text-success" : "text-destructive")}>
                        {h.amount > 0 ? `+${h.amount}` : h.amount}
                      </td>
                      <td className="p-2 text-muted-foreground max-w-[200px] truncate">{h.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function VerifyCustomerPixButton({ userId }: { userId: string }) {
  const verify = useServerFn(verifyCustomerPix);
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  async function handleVerify() {
    setBusy(true);
    try {
      const result = await verify({ data: { userId } });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["admin-users"] }),
        qc.invalidateQueries({ queryKey: ["admin-stats"] }),
        qc.invalidateQueries({ queryKey: ["subscription"] }),
      ]);
      const summary = `${result.message} Pix consultados: ${result.checked}; aprovados: ${result.approved}; assinaturas recuperadas: ${result.repaired}.`;
      if (result.active && !result.failures && !result.needsReview && !result.unlinked) {
        toast.success(summary, { duration: 10000 });
      } else {
        toast.warning(summary + (result.failures ? ` Erros: ${result.errors.join("; ") || result.failures}.` : ""), { duration: 12000 });
      }
    } catch (err: any) {
      toast.error(err?.message ?? "Falha ao conferir Pix do cliente");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Button type="button" variant="outline" size="sm" disabled={busy} onClick={handleVerify}
      title="Conferir pagamentos do cliente diretamente no Mercado Pago e ativar apenas se aprovado"
      className="shrink-0 border-primary/30 text-primary hover:bg-primary/10">
      {busy ? "Verificando..." : "Verificar Pix"}
    </Button>
  );
}

function Kpi({ icon: Icon, label, value, sub, tone }: {
  icon: any; label: string; value: number | string | undefined; sub?: string;
  tone?: "primary" | "success" | "warning" | "destructive";
}) {
  const toneMap: Record<string, string> = {
    primary: "text-primary bg-primary/10 border-primary/20",
    success: "text-success bg-success/10 border-success/20",
    warning: "text-warning bg-warning/10 border-warning/20",
    destructive: "text-destructive bg-destructive/10 border-destructive/20",
  };
  return (
    <Card className="p-5 sm:p-6 min-h-[135px] border-border/70 hover:border-primary/25 transition-colors">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs font-semibold tracking-wide text-muted-foreground">{label}</div>
          <div className="text-3xl font-extrabold tracking-tight tabular-nums mt-2 break-words">
            {value === undefined ? <span className="inline-block h-6 w-16 rounded bg-muted animate-pulse" /> : value}
          </div>
          {sub && <div className="text-[11px] text-muted-foreground mt-1">{sub}</div>}
        </div>
        <div className={cn("h-11 w-11 rounded-xl border flex items-center justify-center shrink-0", tone ? toneMap[tone] : "bg-muted border-border")}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </Card>
  );
}

function FilterChip({ active, onClick, tone, children }: { active: boolean; onClick: () => void; tone?: "success" | "warning" | "destructive" | "primary"; children: React.ReactNode }) {
  const activeMap: Record<string, string> = {
    success: "bg-success/15 text-success border-success/30",
    warning: "bg-warning/15 text-warning border-warning/30",
    destructive: "bg-destructive/15 text-destructive border-destructive/30",
    primary: "bg-primary/15 text-primary border-primary/30",
  };
  return (
    <button
      onClick={onClick}
      className={cn(
        "text-xs px-3 py-1 rounded-full border transition-colors",
        active
          ? (tone ? activeMap[tone] : "bg-foreground text-background border-foreground")
          : "border-border text-muted-foreground hover:bg-muted"
      )}
    >
      {children}
    </button>
  );
}

function PlanBadge({ plan }: { plan: AdminUser["plan"] }) {
  if (!plan) return <span className="text-xs text-muted-foreground">—</span>;
  const map: Record<string, { label: string; cls: string }> = {
    trial: { label: "Teste", cls: "border-warning/40 text-warning" },
    monthly: { label: "Mensal", cls: "border-primary/40 text-primary" },
    yearly: { label: "Anual", cls: "border-success/40 text-success" },
  };
  
  const config = map[plan as string];
  if (!config) return <Badge variant="outline" className="font-medium">{plan}</Badge>;
  
  return <Badge variant="outline" className={cn("font-medium", config.cls)}>{config.label}</Badge>;
}

function StatusBadge({ status, expired }: { status: AdminUser["status"]; expired: boolean }) {
  if (expired) return <Badge variant="destructive">Expirado</Badge>;
  if (!status) return <span className="text-xs text-muted-foreground">—</span>;
  const map = {
    trial: <Badge variant="outline" className="border-warning/40 text-warning"><Gift className="h-3 w-3 mr-1" />Em teste</Badge>,
    active: <Badge className="bg-success text-success-foreground"><Activity className="h-3 w-3 mr-1" />Ativo</Badge>,
    expired: <Badge variant="destructive">Expirado</Badge>,
    cancelled: <Badge variant="outline">Cancelado</Badge>,
  };
  return map[status as keyof typeof map] || <Badge variant="outline">{status}</Badge>;
}

async function photoForTelegramAlbum(file:File):Promise<string>{
  if(!["image/jpeg","image/png"].includes(file.type))
    throw new Error("Escolha apenas imagens JPG ou PNG.");
  if(file.size>5*1024*1024)throw new Error("Cada exemplo deve ter até 5 MB.");
  const bitmap=await createImageBitmap(file);
  try{
    const scale=Math.min(1,960/bitmap.width,1200/bitmap.height);
    const canvas=document.createElement("canvas");
    canvas.width=Math.round(bitmap.width*scale);
    canvas.height=Math.round(bitmap.height*scale);
    const ctx=canvas.getContext("2d");
    if(!ctx)throw new Error("Não foi possível preparar a imagem.");
    ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    return canvas.toDataURL("image/jpeg",.88);
  }finally{bitmap.close();}
}
function TelegramBroadcastCard() {
  const [message, setMessage] = useState("✅ StreamMonitor está online! Todas as suas monitorações estão sendo executadas normalmente.");
  const [gallery,setGallery]=useState<string[]>([]);
  const [galleryNames,setGalleryNames]=useState<string[]>([]);
  const [galleryError,setGalleryError]=useState("");
  const [galleryLoading,setGalleryLoading]=useState(false);
  const PROMO_MSG = "🔥 <b>UMA HOJE PROMOÇÃO PARA HOJE MEUS REVENDA ADMIN</b>\n\nValor de <b>R$ 35,00</b> por apenas <b>R$ 25,00</b> válido só hoje!\n\n👉 Assine agora pelo PIX: https://streammonitor.site/app/subscription";
  const send = useServerFn(broadcastTelegram);
  const sendFootballLaunch=useServerFn(broadcastVitrineFootballLaunch);
  const mut = useMutation({
    mutationFn: async (msg: string) => await send({ data: { message: msg } }),
    onSuccess: (r: any) => toast.success("Enviado para "+r.sent+"/"+r.total+" usuários"+(r.failed?" · "+r.failed+" falhas":"")),
    onError: (e: Error) => toast.error(e.message),
  });
  const footballMut=useMutation({
    mutationFn: async()=>await sendFootballLaunch({data:{photos:gallery}}),
    onSuccess:(r:any)=>toast.success("Álbum de futebol entregue a "+r.sent+"/"+r.total+" Telegram(s) configurados"+
      (r.failed?" · "+r.failed+" falha(s)":"")),
    onError:(e:Error)=>toast.error("Falha no anúncio de futebol: "+e.message),
  });
  async function prepareGallery(list:FileList|null){
    const files=Array.from(list||[]);
    setGalleryError("");
    if(files.length!==3){
      setGallery([]);setGalleryNames([]);
      setGalleryError("Selecione exatamente três imagens: Modelo 1, Modelo 2 e Fim de Jogo.");
      return;
    }
    setGalleryLoading(true);
    try{
      const urls=await Promise.all(files.map(photoForTelegramAlbum));
      setGallery(urls);setGalleryNames(files.map(f=>f.name));
    }catch(error){
      setGallery([]);setGalleryNames([]);
      setGalleryError(error instanceof Error?error.message:"Falha ao preparar os exemplos.");
    }finally{setGalleryLoading(false);}
  }
  return (
    <Card className="p-4 space-y-4 border-primary/30 bg-gradient-to-br from-primary/5 to-transparent">
      <div className="flex items-center gap-2">
        <Send className="h-4 w-4 text-primary" />
        <h2 className="font-semibold">Broadcast Telegram</h2>
        <Badge variant="outline" className="text-xs">Somente admin</Badge>
      </div>
      <p className="text-xs text-muted-foreground">
        Envia aos usuários com Telegram de alertas ativado, incluindo revendas com
        assinatura ativa ou inativa. Telegram desativado não recebe o anúncio.
      </p>
      <Textarea rows={4} value={message} onChange={(e) => setMessage(e.target.value)} />
      <div className="flex justify-end gap-2 flex-wrap">
        <Button variant="outline" onClick={() => setMessage(PROMO_MSG)}>
          🔥 Mensagem Promoção Mensal R$25
        </Button>
        <Button onClick={() => mut.mutate(message)} disabled={mut.isPending || !message.trim()}>
          <Send className="h-4 w-4 mr-2" />
          {mut.isPending ? "Enviando..." : "Enviar texto para todos"}
        </Button>
      </div>

      <div className="border-t border-border/70 pt-4 space-y-3">
        <div className="flex items-center gap-2">
          <span aria-hidden>⚽</span>
          <h3 className="font-bold">Novidade Futebol — Álbum com 3 exemplos</h3>
        </div>
        <p className="text-sm text-muted-foreground">
          Divulgue os três modelos: Eventos de Hoje, Jogos do Dia e Fim de Jogo.
          O texto abaixo acompanha um álbum de três imagens enviadas juntas pelo
          bot cadastrado. Os destinatários incluem revendas inativas com alertas
          Telegram habilitados.
        </p>
        <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm whitespace-pre-wrap">
          {FOOTBALL_3MODELS_ANNOUNCEMENT.replace(/<\/?b>/g,"")}
        </div>
        <label className="block text-sm font-medium">
          Envie exatamente 3 imagens (clássico, grade e fim de jogo)
          <input type="file" multiple accept="image/png,image/jpeg"
            onChange={e=>void prepareGallery(e.target.files)}
            className="mt-2 block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"/>
        </label>
        {galleryLoading&&<p className="text-xs text-blue-400">Preparando exemplos para envio…</p>}
        {galleryError&&<p className="text-xs text-destructive" role="alert">{galleryError}</p>}
        {gallery.length===3&&<div className="grid grid-cols-3 gap-2">
          {gallery.map((src,index)=>(
            <div key={index} className="min-w-0">
              <img src={src} alt={"Exemplo "+(index+1)+" do banner de futebol"}
                className="w-full aspect-[4/5] object-contain rounded-md border border-border"/>
              <p className="truncate text-[10px] text-muted-foreground">{galleryNames[index]}</p>
            </div>
          ))}
        </div>}
        <Button className="w-full" disabled={gallery.length!==3||galleryLoading||footballMut.isPending}
          onClick={()=>{
            if(window.confirm("Enviar o comunicado e as 3 imagens para todos os Telegrams cadastrados e habilitados, inclusive contas inativas?"))
              footballMut.mutate();
          }}>
          <Send className="h-4 w-4 mr-2"/>
          {footballMut.isPending?"Enviando 3 exemplos...":"📸 Enviar comunicado e os 3 exemplos"}
        </Button>
        <p className="text-xs text-muted-foreground">
          O contador de entregas aparece apenas após resposta do Telegram.
          Não serão enviadas mensagens a canais de alerta desativados.
        </p>
      </div>
    </Card>
  );
}

function GrantPlanDialog({ user }: { user: AdminUser }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [days, setDays] = useState("30");

  const grant = useMutation({
    mutationFn: async ({ plan, d }: { plan: "monthly" | "yearly" | "trial"; d: number }) => {
      const { error } = await supabase.rpc("admin_grant_subscription", {
        _user_id: user.id,
        _plan: plan,
        _days: d,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-users"] });
      qc.invalidateQueries({ queryKey: ["admin-stats"] });
      toast.success("Assinatura atualizada");
      setOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline"><CalendarClock className="h-3.5 w-3.5 mr-1" />Plano</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Liberar acesso</DialogTitle>
          <DialogDescription className="truncate">{user.full_name ?? user.email}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">
            O tempo é somado ao vencimento atual{user.expires_at ? ` (${new Date(user.expires_at).toLocaleDateString("pt-BR")})` : ""}.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button disabled={grant.isPending} onClick={() => grant.mutate({ plan: "monthly", d: 31 })}>1 mês (31d)</Button>
            <Button disabled={grant.isPending} onClick={() => grant.mutate({ plan: "yearly", d: 365 })}>1 ano (365d)</Button>
            <Button variant="outline" disabled={grant.isPending} onClick={() => grant.mutate({ plan: "monthly", d: 7 })}>+7 dias</Button>
            <Button variant="outline" disabled={grant.isPending} onClick={() => grant.mutate({ plan: "trial", d: 2 })}>Teste 2 dias</Button>
          </div>
          <div className="flex items-end gap-2 pt-2 border-t">
            <div className="flex-1">
              <label className="text-[11px] uppercase tracking-wider text-muted-foreground">Dias personalizados</label>
              <Input type="number" value={days} onChange={(e) => setDays(e.target.value)} />
            </div>
            <Button
              variant="secondary"
              disabled={grant.isPending || !Number(days)}
              onClick={() => grant.mutate({ plan: Number(days) >= 365 ? "yearly" : "monthly", d: Number(days) })}
            >
              Aplicar
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ConvertToResellerDialog({ user, onDone }: { user: AdminUser; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [fullName, setFullName] = useState(user.full_name || "");
  const [email, setEmail] = useState(user.email || "");
  const [credits, setCredits] = useState("10");

  // Reset state when dialog opens or user changes
  useEffect(() => {
    if (open) {
      setFullName(user.full_name || "");
      setEmail(user.email || "");
      setCredits("10");
    }
  }, [open, user]);
  
  const convertFn = useServerFn(convertToReseller);
  const mut = useMutation({
    mutationFn: () => convertFn({ data: { 
      userId: user.id, 
      fullName, 
      email, 
      initialCredits: Number(credits) 
    } }),
    onSuccess: () => {
      toast.success("Usuário convertido para revendedor!");
      setOpen(false);
      onDone();
    },
    onError: (e: any) => toast.error(e.message)
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="secondary" className="bg-success/20 hover:bg-success/30 text-success border-success/30">
          <UserRoundCog className="h-3.5 w-3.5 mr-1" />
          Tornar Revendedor
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Converter para Revendedor</DialogTitle>
          <DialogDescription>
            Configurações para {user.email}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          <div className="space-y-2">
            <Label>Nome Completo</Label>
            <Input value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>E-mail</Label>
            <Input value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Créditos Iniciais</Label>
            <Input type="number" min={0} value={credits} onChange={(e) => setCredits(e.target.value)} />
            <p className="text-[10px] text-muted-foreground">Mínimo 10 créditos para criar sub-revendas.</p>
          </div>
          <Button className="w-full" onClick={() => mut.mutate()} disabled={mut.isPending}>
            {mut.isPending ? "Convertendo..." : "Confirmar Conversão"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function EditResellerDialog({ reseller, onDone, isAdminUser, onToggleAdmin }: { reseller: AdminReseller; onDone: () => void; isAdminUser?: boolean; onToggleAdmin?: (userId: string, makeAdmin: boolean) => void }) {
  const [open, setOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [creditsChange, setCreditsChange] = useState("0");
  const [status, setStatus] = useState<"active" | "expired" | "trial" | "cancelled">("active");
  
  // Update state when reseller changes or dialog opens
  useEffect(() => {
    if (open) {
      setFullName(reseller.full_name || "");
      setEmail(reseller.email || "");
      setPassword("");
      setCreditsChange("0");
      // Importante: status também deve ser inicializado
      setStatus("active");
    }
  }, [open, reseller]);

  const updateFn = useServerFn(updateReseller);
  const mut = useMutation({
    mutationFn: (data: any) => updateFn({ data }),
    onSuccess: () => {
      toast.success("Dados do revendedor atualizados!");
      setOpen(false);
      onDone();
    },
    onError: (e: any) => {
      console.error("Erro ao atualizar revendedor:", e);
      toast.error(e.message || "Erro ao salvar alterações");
    }
  });

  const handleSave = () => {
    const payload = { 
      userId: reseller.id, 
      fullName, 
      email: email || undefined, 
      password: password || undefined,
      status,
      creditsChange: Number(creditsChange)
    };
    console.log("Salvando revendedor com payload:", payload);
    mut.mutate(payload);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button 
          size="sm" 
          variant="outline" 
          onClick={(e) => {
            e.stopPropagation();
            setOpen(true);
          }}
        >
          <Settings2 className="h-3.5 w-3.5 mr-1" />
          Editar
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Editar Revendedor</DialogTitle>
          <DialogDescription>
            Alterar dados de {reseller.email}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          <div className="space-y-2">
            <Label>Nome Completo</Label>
            <Input value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>E-mail</Label>
            <Input value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Nova Senha (deixe em branco para manter)</Label>
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Status da Conta</Label>
              <select 
                className="w-full h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                value={status}
                onChange={(e) => setStatus(e.target.value as any)}
              >
                <option value="active">Ativo</option>
                <option value="expired">Expirado</option>
                <option value="trial">Em Teste</option>
                <option value="cancelled">Cancelado</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label>Ajuste de Créditos</Label>
              <Input 
                type="number" 
                value={creditsChange} 
                onChange={(e) => setCreditsChange(e.target.value)} 
                placeholder="Ex: 10 ou -5"
              />
              <p className="text-[10px] text-muted-foreground">Positivo adiciona, negativo remove.</p>
            </div>
          </div>
          
          {onToggleAdmin && (
            <div className="rounded-md border p-3 bg-muted/30 flex items-center justify-between">
              <div>
                <div className="text-xs text-muted-foreground uppercase tracking-wider">Tipo de Conta</div>
                <div className="text-sm font-medium">{isAdminUser ? "Administrador" : "Revendedor / Cliente"}</div>
              </div>
              <Button 
                size="sm" 
                variant={isAdminUser ? "destructive" : "default"}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleAdmin(reseller.id, !isAdminUser);
                }}
              >
                {isAdminUser ? "Remover Admin" : "Tornar Admin"}
              </Button>
            </div>
          )}

          <div className="rounded-md border p-3 bg-muted/30">
            <div className="text-xs text-muted-foreground uppercase tracking-wider">Saldo Atual</div>
            <div className="text-lg font-bold">{reseller.credits} créditos</div>
          </div>

          <Button className="w-full" onClick={handleSave} disabled={mut.isPending}>
            {mut.isPending ? "Salvando..." : "Salvar Alterações"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function DeleteUserDialog({ userId, userEmail, onDone }: { userId: string; userEmail: string; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const deleteFn = useServerFn(deleteUserAdmin);
  const mut = useMutation({
    mutationFn: () => deleteFn({ data: { userId } }),
    onSuccess: () => {
      toast.success("Usuário excluído com sucesso!");
      setOpen(false);
      onDone();
    },
    onError: (e: any) => toast.error(e.message)
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive hover:bg-destructive/10">
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive">
            <Trash2 className="h-5 w-5" />
            Excluir Usuário
          </DialogTitle>
          <DialogDescription>
            Tem certeza que deseja excluir permanentemente o usuário <strong>{userEmail}</strong>? 
            Esta ação não pode ser desfeita e removerá todos os dados vinculados (assinaturas, créditos, etc).
          </DialogDescription>
        </DialogHeader>
        <div className="flex gap-3 pt-4">
          <Button variant="outline" className="flex-1" onClick={() => setOpen(false)}>Cancelar</Button>
          <Button variant="destructive" className="flex-1" onClick={() => mut.mutate()} disabled={mut.isPending}>
            {mut.isPending ? "Excluindo..." : "Excluir Permanentemente"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function EditClientDialog({ user, onDone, isAdminUser, onToggleAdmin }: { user: AdminUser; onDone: () => void; isAdminUser?: boolean; onToggleAdmin?: (userId: string, makeAdmin: boolean) => void }) {
  const [open, setOpen] = useState(false);
  const [fullName, setFullName] = useState(user.full_name || "");
  const [email, setEmail] = useState(user.email || "");
  const [password, setPassword] = useState("");

  // Update state when user changes or dialog opens
  useEffect(() => {
    if (open) {
      setFullName(user.full_name || "");
      setEmail(user.email || "");
      setPassword("");
    }
  }, [open, user]);
  
  const updateFn = useServerFn(updateClientAdmin);
  const mut = useMutation({
    mutationFn: () => updateFn({ data: { 
      userId: user.id, 
      fullName, 
      email, 
      password: password || undefined 
    } }),
    onSuccess: () => {
      toast.success("Dados do cliente atualizados!");
      setOpen(false);
      onDone();
    },
    onError: (e: any) => toast.error(e.message)
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Settings2 className="h-3.5 w-3.5 mr-1" />
          Editar
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Editar Cliente</DialogTitle>
          <DialogDescription>
            Alterar dados de {user.email}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          <div className="space-y-2">
            <Label>Nome Completo</Label>
            <Input value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>E-mail</Label>
            <Input value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Nova Senha (deixe em branco para manter)</Label>
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>

          {onToggleAdmin && (
            <div className="rounded-md border p-3 bg-muted/30 flex items-center justify-between">
              <div>
                <div className="text-xs text-muted-foreground uppercase tracking-wider">Tipo de Conta</div>
                <div className="text-sm font-medium">{isAdminUser ? "Administrador" : "Cliente"}</div>
              </div>
              <Button 
                size="sm" 
                variant={isAdminUser ? "destructive" : "default"}
                onClick={() => onToggleAdmin(user.id, !isAdminUser)}
              >
                {isAdminUser ? "Remover Admin" : "Tornar Admin"}
              </Button>
            </div>
          )}

          <Button className="w-full" onClick={() => mut.mutate()} disabled={mut.isPending}>
            {mut.isPending ? "Salvando..." : "Salvar Alterações"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function StoreManagementSection() {
  const qc = useQueryClient();
  const navigate = useNavigate();

  const productsQ = useQuery({
    queryKey: ["admin-store-products"],
    queryFn: async () => {
      const { data, error } = await supabase.from("store_products").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <StoreIcon className="h-5 w-5 text-primary" />
            <h2 className="text-xl font-bold">Gestão de Produtos (Loja)</h2>
          </div>
          <ProductDialog onDone={() => productsQ.refetch()} />
        </div>

        <div className="bg-primary/5 border border-primary/20 rounded-lg p-4 mb-8 flex items-start gap-4">
          <div className="p-2 bg-primary/10 rounded-full">
            <Wallet className="h-5 w-5 text-primary" />
          </div>
          <div className="flex-1">
            <h3 className="font-semibold text-primary">Configuração PIX</h3>
            <p className="text-sm text-muted-foreground max-w-2xl">
              A Loja Stream Monitor utiliza automaticamente o PIX configurado no seu perfil administrativo. 
              Ao alterar seu PIX nas configurações gerais do painel, a loja será atualizada instantaneamente.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => navigate({ to: "/app/subscription" })} className="shrink-0">
            <ExternalLink className="h-4 w-4 mr-2" />
            Configurações
          </Button>
        </div>




        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="text-left p-3 font-medium">Produto</th>
                <th className="text-right p-3 font-medium">Preço</th>
                <th className="text-center p-3 font-medium">Status</th>
                <th className="text-right p-3 font-medium">Ações</th>
              </tr>
            </thead>
            <tbody>
              {productsQ.isLoading && <tr><td colSpan={4} className="p-6 text-center">Carregando produtos...</td></tr>}
              {productsQ.data?.map(p => (
                <tr key={p.id} className="border-t border-border/60 hover:bg-muted/10">
                  <td className="p-3">
                    <div className="font-medium">{p.name}</div>
                    <div className="text-[10px] text-muted-foreground truncate max-w-[300px]">{p.description}</div>
                  </td>
                  <td className="p-3 text-right font-mono">{formatBRL(p.price * 100)}</td>
                  <td className="p-3 text-center">
                    <Badge variant={p.is_active ? "default" : "outline"} className={p.is_active ? "bg-success" : ""}>
                      {p.is_active ? "Ativo" : "Inativo"}
                    </Badge>
                  </td>
                  <td className="p-3 text-right space-x-1">
                    <ProductDialog product={p} onDone={() => productsQ.refetch()} />
                    <DeleteProductButton productId={p.id} onDone={() => productsQ.refetch()} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function ProductDialog({ product, onDone }: { product?: any; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(product?.name || "");
  const [description, setDescription] = useState(product?.description || "");
  const [price, setPrice] = useState(product?.price?.toString() || "");
  const [imageUrl, setImageUrl] = useState(product?.image_url || "");
  const [isActive, setIsActive] = useState(product ? product.is_active : true);

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        name,
        description,
        price: Number(price),
        image_url: imageUrl,
        is_active: isActive
      };

      if (product?.id) {
        const { error } = await supabase.from("store_products").update(payload).eq("id", product.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("store_products").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success(product ? "Produto atualizado!" : "Produto criado!");
      setOpen(false);
      onDone();
    },
    onError: (e: any) => toast.error(e.message)
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant={product ? "ghost" : "default"}>
          {product ? <Settings2 className="h-3.5 w-3.5" /> : <PlusCircle className="h-4 w-4 mr-2" />}
          {product ? "" : "Novo Produto"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{product ? "Editar Produto" : "Novo Produto"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1">
            <Label>Nome do Produto</Label>
            <Input value={name} onChange={e => setName(e.target.value)} placeholder="Ex: Gemini Pro - 18 meses" />
          </div>
          <div className="space-y-1">
            <Label>Descrição</Label>
            <Textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Descreva os benefícios..." rows={4} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <Label>Preço (R$)</Label>
              <Input type="number" value={price} onChange={e => setPrice(e.target.value)} placeholder="60.00" />
            </div>
            <div className="space-y-1">
              <Label>Imagem / Banner (URL)</Label>
              <Input value={imageUrl} onChange={e => setImageUrl(e.target.value)} placeholder="/assets/image.jpg" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input 
              type="checkbox" 
              id="is_active" 
              checked={isActive} 
              onChange={e => setIsActive(e.target.checked)} 
              className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary" 
            />
            <Label htmlFor="is_active" className="cursor-pointer">Produto Ativo na Loja</Label>
          </div>

          <Button className="w-full" onClick={() => save.mutate()} disabled={save.isPending}>
            {save.isPending ? "Salvando..." : "Salvar Produto"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function DeleteProductButton({ productId, onDone }: { productId: string; onDone: () => void }) {
  const del = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("store_products").delete().eq("id", productId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Produto removido!");
      onDone();
    },
    onError: (e: any) => toast.error(e.message)
  });

  return (
    <Button variant="ghost" size="sm" className="text-destructive" onClick={() => {
      if (confirm("Deseja realmente remover este produto?")) del.mutate();
    }}>
      <Trash2 className="h-3.5 w-3.5" />
    </Button>
  );
}

function AdminAlertsPanel() {
  const { data: logs, refetch } = useQuery({
    queryKey: ["admin-alert-logs"],
    queryFn: async () => {
      const { getAlertLogs } = await import("@/lib/admin-alerts.functions");
      const fn = getAlertLogs;
      return await fn({ data: { limit: 20 } });
    },
    refetchInterval: 10000
  });

  const triggerFn = useServerFn(async (args: any) => {
    const { triggerTestAlert } = await import("@/lib/admin-alerts.functions");
    return await triggerTestAlert(args);
  });

  const testAlert = useMutation({
    mutationFn: triggerFn,
    onSuccess: () => toast.success("Alerta de teste enviado!"),
    onError: (e: any) => toast.error(e.message)
  });

  const { data: users } = useQuery({
    queryKey: ["admin-users-simple"],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("id, email, full_name").limit(50);
      if (error) throw error;
      return data;
    }
  });

  const [targetUserId, setTargetUserId] = useState("");

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="p-6 col-span-1 space-y-4">
          <div className="flex items-center gap-2 mb-2">
            <Send className="h-5 w-5 text-primary" />
            <h2 className="text-xl font-bold">Teste de Alertas</h2>
          </div>
          <p className="text-sm text-muted-foreground">
            Simule incidentes reais para validar o fluxo de notificações e o novo motor de alertas.
          </p>

          <div className="space-y-4 pt-4 border-t">
            <div className="space-y-2">
              <Label>Selecionar Usuário para Teste</Label>
              <select 
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={targetUserId}
                onChange={(e) => setTargetUserId(e.target.value)}
              >
                <option value="">Selecione um usuário...</option>
                {users?.map(u => (
                  <option key={u.id} value={u.id}>{u.email} ({u.full_name})</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button 
                variant="destructive" 
                onClick={() => testAlert.mutate({ userId: targetUserId, event: "OFFLINE" })}
                disabled={!targetUserId || testAlert.isPending}
              >
                Simular QUEDA
              </Button>
              <Button 
                variant="default" 
                className="bg-success hover:bg-success/90"
                onClick={() => testAlert.mutate({ userId: targetUserId, event: "ONLINE" })}
                disabled={!targetUserId || testAlert.isPending}
              >
                Simular RETORNO
              </Button>
            </div>
          </div>
        </Card>

        <Card className="p-6 lg:col-span-2">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2">
              <History className="h-5 w-5 text-primary" />
              <h2 className="text-xl font-bold">Histórico de Disparos</h2>
            </div>
            <Button variant="outline" size="sm" onClick={() => refetch()}>Atualizar</Button>
          </div>

          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-xs">
              <thead className="bg-muted/40 text-muted-foreground uppercase">
                <tr>
                  <th className="text-left p-3">Data/Hora</th>
                  <th className="text-left p-3">Servidor</th>
                  <th className="text-center p-3">Evento</th>
                  <th className="text-center p-3">Canal</th>
                  <th className="text-center p-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {logs?.length === 0 && (
                  <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">Nenhum alerta disparado recentemente.</td></tr>
                )}
                {logs?.map((log: any) => (
                  <tr key={log.id} className="border-t border-border/60">
                    <td className="p-3 whitespace-nowrap">{new Date(log.created_at).toLocaleString("pt-BR")}</td>
                    <td className="p-3 font-medium">{log.servers?.name || "Desconhecido"}</td>
                    <td className="p-3 text-center">
                      <Badge variant={log.event === "down" ? "destructive" : "default"} className={log.event === "up" ? "bg-success" : ""}>
                        {log.event === "down" ? "OFFLINE" : "ONLINE"}
                      </Badge>
                    </td>
                    <td className="p-3 text-center uppercase text-[10px]">{log.channel_id ? "Telegram" : "Admin"}</td>
                    <td className="p-3 text-center">
                      {log.ok ? (
                        <BadgeCheck className="h-4 w-4 text-success mx-auto" />
                      ) : (
                        <XCircle className="h-4 w-4 text-destructive mx-auto" />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}

import { Label } from "@/components/ui/label";





