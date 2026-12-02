# STREAM MONITOR API

## Migração Cloudflare — 24/11/2026
- [ ] Auditar acesso real Cloudflare, origem e oito requisitos de corte com evidências atuais
- [ ] Corrigir bloqueadores de segurança Auth/D1 em staging e testar persistência/isolamento
- [ ] Restringir ranking autenticado sem restaurar privilégios anon retirados
- [ ] Atualizar inventário de dependências e relatório de paridade/rollback
- [ ] Executar backfill, sincronização, restauração e testes integrados quando os recursos e autorizações estiverem disponíveis
- [ ] Corte final: somente após paridade comprovada e aprovação explícita; não desligar origem

## DNS/HTTP flapping (19/11/2026)
- [ ] Implementar controlador D1 atômico, recuperação de 5 minutos e fila de eventos
- [ ] Integrar Worker com prioridade por minuto e ponte existente sem envio de teste
- [ ] Testar flapping, concorrência e documentar bloqueios de ativação

## Correção PIX solicitada

- [ ] Confirmar pagamento real do primeiro cliente da imagem e liberar o acesso comprado
- [ ] Corrigir confirmação/ativação PIX e verificação administrativa para novos clientes
- [ ] Validar reconciliação e testes sem duplicar benefícios

- [x] Fase 1 — Auditoria e arquitetura
- [x] Fase 2 — Banco, planos, API Keys, scopes e segurança
- [x] Fase 3 — Gateway, autenticação, quotas, request ID e logs
- [x] Fase 4 — Endpoints operacionais
- [x] Fase 5 — Incidentes, histórico e analytics
- [x] Fase 6 — Anomalias e contexto para IA
- [ ] Fase 7 — Webhooks, HMAC, retry e entregas (falta conectar a emissão aos eventos de monitoramento)
- [x] Fase 8 — Painel API & Integrações
- [x] Fase 9 — Admin API
- [ ] Fase 10 — Developers, OpenAPI, referência e sandbox (portal e OpenAPI JSON prontos; falta referência interativa e sincronizar YAML)

## Pendências comerciais

- [x] Checkout separado dos planos normais da plataforma, reutilizando o PIX existente e ativação automática
- [ ] Controles avançados de IP, origem, escopos e limites no painel administrativo
- [ ] Validação visual autenticada (bloqueada: não há sessão de teste disponível)

## Cadastro simples e seguro

- [x] Cadastro essencial com e-mail obrigatório, usuário exclusivo e confirmação de senha
- [x] Cadastro rápido com sugestão de usuário e senha segura
- [x] Validação em tempo real e recuperação de conta sem mensagens técnicas
- [x] Proteção adaptativa por IP + identidade, sem bloqueio injusto de redes compartilhadas
- [x] Painel administrativo com categorias e detalhe técnico seguro
- [x] Testes de validação, compilação e interface em desktop e celular

## 7 módulos
- [x] 3) Telegram Delivery Guard (fila, retry, dead letter, admin)
- [ ] 1) Escudo de Segurança  - [ ] 2) Central de Diagnóstico com Memória  - [ ] 4) Evidências
- [ ] 5) Auditoria Visual  - [ ] 6) Radar de Falhas Históricas  - [ ] 7) Vitrine IA

## Otimização da campanha Meta (13/11/2026)
- [x] Ler resultados atuais da campanha (público, posicionamento, horário, região)
- [x] Instalar Pixel 2289395685308884 com consentimento (PageView, CompleteRegistration só após conta criada, UTM, sem duplicar)
- [x] Medir funil: chegada pelo anúncio → início do cadastro → cadastro concluído
- [x] Página: caminho direto para criar conta (todos os botões), mensagem principal
- [x] Vídeo curto 15–30s sem capas de filmes, para aprovação
- [x] Público 25–54 + interesses de servidores aplicado (aprovado)
- [x] Proposta de campanha Leads/CompleteRegistration (sem criar) + Instagram
- [x] Relatório final

## Migração Cloudflare — Vitrine principal (02/12/2026)
- [x] Adaptar /vitrine-ai e /app/divulgacao sem SDK legado no modo Cloudflare
- [x] Implementar marca, catálogo, gerações, limites D1 e arquivos R2 com sessão/tenant
- [x] Testar contratos nativos, frontend, typecheck e auditoria sem liberar cutover
- [ ] Provisionar schema D1, bucket R2, segredo TMDB e service bindings em staging; validar com sessão real
