# Migração Cloudflare — 26/11/2026

## Implantação isolada de autenticação
- D1 `streammonitor-auth-isolated`: sete tabelas de auth, sem dados de clientes.
- Worker `streammonitor-auth-staging`: deployment e7c5f1ad-daa0-4cba-9d75-093a20d76834, versão 399516b2-649c-434e-93a3-d0eea7c398ff.
- Endereço de teste: https://streammonitor-auth-staging.victorsampaio133.workers.dev/auth/signup/form
- Cadastro e recuperação habilitados apenas nesse ambiente; transferência de usuários desabilitada. E-mail limitado ao administrador autorizado; segredo fora do Git. Configuração do repositório permanece fail-closed por padrão.
- API confirmou implantação, binding D1, binding de e-mail e banco inicialmente vazio. Não houve disparo de e-mail. HTTP de teste bloqueado pelo ambiente de execução (403: requests not allowed), sem validação ponta a ponta. O cookie e a identidade desse serviço não foram integrados ao gateway de produção.

## Reconciliação do catálogo DNS
O auditor registrou falha por opção redirect:error. Corrigido para redirect:manual, com rejeição explícita de todo HTTP 3xx antes de processar o conteúdo. Não encaminha assinatura para outro endereço. Worker streammonitor-migration-reconcile atualizado a partir do script implantado, com bindings preservados. Versão anterior e24163fc-616f-492e-bb9d-d04792098c37, nova 25bb14e7-8619-4938-9ced-0c25974f6d1d. Confirmação de nova sincronização ainda pendente. Nenhuma alteração de DNS/monitoramento de produção.

## Pendências verificadas
353 contas espelhadas, 344 confirmadas; 229 contas com importação de autenticação criptografada verificada e 124 sem registro verificado. 468 servidores espelhados, 0 linhas na tabela migration_server_credentials_encrypted_stage; outras rotas de importação precisam ser auditadas antes de concluir cobertura. 13 dos 14 módulos auto_shadow marcados metadata_synced; catálogo DNS falhava antes do patch. Todos os oito requisitos formais permanecem não verificados. Não habilitar cutover com base em contagens, testes isolados ou implantação do Worker. Ainda é necessária integração de login/sessão, importação atualizada, paridade financeira, sincronização, testes de backup/restore, Telegram e frontend. Domínio principal, origem e pagamentos não modificados.
