# TV+ Express — Stream Monitor (preparação com venda DESLIGADA)

## Objetivo

- Nova seção `/app/tvplus-express`, no menu "Ativação de Aplicativos".
- Cliente com assinatura ativa ou revendedor com créditos solicita **um único código** por Pix.
- Pix Asaas usa **a mesma conta de ativações de aplicativos** no Worker `streammonitor-asaas-ativacoes-nova-conta`, sem copiar a chave existente.
- Fornecedor OMC: `https://back.omcpanel.com/v1/reseller-api`. Escopos necessários: `read` e `write`.
- A API OMC permite `POST /codes` com `quantity: 1`, `periodIndex` e `packageId` opcionais.
- Limite conservador: **10 pedidos novos por dia, global**, contado a partir da criação do checkout e usando data `America/Sao_Paulo`.
- **Não gera código se o Pix não estiver RECEIVED e conciliado via GET Asaas**.
- **Não gera novo código** após erro incerto: requer reconciliação usando a `Idempotency-Key` original.

## Segurança e separação

D1 próprio: `streammonitor-tvplus-express`, UUID `465ed322-2c7a-4579-a255-1df07d885dae`.

Bindings no Worker **já existente de pagamentos**:
- `TVPLUS_DB`: D1 próprio.
- `TVPLUS_CODE_AES_KEY`: segredo de 32 bytes hexadecimal gerado no Cloudflare, usado somente para AES-GCM.
- `TVPLUS_OMC_API_KEY`: **AINDA NÃO FORNECIDO**. Deve ser criado como Secret diretamente no Cloudflare, sem revelar no chat, GitHub ou navegador.
- As credenciais Asaas existentes permanecem inalteradas.

Configuração inicial do D1 (TUDO desligado):
- `checkout_enabled = false`
- `auto_fulfillment_enabled = false`
- `licensed_resale_verified = false`
- `supplier_product_verified = false`
- `price_cents = 0`
- `period_index = 0`
- `package_id = ''`
- `daily_limit = 10`

Enquanto qualquer um desses parâmetros estiver incompleto, `GET /v1/tvplus/ready` apresenta `ready:false` e **nenhuma cobrança é criada**.

## Rotas

No Worker Asaas existente:
- `GET /v1/tvplus/ready`: preço quando configurado, status, limite e vagas diárias.
- `POST /v1/tvplus/create`: Pix idempotente; utiliza preço/period/package exclusivamente de configuração do servidor.
- `GET /v1/tvplus/orders`: somente pedidos do usuário autenticado.
- `GET /v1/tvplus/status?orderId=...`: autenticação, conta proprietária, QR Pix e código entregue (criptografado em D1).
- Webhook Asaas existente `/webhooks/asaas/ativacoes`: roteia apenas referências `tvplus-...` para a nova base; os demais pagamentos seguem **inalterados**.
- Cron existente: conciliação de pagamentos pendentes, sem duplicar a venda.

## Fluxo obrigatório antes de habilitar

1. **Confirmar autorização de revenda legal e associação do produto TV+ Express ao painel OMC.** O documento genérico OMC não identifica especificamente o produto.
2. No painel OMC, criar uma chave com escopos `read` e `write`, teto de operação diário compatível e créditos suficientes. **Nunca compartilhar a chave neste chat.**
3. Cadastrar a chave como **Secret** `TVPLUS_OMC_API_KEY` no Worker Cloudflare `streammonitor-asaas-ativacoes-nova-conta`.
4. Validar em leitura `GET /me`, `GET /catalog/periods`, `GET /catalog/packages` e os IDs reais do produto, sem realizar vendas.
5. Definir no D1 o `period_index`, o `package_id` específico ou pacote padrão, e o `price_cents` de venda autorizado. Verificar margem versus custo em créditos.
6. Registrar e validar o direito de revenda e a correspondência do pacote, então habilitar as flags de maneira deliberada e auditável.
7. Testar 1 cobrança Pix controlada: QR, webhook autenticado, valor, recebedor, `externalReference`, status `RECEIVED`, chamada OMC `quantity:1`, código de 16 dígitos, resgate e suporte.
8. Testar concorrência e idempotência: duas confirmações do mesmo Pix não podem emitir dois códigos; limite de 10 impede o 11º checkout. Testar falhas 402/409/429/timeout e necessidade de reconciliação.
9. Confirmar que as ativações de outros aplicativos continuam funcionando.

## Cuidados

- Dia de limite = data em Brasília, **não** UTC.
- O limite é por **novos pedidos/checkout**, não por pagamentos recebidos; pedidos abandonados ainda ocupam vaga naquele dia para evitar emissão excedente ou corrida.
- O valor final vem do servidor, não do navegador.
- Cliente sem assinatura ativa / revenda sem créditos não cria Pix.
- Código só aparece ao comprador autenticado após entrega e fica criptografado com AES-GCM em D1.
- CPF/CNPJ, nome e email informados ao Asaas não são persistidos no banco TV+.
- Não inferir nem anunciar direitos de streaming ou pacotes sem autorização.
- Se o provedor gerar o código mas a gravação falhar, reconciliar manualmente com a mesma chave e nunca emitir um novo automaticamente.
- **Não ativar flags nem consumir créditos em produção só porque o Worker foi implantado.**

## Fonte técnica

Documento de integração enviado pelo proprietário do projeto, endpoints OMC `/me`, `/catalog/periods`, `/catalog/packages`, `/codes` e regras de idempotência.

Webhook Asaas: https://docs.asaas.com/docs/receba-eventos-do-asaas-no-seu-endpoint-de-webhook
