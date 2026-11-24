# Inventário de dependências de runtime por rota

Gerado por `scripts/migration/route-runtime-inventory.mjs` em 2026-11-24T14:50:48.736Z. Somente nomes de módulos; nenhum valor ou credencial.

- Rotas analisadas: **141**
- Rotas que carregam o SDK do backend atual no navegador: **50**
- Rotas com acesso administrativo ao backend atual no servidor: **85**
- Rotas com middleware de sessão do backend atual: **37**
- Rotas já sem dependência própria do backend atual: **30**
- Entradas globais (carregadas em toda página) que ainda usam o SDK no navegador: `src/start.ts`, `src/router.tsx`, `src/routes/__root.tsx`
  → enquanto houver entrada global, **todas** as páginas ainda carregam o SDK no navegador.

Substitutos: SDK no navegador → `src/lib/backend/cloudflare-client.ts` (sessão por cookie HttpOnly, CSRF, escopo de tenant pela sessão); acesso administrativo no servidor → Worker Cloudflare com D1/R2 (`cloudflare/auth-staging`, `cloudflare/finance-staging`, `cloudflare/core-api-staging`).

| Rota | Navegador (SDK) | Servidor (admin) | Middleware sessão | Via módulos |
|---|---|---|---|---|
| `src/routes/$slug.tsx` | sim | — | — | `src/routes/$slug.tsx` |
| `src/routes/[.]lovable.oauth.consent.tsx` | sim | — | — | `src/routes/[.]lovable.oauth.consent.tsx` |
| `src/routes/[.mcp]/invoke-tool/$tool.ts` | — | sim | — |  |
| `src/routes/[.mcp]/list-tools.ts` | — | sim | — |  |
| `src/routes/[.well-known]/oauth-protected-resource.ts` | — | sim | — |  |
| `src/routes/__root.tsx` | sim | sim | sim | `src/routes/__root.tsx` |
| `src/routes/_authenticated/app.achievements.tsx` | sim | sim | sim | `src/routes/_authenticated/app.achievements.tsx` |
| `src/routes/_authenticated/app.admin.android-play.tsx` | — | — | — |  |
| `src/routes/_authenticated/app.admin.stream-play-versions.tsx` | — | — | — |  |
| `src/routes/_authenticated/app.admin.telegram-guard.tsx` | sim | — | — | `src/routes/_authenticated/app.admin.telegram-guard.tsx` |
| `src/routes/_authenticated/app.admin.tsx` | sim | sim | sim | `src/components/admin/paused-servers-panel.tsx`, `src/components/storage-report-card.tsx`, `src/lib/permissions.ts`, `src/routes/_authenticated/app.admin.tsx` |
| `src/routes/_authenticated/app.admin_.aplicativos-parceiros.tsx` | sim | sim | sim | `src/lib/permissions.ts`, `src/routes/_authenticated/app.admin_.aplicativos-parceiros.tsx` |
| `src/routes/_authenticated/app.admin_.ativacoes.tsx` | sim | — | — | `src/lib/permissions.ts`, `src/routes/_authenticated/app.admin_.ativacoes.tsx` |
| `src/routes/_authenticated/app.admin_.core-logs.tsx` | sim | — | — | `src/routes/_authenticated/app.admin_.core-logs.tsx` |
| `src/routes/_authenticated/app.admin_.modelos-video.tsx` | sim | sim | sim | `src/lib/permissions.ts`, `src/lib/vitrine-video-template-upload.ts`, `src/routes/_authenticated/app.admin_.modelos-video.tsx` |
| `src/routes/_authenticated/app.admin_.observabilidade.tsx` | sim | sim | sim | `src/routes/_authenticated/app.admin_.observabilidade.tsx` |
| `src/routes/_authenticated/app.admin_.radar-bloqueios.tsx` | sim | — | — | `src/lib/permissions.ts`, `src/routes/_authenticated/app.admin_.radar-bloqueios.tsx` |
| `src/routes/_authenticated/app.admin_.vitrine-futebol.tsx` | sim | sim | sim | `src/components/vitrine/vitrine-football-studio.tsx`, `src/lib/permissions.ts`, `src/routes/_authenticated/app.admin_.vitrine-futebol.tsx` |
| `src/routes/_authenticated/app.ai-integration.tsx` | sim | — | — | `src/hooks/use-subscription.ts`, `src/routes/_authenticated/app.ai-integration.tsx` |
| `src/routes/_authenticated/app.ajuda.tsx` | sim | — | — | `src/components/app-shell.tsx`, `src/components/telegram-banner.tsx`, `src/hooks/use-subscription.ts`, `src/lib/permissions.ts` |
| `src/routes/_authenticated/app.alerts.tsx` | sim | sim | sim | `src/hooks/use-subscription.ts`, `src/routes/_authenticated/app.alerts.tsx` |
| `src/routes/_authenticated/app.api-integrations.tsx` | — | sim | sim |  |
| `src/routes/_authenticated/app.ativacao-aplicativos.tsx` | sim | — | sim | `src/routes/_authenticated/app.ativacao-aplicativos.tsx` |
| `src/routes/_authenticated/app.auditoria.tsx` | sim | sim | sim | `src/routes/_authenticated/app.auditoria.tsx` |
| `src/routes/_authenticated/app.central-clientes.tsx` | sim | — | — | `src/routes/_authenticated/app.central-clientes.tsx` |
| `src/routes/_authenticated/app.central.tsx` | sim | sim | sim | `src/components/alert-delivery-health-panel.tsx`, `src/components/history-report-panel.tsx`, `src/routes/_authenticated/app.central.tsx` |
| `src/routes/_authenticated/app.conteudo-servidor.tsx` | — | sim | sim |  |
| `src/routes/_authenticated/app.detector.tsx` | — | sim | sim |  |
| `src/routes/_authenticated/app.diagnostico.index.tsx` | sim | sim | sim | `src/hooks/use-subscription.ts` |
| `src/routes/_authenticated/app.divulgacao.tsx` | sim | — | sim | `src/components/vitrine/vitrine-studio.tsx` |
| `src/routes/_authenticated/app.evidencias.tsx` | sim | — | — | `src/routes/_authenticated/app.evidencias.tsx` |
| `src/routes/_authenticated/app.falhas.tsx` | sim | — | — | `src/routes/_authenticated/app.falhas.tsx` |
| `src/routes/_authenticated/app.index.tsx` | sim | sim | sim | `src/components/app-shell.tsx`, `src/components/telegram-banner.tsx`, `src/hooks/use-subscription.ts`, `src/lib/permissions.ts` +2 |
| `src/routes/_authenticated/app.indique.tsx` | — | sim | sim |  |
| `src/routes/_authenticated/app.inteligencia.$media.$id.tsx` | — | sim | sim |  |
| `src/routes/_authenticated/app.inteligencia.index.tsx` | sim | sim | sim | `src/hooks/use-subscription.ts` |
| `src/routes/_authenticated/app.memoria.tsx` | — | — | — |  |
| `src/routes/_authenticated/app.pagina.tsx` | sim | — | — | `src/components/reseller/reseller-status-settings.tsx`, `src/routes/_authenticated/app.pagina.tsx` |
| `src/routes/_authenticated/app.parceiro-aplicativo.tsx` | — | sim | sim |  |
| `src/routes/_authenticated/app.performance.tsx` | — | sim | sim |  |
| `src/routes/_authenticated/app.radar-bloqueios.tsx` | sim | — | — | `src/routes/_authenticated/app.radar-bloqueios.tsx` |
| `src/routes/_authenticated/app.radar.tsx` | — | sim | sim |  |
| `src/routes/_authenticated/app.ranking.tsx` | sim | — | — | `src/routes/_authenticated/app.ranking.tsx` |
| `src/routes/_authenticated/app.reseller.tsx` | sim | sim | sim | `src/hooks/use-subscription.ts`, `src/routes/_authenticated/app.reseller.tsx` |
| `src/routes/_authenticated/app.servers.$id.tsx` | sim | sim | sim | `src/components/dns/correlation-panel.tsx`, `src/components/dns/dns-panel.tsx`, `src/components/dns/radar-inteligente-dns.tsx`, `src/components/global-check-map.tsx` +3 |
| `src/routes/_authenticated/app.servers.index.tsx` | sim | — | — | `src/components/app-shell.tsx`, `src/components/telegram-banner.tsx`, `src/hooks/use-subscription.ts`, `src/lib/permissions.ts` +2 |
| `src/routes/_authenticated/app.servers.new.tsx` | sim | sim | sim | `src/hooks/use-subscription.ts`, `src/routes/_authenticated/app.servers.new.tsx` |
| `src/routes/_authenticated/app.store.tsx` | sim | sim | sim | `src/routes/_authenticated/app.store.tsx` |
| `src/routes/_authenticated/app.stream-doctor.tsx` | — | — | — |  |
| `src/routes/_authenticated/app.subscription.tsx` | sim | sim | sim | `src/hooks/use-subscription.ts`, `src/routes/_authenticated/app.subscription.tsx` |
| `src/routes/_authenticated/app.tsx` | sim | — | — | `src/components/app-shell.tsx`, `src/components/telegram-banner.tsx`, `src/hooks/use-subscription.ts`, `src/lib/permissions.ts` |
| `src/routes/_authenticated/app.tvplus-express.tsx` | sim | — | — | `src/routes/_authenticated/app.tvplus-express.tsx` |
| `src/routes/_authenticated/route.tsx` | sim | sim | sim | `src/components/app-shell.tsx`, `src/components/telegram-banner.tsx`, `src/hooks/use-subscription.ts`, `src/lib/permissions.ts` +1 |
| `src/routes/_authenticated/vitrine-ai.tsx` | sim | — | sim | `src/components/app-shell.tsx`, `src/components/telegram-banner.tsx`, `src/components/vitrine/vitrine-studio.tsx`, `src/hooks/use-subscription.ts` +1 |
| `src/routes/_authenticated/vitrine-banner.tsx` | sim | sim | sim | `src/components/app-shell.tsx`, `src/components/telegram-banner.tsx`, `src/hooks/use-subscription.ts`, `src/lib/permissions.ts` |
| `src/routes/_authenticated/vitrine-futebol.tsx` | sim | sim | sim | `src/components/app-shell.tsx`, `src/components/telegram-banner.tsx`, `src/components/vitrine/vitrine-football-studio.tsx`, `src/hooks/use-subscription.ts` +1 |
| `src/routes/_authenticated/vitrine-video-modelos.tsx` | sim | sim | sim | `src/components/app-shell.tsx`, `src/components/telegram-banner.tsx`, `src/hooks/use-subscription.ts`, `src/lib/permissions.ts` |
| `src/routes/_authenticated/vitrine-video.tsx` | sim | sim | sim | `src/lib/permissions.ts`, `src/routes/_authenticated/vitrine-video.tsx` |
| `src/routes/admin.tsx` | — | — | — |  |
| `src/routes/ajuda.$slug.tsx` | sim | — | — | `src/routes/ajuda.$slug.tsx` |
| `src/routes/alertas-telegram.tsx` | — | — | — |  |
| `src/routes/api/openapi[.]json.ts` | — | — | — |  |
| `src/routes/api/openapi[.]yaml.ts` | — | — | — |  |
| `src/routes/api/public/account-availability.ts` | — | sim | — |  |
| `src/routes/api/public/acquisition/visit.ts` | — | sim | — |  |
| `src/routes/api/public/analytics/event.ts` | — | sim | — |  |
| `src/routes/api/public/android/associate.ts` | — | — | — |  |
| `src/routes/api/public/android/config.ts` | — | — | — |  |
| `src/routes/api/public/android/login.ts` | — | — | — |  |
| `src/routes/api/public/android/refresh.ts` | — | — | — |  |
| `src/routes/api/public/android/status.ts` | — | — | — |  |
| `src/routes/api/public/android/version.ts` | — | — | — |  |
| `src/routes/api/public/core/live-diag.ts` | — | — | — |  |
| `src/routes/api/public/core/report.ts` | — | sim | — |  |
| `src/routes/api/public/core/stream.ts` | — | sim | — |  |
| `src/routes/api/public/core/task.ts` | — | sim | — |  |
| `src/routes/api/public/cron/api-webhooks.ts` | — | sim | — |  |
| `src/routes/api/public/cron/billing.ts` | — | sim | — |  |
| `src/routes/api/public/cron/check.ts` | — | sim | — |  |
| `src/routes/api/public/cron/cloudflare-edge-announcement.ts` | — | sim | — |  |
| `src/routes/api/public/cron/digest.ts` | — | sim | — |  |
| `src/routes/api/public/cron/dns-alerts.ts` | — | sim | — |  |
| `src/routes/api/public/cron/dns-recovery.ts` | — | sim | — |  |
| `src/routes/api/public/cron/iptv-notifications.ts` | — | sim | — |  |
| `src/routes/api/public/cron/monitor.ts` | — | sim | — |  |
| `src/routes/api/public/cron/notifications.ts` | — | sim | — |  |
| `src/routes/api/public/cron/observability.ts` | — | sim | — |  |
| `src/routes/api/public/cron/perf.ts` | — | sim | — |  |
| `src/routes/api/public/cron/radar.ts` | — | sim | — |  |
| `src/routes/api/public/cron/referral-launch.ts` | — | sim | — |  |
| `src/routes/api/public/cron/service-update-2026.ts` | — | sim | — |  |
| `src/routes/api/public/edge-backup/enroll.ts` | — | sim | — |  |
| `src/routes/api/public/edge-backup/manifest.ts` | — | sim | — |  |
| `src/routes/api/public/edge-backup/sign.ts` | — | sim | — |  |
| `src/routes/api/public/edge-dns/report.ts` | — | sim | — |  |
| `src/routes/api/public/edge-dns/targets.ts` | — | sim | — |  |
| `src/routes/api/public/edge-metrics/rollups.ts` | — | sim | — |  |
| `src/routes/api/public/edge-telegram/dispatch.ts` | — | sim | — |  |
| `src/routes/api/public/health.ts` | — | sim | — |  |
| `src/routes/api/public/login.ts` | — | sim | — |  |
| `src/routes/api/public/migration/incremental-export.ts` | — | sim | — |  |
| `src/routes/api/public/migration/shadow-metadata.ts` | — | sim | — |  |
| `src/routes/api/public/migration/shadow-profiles.ts` | — | sim | — |  |
| `src/routes/api/public/migration/snapshot.ts` | — | sim | — |  |
| `src/routes/api/public/radar.ts` | — | sim | — |  |
| `src/routes/api/public/regions/heartbeat.ts` | — | sim | — |  |
| `src/routes/api/public/regions/report.ts` | — | sim | — |  |
| `src/routes/api/public/regions/targets.ts` | — | sim | — |  |
| `src/routes/api/public/signup.ts` | — | sim | — |  |
| `src/routes/api/public/status/$slug.ts` | — | sim | — |  |
| `src/routes/api/public/stream-doctor-verify.ts` | — | sim | — |  |
| `src/routes/api/public/telegram-ai-verify.ts` | — | — | — |  |
| `src/routes/api/public/telegram/webhook.ts` | — | sim | — |  |
| `src/routes/api/public/tmdb/catalog.ts` | — | sim | — |  |
| `src/routes/api/public/vitrine-exemplos/$slug.ts` | — | sim | — |  |
| `src/routes/api/public/webhooks/mercadopago.ts` | — | sim | — |  |
| `src/routes/api/v1.ts` | — | sim | — |  |
| `src/routes/api/v1/$.ts` | — | sim | — |  |
| `src/routes/aplicativos.tsx` | — | sim | sim |  |
| `src/routes/auth.tsx` | sim | sim | sim | `src/routes/auth.tsx` |
| `src/routes/blog.como-evitar-queda-iptv.tsx` | — | — | — |  |
| `src/routes/blog.como-saber-se-servidor-iptv-caiu.tsx` | — | — | — |  |
| `src/routes/blog.dns-iptv-nao-resolve.tsx` | — | — | — |  |
| `src/routes/blog.tsx` | — | — | — |  |
| `src/routes/convite.$slug.tsx` | — | sim | sim |  |
| `src/routes/developers.changelog.tsx` | — | — | — |  |
| `src/routes/developers.tsx` | — | — | — |  |
| `src/routes/dns.tsx` | sim | — | — | `src/routes/dns.tsx` |
| `src/routes/download.android.tsx` | — | — | — |  |
| `src/routes/index.tsx` | — | — | — |  |
| `src/routes/mcp.ts` | — | sim | — |  |
| `src/routes/monitoramento-dns.tsx` | — | — | — |  |
| `src/routes/monitoramento-iptv.tsx` | — | — | — |  |
| `src/routes/privacidade.tsx` | — | — | — |  |
| `src/routes/reset-password.tsx` | sim | — | — | `src/routes/reset-password.tsx` |
| `src/routes/revendedor-stream-monitor.tsx` | — | — | — |  |
| `src/routes/robots[.]txt.ts` | — | — | — |  |
| `src/routes/sitemap[.]xml.ts` | — | — | — |  |
| `src/routes/status.$slug.tsx` | sim | — | — | `src/components/global-check-map.tsx`, `src/routes/status.$slug.tsx` |
| `src/routes/status.revenda.$slug.tsx` | sim | — | — | `src/routes/status.revenda.$slug.tsx` |
| `src/routes/verify-email.tsx` | sim | — | — | `src/routes/verify-email.tsx` |
