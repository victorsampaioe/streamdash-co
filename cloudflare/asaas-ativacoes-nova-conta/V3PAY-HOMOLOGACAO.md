# V3Pay — homologação Stream Monitor

## Escopo
- Integração experimental, isolada na branch. Nenhuma mudança no domínio de produção.
- O canário cobre somente novas cobranças de ativação de aplicativos e TV+ Express, inicialmente para administradores.
- Mercado Pago (assinaturas, renovações, créditos e demais cobranças existentes nesse gateway) fica fora do escopo. Cobranças Asaas anteriores continuam conciliadas no Asaas. Emissão pelo Telegram permanece no fluxo anterior até homologar o checkout por link.
- Preços, controle de acesso, limites, pedidos e entrega ao fornecedor continuam no fluxo interno atual.

## Contrato e segurança
O adaptador segue o contrato fornecido: POST /v1/orders avulso, checkout_url, GET /v1/orders/{order_id} e webhook. O GET deve retornar order_id, status, external_reference e amount. Se a API real usar outra estrutura, adaptar após homologação; nunca relaxar as verificações de ID, valor em centavos e referência. O webhook apenas dispara a consulta autenticada. Nenhum dado do callback autoriza entrega. O checkout aceita somente HTTPS app.v3pay.com.br/payment com ID correspondente. Não repetir POST de resultado incerto. Nenhum documento é inventado: se CPF ou outros campos forem obrigatórios, confirmar com V3Pay antes de abrir o canário.

## Implantação (ainda não executada)
1. Revogar a chave compartilhada e emitir uma nova. Configurar somente como Secret do Worker: V3PAY_API_TOKEN.
2. Confirmar no painel V3Pay o ambiente de testes e a conta Asaas recebedora autorizada. Confirmar formato real do GET, expiração, idempotência e assinatura/retry de webhook.
3. Conferir o Worker implantado contra o código-fonte e fazer backup do D1. Aplicar cloudflare/asaas-ativacoes-nova-conta/v3pay-schema.sql no NEW_ASAAS_DB e cloudflare/tvplus-express/v3pay-schema.sql no TVPLUS_DB antes de publicar o Worker. Não alterar pix_orders, tvplus_orders ou registros Asaas existentes.
4. Executar node --test cloudflare/asaas-ativacoes-nova-conta/v3pay.test.mjs e a suíte existente de ativações. Validar também o build do site.
5. Publicar em ambiente de homologação. Configurar V3PAY_CANARY_ENABLED=true, V3PAY_TVPLUS_CANARY_ENABLED=true e V3PAY_RECEIVER_VERIFIED=true somente depois de verificar a conta recebedora. Preservar a configuração existente do Asaas, inclusive flags e credenciais legadas.
6. Mapear POST https://streammonitor.site/app/webhooks/v3pay para o handler do Worker. O handler também reconhece /webhooks/v3pay no domínio financeiro; nenhum roteamento público foi alterado.
7. Em ambiente autorizado, criar pedido teste, pagar/simular, validar GET, webhook, duplicidade, expiração, estorno, conciliação e entrega uma única vez. Confirmar o recebimento pelo Asaas. Validar também o retorno ao painel.
8. Só após homologação liberar os novos pedidos dos dois produtos a todos os usuários elegíveis, incluindo checkout via Telegram quando aplicável. Não migrar assinaturas ou créditos do Mercado Pago. Desativar a criação V3Pay mantém cobranças V3Pay existentes conciliáveis (manter secret e tabela até finalizar os pedidos).

## Comportamento previsto
- Pending: abrir checkout; nenhum acesso liberado.
- Paid: verificar ID, referência, valor e moeda, depois reutilizar o finalizador atômico de ativação.
- Expired/canceled: cancelar somente pedido não pago e não enviado.
- Refunded: registrar revisão financeira, sem repetir a entrega.
- Falha/timeout do POST: pedido em análise; nenhuma cobrança duplicada automática.

Os testes são simulados e não validam credenciais, liquidação, assinatura real do webhook ou formato da API do provedor.

## TV+ Express
O código de homologação usa a versão implantada do módulo TV+, com Pix estático sem CPF no caminho legado. Mantém limite global de 10 novos pedidos por dia, validação de estoque e configuração do fornecedor, entrega de um código por pedido e idempotência. O V3Pay também precisa aceitar criação sem CPF ou coletar dados necessários no próprio checkout. Não publicar a integração sem validar isso. A liberação de código continua condicionada à autorização financeira e ao fornecedor.
