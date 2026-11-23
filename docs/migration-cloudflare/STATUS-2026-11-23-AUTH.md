# Auth Cloudflare (staging) — rodada 23/11/2026 19:50 UTC

## Feito e testado
- `cloudflare/auth-staging/`: núcleo de login (PBKDF2-SHA256 100k), sessões com hash do token em D1, expiração por inatividade (30 min) e absoluta (7 dias), renovação com rotação e revogação da família inteira em caso de reutilização (replay), logout e logout geral, bloqueio após 5 falhas/15 min, recuperação de conta de uso único sem revelar se o e-mail existe, CSRF por Origin + double-submit ligado à sessão, cookies `__Host-` Secure/HttpOnly/SameSite, isolamento por cliente (dono, revenda ancestral via parent_id, admin).
- Transferência sem credenciais em claro: no primeiro login, a senha digitada é conferida uma vez no Auth atual e um hash NOVO é gravado; o hash de origem nunca é copiado; a sessão temporária na origem é encerrada. Desligado por padrão (`TRANSFER_ENABLED=false`) e restrito a `STAGING_ALLOWED_EMAILS`.
- 10 testes passando (`bunx vitest run cloudflare/auth-staging`).
- Inventário exato: `INVENTARIO-DEPENDENCIAS-2026-11-23.md`.

## Bloqueado (não executado)
- Deploy do Worker e aplicação de `schema.sql` no D1: o agente não tem credencial Cloudflare nesta sessão. Passos: `wrangler d1 execute streammonitor-migration-pilot --remote --file cloudflare/auth-staging/schema.sql`; `wrangler secret put AUTH_SECRET` (≥32 chars); configurar `ALLOWED_ORIGINS`, `STAGING_ALLOWED_EMAILS` (só contas de teste), `AUTH_STAGING_ENABLED=true`; `wrangler deploy` em `cloudflare/auth-staging`.
- CDC: exige gatilhos no PostgreSQL de produção; não aplicado (regra de não alterar a produção). Requer aprovação explícita.
- Restore PostgreSQL isolado: nenhum artefato de dump disponível no ambiente do agente. **Restore NÃO validado.**
- Adaptadores Pix/Telegram/credenciais IPTV na Cloudflare: não iniciados nesta rodada.
- Frontend continua 100% no Lovable Cloud. Corte segue 0/8; `migration_cutover_control.enabled=0` intocado.
