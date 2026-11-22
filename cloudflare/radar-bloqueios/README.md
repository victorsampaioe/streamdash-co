# Stream Monitor — Radar de Bloqueios (implantação privada)

## Contrato de privacidade do Radar DNS (22/11/2026)

A implementação foi integrada **ao Radar DNS existente**, sem criar um serviço independente. O processamento continua na Cloudflare (Worker + D1; outbox preparada para Queues). O frontend é apenas a interface.

**Separação obrigatória:**
- O Worker `streammonitor-radar-bloqueios` executa classificações em segundo plano. O provedor externo só pode ser consultado após autorização, revisão de direitos e liberação explícita dos dois controles necessários; não envia a lista de DNS dos clientes.
- O Worker `streammonitor-dns-history` expõe `GET /v1/admin/radar` somente após validar o JWT com o provedor de identidade e confirmar a função administrativa. A resposta administrativa contém nomes de fontes, documentos, URLs, evidências verificáveis, erros e histórico. Custos e cotas aparecem como **não monitorados**, nunca valores fictícios.
- O endpoint `GET /v1/radar/dns?server_id=...` retorna apenas um contrato público com **serverId, classificação, explicação, tipo de evidência quando confirmada, hora da checagem e histórico simplificado**. Não retorna fonte, URL, API, token, motivo interno, rede identificável ou dados brutos. Confere posse com o banco principal usando RLS **e** com o D1. Necessita `RADAR_RESELLER_API_ENABLED=true`, `reseller_access_enabled=true` e `ownership_verified_until_ms` no futuro. Todos permanecem desativados até revisão e testes.
- A interface usa `src/components/dns/radar-inteligente-dns.tsx` dentro da página de DNS existente do servidor. Quando bloqueado, explica que o recurso está em validação. Nenhum nome de fornecedor aparece na interface do revendedor.
- O painel admin `/app/admin/radar-bloqueios` (Inteligência DNS — Fontes e Diagnósticos) também tem guarda de função na rota, mas a segurança real está no endpoint acima.
- A comunicação para Telegram, `formatRadarTelegram()`, usa apenas identidade Stream Monitor. **Não há despacho ativado**, o outbox mantém mensagens retidas e o acesso de revendedores continua bloqueado.

**Resultados permitidos:** DNS funcionando normalmente, Instabilidade detectada, Possível bloqueio regional (somente com evidências de redes brasileiras independentes), Bloqueio identificado (evidência técnica confirmada ou documento verificado), Em análise. Previsões de bloqueio não são convertidas em confirmação.

**Fontes cadastradas (atualização):** a fonte **Cloudflare Workers — verificações DNS próprias** está ativa exclusivamente para as medições DNS produzidas pelos Workers do Stream Monitor e armazenadas no D1. **Não** consulta nem licencia dados do Cloudflare Radar. ANCINE, OONI, Globalping, RIPE Atlas, Diário Oficial da União, Lumen Database, Google Transparency Report e Censored Planet continuam no inventário inativo com motivos específicos de autorização/integração. A fonte restrita privada também permanece inativa. Um registro no inventário não garante integração ou direito de uso.

**Licenças e atribuição:** Antes de aprovar cada fonte, conferir direitos de uso, requisitos de atribuição em interfaces finais e proibições comerciais. Uma fonte que exija exibição de crédito na interface do revendedor não deve ser integrada sob a política atual. Valores aceitos pelo adaptador após revisão e documentação: `internal_analytics_no_enduser_attribution` ou `admin_attribution_satisfies_license`; este último somente se os termos efetivamente permitirem atribuição apenas na área administrativa. Nunca cadastrar dados privados sem autorização.

**Estado verificado:** `feed_ingestion_enabled=false`, `reseller_access_enabled=false`, `telegram_dispatch_enabled=false`, `ownership_verified_until_ms=0`. A última rotina reportou `ownership_snapshot_incomplete`. A liberação exige sincronização de posse, revisão de licenças, medições regionais verificadas, testes negativos de isolamento e deduplicação e autorização explícita.

## Comparação DNS gratuita sob demanda (22/11/2026)

A verificação complementar usa somente DNS-over-HTTPS (tipo A) por dois resolvedores públicos:
- Google Public DNS JSON (`https://dns.google/resolve`).
- Cloudflare 1.1.1.1 JSON (`https://cloudflare-dns.com/dns-query`, `Accept: application/dns-json`).

**Não confundir** essas consultas gratuitas com as APIs de Cloudflare Radar, Google Transparency Report ou bancos de bloqueios governamentais; elas não diagnosticam bloqueios oficiais nem por operadora. Resultados A podem variar legitimamente entre resolvedores por CDN, cache ou configuração. Sem medição regional independente, a tela diz apenas normal, diferente, não localizado ou inconclusivo.

Integração implantada no Worker privado já existente `streammonitor-dns-history`, rota `POST /v1/radar/doh/compare?server_id=<UUID>`. Não cria outro serviço nem movimenta dados de crédito/assinatura. A interface existente `src/components/dns/radar-inteligente-dns.tsx` pede consentimento explícito por clique. **A consulta não é executada em segundo plano.** O backend obtém o domínio do banco principal, valida o JWT, exige RLS com `owner_id` do usuário e compara com o espelho de alvos D1, sem aceitar domínio arbitrário do frontend; não transmite usuários/senhas, URLs de conteúdo, cabeçalhos de autenticação, respostas JSON da API ou IP do cliente aos resolvedores. O domínio público escolhido é necessariamente entregue ao resolvedor externo, conforme informado no consentimento.

**Limites e armazenamento D1:** `radar_doh_checks` (última consulta por servidor, somente administrador pode ver detalhes por fonte), `radar_doh_throttle` (10 minutos/servidor), `radar_doh_budget` (20 comparações por usuário/dia, 250 global/dia). Não utilizar consultas em massa. Os detalhes técnicos com nomes dos resolvedores ficam apenas na resposta do administrador (JWT e autorização server-side) e no D1; a interface revendedor só recebe um contrato de diagnóstico allowlisted. O registro de fontes `resolver-google-doh` e `resolver-cloudflare-doh` está **configurado**, mas `last_fetch_ms` permanece nulo até uma consulta real bem-sucedida; não apresentar como fonte verificada antes do primeiro sucesso.

**Status de produção/testes:** a versão do Worker está implantada, o banco foi migrado e a prévia Cloudflare compila. Não foi possível validar uma execução com sessão de revendedor neste ambiente; o caminho do `workers.dev` retornou erro no navegador de teste, que também não alcança diretamente alguns serviços externos. Uma consulta real autenticada é necessária para confirmar a conectividade do Worker aos resolvedores. **Não ativar o envio de alertas ou o Radar de bloqueios** em consequência desta verificação. `reseller_access_enabled`, `feed_ingestion_enabled` e `telegram_dispatch_enabled` permanecem `false`.

## Estado atual

A arquitetura Cloudflare está em **piloto interno e protegido**. A interface de consulta individual pode aparecer na aba DNS, mas a API real de diagnósticos permanece **desabilitada** até validação de posse e direitos de uso.

- Worker: \`streammonitor-radar-bloqueios\` (somente Cron, acesso HTTP público desabilitado).
- Bancos: reaproveita o D1 DNS existente (\`radar_states\`, \`radar_evidence\`, \`radar_transitions\`, \`radar_outbox\`, \`radar_sources\`, \`radar_runs\`, \`radar_control\`) e o D1 de metadados de migração.
- Fonte interna ativa: `candidate-cloudflare`, alimentada por amostras DNS já coletadas pelos Workers próprios e checada a cada ciclo de classificação. **Não** utiliza a API Cloudflare Radar. Nenhuma fonte externa restrita foi ativada. A fonte 01 privada continua NÃO aprovada e DESABILITADA. Proveniência e documentos ficam somente na trilha administrativa.
- Conector privado: \`private-source-adapter.mjs\`, já vinculado ao Worker com bloqueio explícito. A base externa é consultada somente após aprovações independentes na configuração e no D1. Utiliza versionamento e compara domínios apenas localmente; nenhuma DNS de cliente é enviada ao provedor.
- UI Radar Inteligente DNS: o painel administrativo utiliza \`src/components/radar/radar-bloqueios-dashboard.tsx\` com JWT e função de admin; o revendedor acessa somente o diagnóstico permitido na aba DNS do servidor, quando liberado. Nenhuma das telas consulta fontes externas diretamente.
- A API de revendedores e o envio de notificações estão **DESABILITADOS**. A autenticação JWT, a autorização administrativa e a dupla verificação de propriedade na API foram implantadas, mas a sincronização de posse ainda precisa ser validada antes de qualquer liberação. Cloudflare Access não é usado para este Worker; a autorização ocorre no backend.
- Uso de Cloudflare Queue: fila de envio preexistente continua sem receber eventos do Radar. As transições são gravadas em \`radar_outbox\` como \`held\`; não conectar mensagens ao Telegram antes dos testes de permissão, deduplicação e volume.

## Regras técnicas de evidência

- Um servidor offline, erro HTTP ou DNS negativo isolado NUNCA confirma bloqueio.
- Status \`normal\`: resultados recentes positivos de DNS e HTTP nas redes verificadas; não significa disponibilidade global.
- \`possible\`: divergência técnica repetida; não confundir com certeza.
- \`confirmed\`: no mínimo duas fontes verificadas, duas redes distintas com indicadores de restrição, um comparativo de rede acessível e observações separadas por cinco minutos. Se não houver essa evidência, permanecer inconclusivo.
- \`risk\`: registro FUTURO verificado com data real, nunca data inventada.
- \`normalized\`: somente para casos confirmados anteriormente, com acesso recente e evidência de recuperação em ao menos duas redes distintas.
- Falta de prova, dados atrasados, endpoint sem autorização ou indisponibilidade comum: \`unknown\`.
- Dados não identificados do fornecedor somente em auditoria privada.

## Segurança e limites

- Não transferir usuários/senhas Xtream ou listas privadas para fornecedores de inteligência.
- Nunca copiar tokens ou cookies para o repositório ou para o frontend.
- Sem endpoint público que aceite \`ownerId\` arbitrário. A API futura deverá inferir o dono a partir de JWT verificado na Cloudflare, executar consultas \`WHERE owner_id=?\` e checar autorização do revendedor ao \`server_id\`.
- Lógica de disponibilidade existente não é modificada.
- Cron de classificação e Cron de ingestão são independentes. Ingestão permanece desativada sem credenciais/uso legítimo autorizado.
- Os relatórios do Radar não substituem o histórico original de checagens.
- O D1 mantém apenas metadados/evidências necessárias; transições são conservadas para rastreabilidade.
- Controle fail-closed: \`reseller_access_enabled=false\`, \`telegram_dispatch_enabled=false\`, \`feed_ingestion_enabled=false\`.

## Antes de habilitar

1. Obter autorização válida para acesso à API restrita e configurar base/host/chave como Secrets na Cloudflare; auditar titularidade e termos. Não contornar autenticação, limitação de IP ou outras restrições.
2. Conferir a execução do Cron e ausência de erros por múltiplos ciclos; comparar contagens e classificações com os dados D1 reais.
3. Migrar de forma segura a autenticação/posse dos servidores para a Cloudflare; a tabela de propriedade atual é uma cópia de preparação e pode ficar desatualizada.
4. Ativar Access ou solução equivalente; testar isolamento, rate limits, admin, RLS, sem vazamento de fontes.
5. Testar novas informações da fonte, casos futuros, divergências de rede, falso positivo, normalização, alertas duplicados e limites da fila.
6. Conectar a UI e notificações somente após testes. Monitorar custos e abortar a liberação em caso de falha.

Os nomes, links e documentos das fontes **não são informações para clientes**, mas os dados reais de proveniência devem ser mantidos em auditoria protegida para validação e conformidade.


## Ativação parcial de fontes — 22/11/2026

- **Ativa e com coleta verificada:** Cloudflare Workers — DNS próprio, com amostras recentes já presentes em `dns_samples`. O cron de classificação mantém `radar_sources.last_fetch_ms` atualizado quando existem amostras reais com menos de 20 minutos. Isso verifica disponibilidade DNS, **não bloqueio jurídico ou regional confirmado**.
- **Não ativar automaticamente:** dados do OONI (licença não comercial), RIPE Atlas (permissão comercial prévia), Cloudflare Radar (dados CC BY-NC), Globalping (termos públicos divergentes sobre uso comercial), bases com credenciais/licenciamento não verificados e fontes oficiais sem feed específico de bloqueios. Não existe autorização comercial implícita.
- A integração de feed externo exige `RADAR_FEED_SOURCE_ID`, direitos permitidos, `feed_format='text-lines'`, aprovação da fonte, autorização configurada e `feed_ingestion_enabled=true`. O adaptador não seleciona mais uma fonte ativa qualquer.
- **Separação preservada:** `reseller_access_enabled=false`, `telegram_dispatch_enabled=false`, `feed_ingestion_enabled=false`; a sincronização de proprietário ainda é pendente.
- A tela administrativa exibe uma justificativa para cada fonte inativa e separa verificações próprias de bases externas. Não mudar o status para "Aprovada e ativa" sem uma coleta funcional, direitos e verificação.
