# Vitrine nativa em staging

O ambiente privado `streammonitor-vitrine-ai-staging` reutiliza a implementação do Worker existente. O Worker de produção `streammonitor-vitrine-ai` e seu `/generate` permanecem intactos. As rotas `/native/*` usam somente a sessão HttpOnly e o CSRF verificados pelo CORE privado.

## Provisionamento necessário

1. Criar o bucket R2 privado `streammonitor-vitrine-staging` (sem acesso público).
2. Aplicar `schema.sql` no D1 existente `streammonitor-migration-pilot`.
3. Implantar o ambiente privado com `wrangler.staging.jsonc`, mantendo `AI`, `CORE`, `MIGRATION_DB` e `VITRINE_ASSETS`. O catálogo utiliza o segredo `TMDB_API_KEY` já configurado no gateway privado, sem copiá-lo.
4. No gateway `original-frontend-gateway.mjs`, acrescentar o service binding `VITRINE` apontando para `streammonitor-vitrine-ai-staging` e manter os bindings `CORE` e `MIGRATION_DB` existentes. Publicá-lo somente em `staging.streammonitor.site`; nenhuma rota de produção ou DNS é configurada aqui.
5. A aplicação em modo Cloudflare usa `VITE_CLOUDFLARE_API_BASE=/cf-api`.

Rotas same-origin: `/cf-api/v1/vitrine/identity`, `/brand`, `/brand/logo`, `/generations`, `/generations/:id/file`, `/quota`, `/catalog`, `/catalog/detail` e `/ai/generate`. Mutações exigem CSRF; o proprietário e o caminho R2 vêm exclusivamente da sessão. O PNG é enviado antes do metadado D1 com ID idempotente, permitindo repetir uma resposta perdida sem gerar nova IA ou consumir outra cota.

Nenhum binding ou teste local comprova provisionamento real. O gate de cutover permanece desativado.
