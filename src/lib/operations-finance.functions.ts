import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Diagnóstico financeiro somente para administradores: não altera assinaturas. */
export const getFinancialPulse = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: admin, error: roleError } = await context.supabase.rpc("has_role", {
      _user_id: context.userId, _role: "admin",
    });
    if (roleError || !admin) throw new Error("Acesso restrito ao administrador");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const now = new Date();
    const since = new Date(now.getTime() - 30 * 86400000).toISOString();
    const { data: payments, error: pe } = await supabaseAdmin.from("payments")
      .select("id, user_id, payment_type, plan, status, paid_at, created_at, amount_cents")
      .gte("created_at", since).order("created_at", { ascending: false }).limit(500);
    if (pe) throw new Error(pe.message);
    const paid = (payments ?? []).filter(p => p.status === "approved");
    const ids = Array.from(new Set(paid.filter(p => p.payment_type === "subscription").map(p => p.user_id)));
    let subscriptions: Array<{ user_id: string; status: string; expires_at: string | null }> = [];
    if (ids.length) {
      const { data, error } = await supabaseAdmin.from("subscriptions")
        .select("user_id, status, expires_at")
        .in("user_id", ids.slice(0, 400))
        .order("expires_at", { ascending: false, nullsFirst: false });
      if (error) throw new Error(error.message);
      subscriptions = data ?? [];
    }
    // Uma conta pode ter várias assinaturas históricas. Usar a mais
    // recente/válida, não uma linha antiga retornada em ordem indefinida.
    const byUser = new Map<string, (typeof subscriptions)[number]>();
    for (const s of subscriptions) {
      if (!byUser.has(s.user_id)) byUser.set(s.user_id, s);
    }
    const needsReview = paid.filter(p => p.payment_type === "subscription" && (
      !byUser.has(p.user_id) ||
      byUser.get(p.user_id)?.status !== "active" ||
      new Date(byUser.get(p.user_id)?.expires_at ?? 0).getTime() <= now.getTime()
    ));
    return {
      paidLast30d: paid.length,
      revenueCentsLast30d: paid.reduce((sum, p) => sum + (p.amount_cents ?? 0), 0),
      pendingLast30d: (payments ?? []).filter(p => p.status === "pending").length,
      needsReview: needsReview.slice(0, 20).map(p => ({
        id: p.id, userId: p.user_id, paidAt: p.paid_at, plan: p.plan,
      })),
      limited: (payments ?? []).length === 500 || ids.length > 400,
    };
  });


/** Read-only calendar-month subscription receipts from the existing payment ledger.
 * Amounts are gross confirmed payments, not bank settlements or forecasts.
 * Fortaleza calendar boundaries are used consistently with the admin dashboard.
 */
export const getAdminMonthlyReceipts=createServerFn({method:"POST"})
 .middleware([requireSupabaseAuth])
 .inputValidator((input:unknown)=>{
   const year=(input as {year?:unknown}|null)?.year;
   if(typeof year!=="number"||!Number.isInteger(year)||year<2020||year>2100)throw new Error("Ano inválido.");
   return {year};
 })
 .handler(async({context,data})=>{
   const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
   const {data:role,error:roleError}=await supabaseAdmin.rpc("has_role",{_user_id:context.userId,_role:"admin"});
   if(roleError||!role){
     const {data:adminUser}=await supabaseAdmin.auth.admin.getUserById(context.userId);
     const {isAdminMaster}=await import("@/lib/permissions");
     if(!isAdminMaster(adminUser?.user?.email))throw new Error("Acesso restrito ao administrador.");
   }
   const now=new Date(),zone="America/Fortaleza";
   const monthFormat=new Intl.DateTimeFormat("sv-SE",{timeZone:zone,year:"numeric",month:"2-digit"});
   const currentMonth=monthFormat.format(now).slice(0,7);
   const months=Array.from({length:12},(_,i)=>({month:data.year+"-"+String(i+1).padStart(2,"0"),receivedCents:0,paymentCount:0}));
   const byMonth=new Map(months.map(m=>[m.month,m]));
   const since=new Date(data.year+"-01-01T00:00:00-03:00").toISOString();
   const until=new Date((data.year+1)+"-01-01T00:00:00-03:00").toISOString();
   let cursor:string|undefined;
   let invalidRows=0;
   if(since<=now.toISOString()){
     for(;;){
       let q=supabaseAdmin.from("payments").select("id,amount_cents,paid_at")
         .eq("status","approved").eq("payment_type","subscription")
         .gte("paid_at",since).lt("paid_at",until).lte("paid_at",now.toISOString())
         .order("id",{ascending:true}).limit(500);
       if(cursor)q=q.gt("id",cursor);
       const {data:rows,error}=await q;
       if(error)throw new Error("Não foi possível consultar os recebimentos.");
       if(!rows?.length)break;
       for(const row of rows){
         if(!row.paid_at||!Number.isSafeInteger(row.amount_cents)||row.amount_cents<0){invalidRows++;continue;}
         const date=new Date(row.paid_at);
         if(!Number.isFinite(date.getTime())){invalidRows++;continue;}
         const month=byMonth.get(monthFormat.format(date).slice(0,7));
         if(!month){invalidRows++;continue;}
         if(row.amount_cents===0)continue;
         month.receivedCents+=row.amount_cents;month.paymentCount++;
       }
       const last=rows[rows.length-1].id;
       if(!last||last===cursor)throw new Error("Não foi possível validar a paginação dos pagamentos.");
       cursor=last;
     }
   }
   return {year:data.year,currentMonth,months,invalidRows,updatedAt:now.toISOString(),totalCents:months.reduce((sum,m)=>sum+m.receivedCents,0),paymentCount:months.reduce((sum,m)=>sum+m.paymentCount,0)};
 });
