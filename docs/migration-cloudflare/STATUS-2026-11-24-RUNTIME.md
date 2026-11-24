# Status 2026-11-24 — runtime do painel, confirmação de e-mail e exportação privada

Cutover: **continua desligado; 0/8 requisitos marcados**. Nada foi publicado na Cloudflare por este agente.

## Feito (verificado nesta rodada)
1. **Inventário por rota** — `scripts/migration/route-runtime-inventory.mjs` → `INVENTARIO-RUNTIME-2026-11-24.{md,json}`.
   141 rotas; 50 carregam o SDK do backend atual no navegador; 85 usam acesso administrativo no servidor;
   37 usam middleware de sessão; 30 sem dependência própria. Entradas globais `src/start.ts`, `src/router.tsx`,
   `src/routes/__root.tsx` ainda carregam o SDK → toda página o carrega hoje.
2. **Adaptador de backend** — `src/lib/backend/mode.ts` (padrão legado; Cloudflare só com `VITE_BACKEND_MODE=cloudflare`
   e `VITE_CLOUDFLARE_API_BASE` same-origin) e `src/lib/backend/cloudflare-client.ts` (cookie HttpOnly, CSRF de sessão,
   recusa `owner_id/user_id/tenant_id/parent_id` vindos do cliente). Guarda do painel (`_authenticated/route.tsx`)
   usa a sessão Cloudflare somente no modo Cloudflare. Isolamento por tenant segue no Worker (`auth-core.canAccess`).
3. **Confirmação de e-mail obrigatória** — confirmação automática desligada para novos cadastros; teste de indicação
   (2 dias) só após confirmação genuína (gatilho `on_auth_user_email_confirmed`); login de conta não confirmada leva a
   `/verify-email`. As 232 contas existentes já estavam confirmadas: ninguém foi deslogado.
4. **Exportação incremental privada** — `GET /api/public/migration/incremental-export` (assinatura ECDSA, janela 2 min):
   `changes` (keyset updated_at+id), `ids` (checksum por página para detectar exclusões), `credentials`
   (RSA-OAEP-256 + AES-256-GCM por registro, AAD por servidor/campo). Responde 503 `recipient_not_configured`
   até `MIGRATION_EXPORT_RECIPIENT_JWK` (chave PÚBLICA RSA ≥2048 do Worker) existir.
5. **Build Cloudflare** — `npm run build:cloudflare` roda a trava antes do build; hoje falha de propósito (50 rotas + 3 entradas globais).

## Testes rodados
- vitest: backend mode/client (9), export envelope (6), inventário (3), Pix/webhook/Telegram/cadastro/credenciais (57 no total do lote), auth-staging (22).
- node --test: finance-staging 7/7 (Pix R$25 uma vez, replay, concorrência, divergências).
- Falhas pré-existentes não tocadas: `cloudflare/core-api-staging/worker.test.js` (2), `vitrine-video-background-job.test.ts` (3), e suítes `node:test` carregadas pelo vitest (football, radar-bloqueios).

## Bloqueios
- Publicar Workers/D1 e configurar `MIGRATION_EXPORT_RECIPIENT_JWK`: depende da conta Cloudflare do proprietário.
- Branch `cloudflare-auth-hardening-20261124` (PR #36) não está nesta cópia (só `main`); nada dela foi mesclado aqui.
- Migrar as 50 rotas + entradas globais para o cliente Cloudflare exige as APIs equivalentes no Worker.
- Restore PostgreSQL isolado: não executado.
