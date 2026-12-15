import { createFileRoute } from "@tanstack/react-router";

/**
 * Signed data bridge for the WhatsApp assistant (Cloudflare worker).
 * Same ECDSA P-256 key as the notification feed; 5-minute replay window.
 * The worker only asks about the account already linked to the sender's
 * number in its own D1 (set by the logged-in owner at /app/whatsapp).
 * Read-only, except renew_pix, which goes through the same checkout as the
 * panel/Telegram (pending-charge reuse, referral credit, Mercado Pago webhook).
 */
export const Route = createFileRoute("/api/public/whatsapp/assistant")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const raw = await request.text();
        if (raw.length > 4_000) return new Response("Payload too large", { status: 413 });
        const { checkWhatsappBridgeSignature } = await import("@/lib/whatsapp-bridge-auth.server");
        const auth = await checkWhatsappBridgeSignature(raw, request.headers.get("x-wa-signature"));
        if (auth !== "ok") return new Response("wa_assistant_forbidden:" + auth, { status: 403 });
        const { parseAssistantRequest, dnsView, raffleEligible } = await import("@/lib/whatsapp-assistant");
        const req = parseAssistantRequest(raw);
        if (!req) return new Response("Invalid payload", { status: 400 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const db = supabaseAdmin as any;
        const json = (v: unknown) => Response.json(v, { headers: { "cache-control": "no-store" } });

        if (req.action === "account") {
          const [{ data: profile }, { data: subs }, { data: roles }, { data: wallet }, { data: pending }] = await Promise.all([
            db.from("profiles").select("full_name,username,email,is_reseller,credits").eq("id", req.owner).maybeSingle(),
            db.from("subscriptions").select("plan,status,expires_at").eq("user_id", req.owner).order("expires_at", { ascending: false }).limit(3),
            db.from("user_roles").select("role").eq("user_id", req.owner),
            db.from("reseller_wallet").select("credits").eq("reseller_id", req.owner).maybeSingle(),
            db.from("payments").select("amount_cents,plan,expires_at,pix_copy_paste").eq("user_id", req.owner)
              .eq("status", "pending").eq("payment_type", "subscription").gt("expires_at", new Date().toISOString())
              .order("created_at", { ascending: false }).limit(1).maybeSingle(),
          ]);
          if (!profile) return json({ found: false });
          const { PLANS, effectivePriceCents, isChristmasQuarterlyPromoActive, CHRISTMAS_QUARTERLY_PROMO } = await import("@/lib/payments");
          const { getActiveAnnualPromo } = await import("@/lib/annual-promo.server");
          const annual = await getActiveAnnualPromo().catch(() => null);
          const roleSet = new Set((roles ?? []).map((r: any) => r.role));
          const sub = (subs ?? [])[0] ?? null;
          const {isFirstMonthEligible}=await import("@/lib/first-month-offer.server");
          const {FIRST_MONTH_OFFER}=await import("@/lib/first-month-offer");
          const {canCreateActivationOrder}=await import("@/lib/telegram-activation-pix.server");
          const [{data:approved,error:approvedError},access,firstMonth]=await Promise.all([
            db.from("payments").select("id").eq("user_id",req.owner).eq("status","approved").in("plan",["monthly","quarterly","yearly","credits_10","credits_30","credits_50"]).limit(1),
            canCreateActivationOrder(req.owner),isFirstMonthEligible(req.owner),
          ]);
          if(approvedError)return new Response("DB error",{status:503});
          const plans = PLANS.map((p) => ({
            id: p.id, name: p.name,
            priceCents: p.id==="monthly"&&firstMonth?FIRST_MONTH_OFFER.priceCents:p.id === "yearly" && annual ? annual.priceCents : effectivePriceCents(p),
            regularCents: p.priceCents,
          }));
          const promos: { title: string; until: string }[] = [];
          if (isChristmasQuarterlyPromoActive()) promos.push({ title: "Natal: plano Trimestral por R$ 50,00 (de R$ 65,00)", until: CHRISTMAS_QUARTERLY_PROMO.endsAt });
          if (annual) promos.push({ title: `Plano Anual por R$ ${(annual.priceCents / 100).toFixed(2).replace(".", ",")}`, until: annual.endsAt });
          return json({
            found: true,
            firstMonthEligible:firstMonth,operationalAccess:access.allowed,conversionPaid:access.allowed||!!approved?.length,
            name: profile.full_name || profile.username || null,
            username: profile.username || null,
            email: profile.email || null,
            roles: { admin: roleSet.has("admin"), reseller: roleSet.has("reseller") || profile.is_reseller === true, subReseller: roleSet.has("sub_reseller") },
            resellerCredits: wallet ? Number(wallet.credits) || 0 : null,
            subscription: sub ? { plan: sub.plan, status: sub.status, expiresAt: sub.expires_at } : null,
            plans, promos,
            pendingPix: pending?.pix_copy_paste ? { amountCents: pending.amount_cents, plan: pending.plan, expiresAt: pending.expires_at } : null,
          });
        }

        if (req.action === "dns") {
          const { data, error } = await db.from("servers")
            .select("name,host,current_status,dns_status,last_checked_at,last_latency_ms,interval_seconds,monitoring_paused,consecutive_failures")
            .eq("owner_id", req.owner).is("auto_excluded_at", null).order("name", { ascending: true }).limit(60);
          if (error) return new Response("DB error", { status: 500 });
          const now = Date.now();
          return json({ servers: (data ?? []).map((s: any) => dnsView(s, now)), at: new Date(now).toISOString() });
        }

        if (req.action === "raffle_eligible") {
          const [{ data: subs }, { data: profile }, { data: wallet }, { data: roles }] = await Promise.all([
            db.from("subscriptions").select("plan,status,expires_at").eq("user_id", req.owner),
            db.from("profiles").select("full_name,is_reseller,credits").eq("id", req.owner).maybeSingle(),
            db.from("reseller_wallet").select("credits").eq("reseller_id", req.owner).maybeSingle(),
            db.from("user_roles").select("role").eq("user_id", req.owner),
          ]);
          const roleSet = new Set((roles ?? []).map((r: any) => r.role));
          const reseller = profile?.is_reseller === true || roleSet.has("reseller") || roleSet.has("sub_reseller");
          const credits = Math.max(Number(profile?.credits) || 0, Number(wallet?.credits) || 0);
          return json({ eligible: raffleEligible(subs ?? [], reseller, credits), fullName: profile?.full_name || null });
        }

        if (req.action === "activation_access") {
          const { canCreateActivationOrder } = await import("@/lib/telegram-activation-pix.server");
          try { return json(await canCreateActivationOrder(req.owner)); }
          catch { return json({ allowed: false, error: "entitlement_unavailable" }); }
        }

        if (req.action === "wallet_topup") {
          const { canCreateActivationOrder, privateFinancialRequest } = await import("@/lib/telegram-activation-pix.server");
          let access;
          try { access = await canCreateActivationOrder(req.owner); }
          catch { return json({ status: 503, data: { error: "Não foi possível verificar sua assinatura agora." } }); }
          if (!access.allowed) return json({ status: 403, data: { error: "A carteira é exclusiva para assinantes ativos e revendas com créditos." } });
          try {
            const r = await privateFinancialRequest("/internal/telegram/wallet/topup", req.owner, { requestId: req.requestId, amountCents: req.amountCents });
            return json({ status: r.status, data: r.data });
          } catch { return json({ status: 503, data: { error: "Gateway indisponível. Confira seu extrato antes de tentar de novo." } }); }
        }

        if (req.action === "activation_create" || req.action === "activation_status") {
          const { canCreateActivationOrder, privateFinancialRequest } = await import("@/lib/telegram-activation-pix.server");
          if (req.action === "activation_status") {
            try {
              const r = await privateFinancialRequest("/internal/telegram/pix/status", req.owner, { orderId: req.orderId });
              return json({ status: r.status, order: r.data });
            } catch { return json({ status: 503, order: null }); }
          }
          // Same entitlement rule and the same Cloudflare checkout as the panel and Telegram.
          const { normalizeActivationIdentifier } = await import("@/lib/activation-identifier");
          const identifier = normalizeActivationIdentifier(req.appId, req.identifier);
          if (!identifier) return json({ status: 400, order: { error: "Identificador inválido para este aplicativo." } });
          let access;
          try { access = await canCreateActivationOrder(req.owner); }
          catch { return json({ status: 503, order: { error: "Não foi possível verificar sua assinatura agora. Nenhuma cobrança foi criada." } }); }
          if (!access.allowed) return json({ status: 403, order: { error: "not_entitled" } });
          try {
            const r = await privateFinancialRequest(req.method === "wallet" ? "/internal/telegram/wallet/spend" : "/internal/telegram/pix/create", req.owner, {
              appId: req.appId, mac: identifier, requestId: req.requestId, acknowledged: true, giftEligible: access.giftEligible,
              ...(typeof req.appPassword === "string" && req.appPassword.length <= 64 ? { appPassword: req.appPassword } : {}),
              ...(req.method === "wallet" ? { expectedCents: req.expectedCents } : {}),
            });
            return json({ status: r.status, order: r.data });
          } catch { return json({ status: 503, order: { error: "Gateway indisponível. Confira seus pedidos antes de tentar de novo." } }); }
        }

        // Read-only resend: never generate another charge just because a code was requested.
        if(req.action==="renew_pending"){
          let query=db.from("payments").select("id,amount_cents,plan,expires_at,pix_copy_paste,pix_qr_code,referral_discount_cents,raw_payload").eq("user_id",req.owner).eq("payment_type","subscription").eq("status","pending").gt("expires_at",new Date().toISOString());
          if(req.plan)query=query.eq("plan",req.plan);
          const {data,error}=await query.order("created_at",{ascending:false}).limit(1).maybeSingle();
          if(error)return new Response("DB error",{status:503});
          if(!data)return json({type:"none"});
          const code=data.pix_copy_paste||data.pix_qr_code;
          if(!code)return json({type:"busy"});
          const qr=data.raw_payload?.point_of_interaction?.transaction_data?.qr_code_base64;
          const names:Record<string,string>={monthly:"Mensal",quarterly:"Trimestral",yearly:"Anual",credits_10:"10 créditos",credits_30:"30 créditos",credits_50:"50 créditos"};
          return json({type:"pix",paymentId:data.id,code,planName:names[data.plan]||data.plan,amountCents:data.amount_cents,discountCents:data.referral_discount_cents??0,expiresAt:data.expires_at,...(typeof qr==="string"&&qr.length>100&&qr.length<400000?{qrBase64:qr}:{})});
        }
        if(req.action==="renew_status"){
          const {data,error}=await db.from("payments").select("id,status,plan,expires_at").eq("id",req.orderId).eq("user_id",req.owner).eq("payment_type","subscription").maybeSingle();
          if(error)return new Response("DB error",{status:503});
          if(!data)return json({status:"unknown"});
          if(data.status==="approved"){
            const {data:sub,error:subError}=await db.from("subscriptions").select("plan,status,expires_at").eq("user_id",req.owner).eq("status","active").gt("expires_at",new Date().toISOString()).order("expires_at",{ascending:false}).limit(1).maybeSingle();
            if(subError)return new Response("DB error",{status:503});
            return json({status:"approved",plan:data.plan,subscription:sub||null});
          }
          return json({status:data.status,expiresAt:data.expires_at});
        }
        // renew_pix
        const { buildSubscriptionPix } = await import("@/lib/telegram-billing-pix.server");
        try {
          const r: any = await buildSubscriptionPix(req.owner, req.pack, req.plan);
          if (r?.type === "pix" && r.code) {
            const { data: pay } = await db.from("payments").select("raw_payload").eq("user_id", req.owner)
              .eq("status", "pending").eq("pix_copy_paste", r.code).limit(1).maybeSingle();
            const qr = pay?.raw_payload?.point_of_interaction?.transaction_data?.qr_code_base64;
            if (typeof qr === "string" && qr.length > 100 && qr.length < 400_000) r.qrBase64 = qr;
          }
          return json(r);
        } catch (e) {
          return json({ type: "error", message: e instanceof Error ? e.message.slice(0, 200) : "Não foi possível gerar o Pix." });
        }
      },
    },
  },
});
