# Carteira de ativações — especificação de integração (não publicada)

Escopo aprovado pelo pedido: saldo pré-pago em reais para comprar ativações de aplicativos, recarga Pix na mesma conta Asaas já usada pelo checkout, alternativa Pix por pedido e aviso privado de recarga ao administrador. Não usar saldo de créditos de revenda, não modificar assinaturas Mercado Pago, nem TV+ Express sem autorização específica.

## Fluxo
- Mostrar saldo disponível e extrato somente ao proprietário autenticado.
- Recarga: criar um pedido próprio, com identificador e referência exclusivos da carteira (não reutilizar pix_orders de ativação); usar o mesmo merchant verificado do Worker existente. Valor em centavos inteiro, limites configuráveis antes do lançamento. Nunca aceitar saldo ou confirmação do navegador.
- QR Pix de uso único. A confirmação exige webhook autenticado e leitura independente do pagamento no Asaas, coincidência do ID do QR/pagamento, referência, valor, ambiente e recebedor. Eventos repetidos não geram novo crédito.
- Compra: conferir elegibilidade, app ativo, preço atual do catálogo, MAC/código e confirmação explícita. Se houver saldo suficiente, debitar/reservar em operação atômica idempotente e criar um único pedido de ativação; sem gerar Pix adicional. Em insuficiência, oferecer recarga ou Pix normal pelo valor integral do app. Não debitar saldo parcial implicitamente.
- Respeitar a deduplicação app/MAC e a autorização do fornecedor existentes. Timeout de fornecedor fica em análise; devolução de saldo apenas quando comprovadamente não houve ativação. Não confundir estorno da recarga com devolução de uma compra.
- Estorno ou disputa Asaas: bloquear uso de saldo afetado e reconciliar, sem apagar histórico. Não emitir saldo fictício nem liberar ativações durante divergências.
- Saldo da carteira não é transferível entre usuários e não é conta bancária. Política de validade/reembolso e limites pendentes de definição antes da liberação.

## Telegram administrativo
Gerar registro durável de notificação na mesma transação que confirmar o crédito da recarga. Chave idempotente por recarga, destino administrativo já configurado (não aceitar destinatário pelo cliente). Reutilizar a fila existente ou integração autenticada equivalente, preservar tentativas e estado de entrega. Telegram indisponível não impede crédito confirmado. Não enviar aviso de recarga pendente como se paga fosse.

Exemplo:
💰 RECARGA CONFIRMADA — STREAM MONITOR
Cliente: [identificação da conta]
Valor adicionado: R$ 100,00
Saldo após recarga: R$ 120,00
Pagamento: Pix / Asaas
Referência: [ID da recarga]
Data e hora: [America/Fortaleza]

## Gate de produção
Implementar e testar em ambiente isolado: pagamento inválido, duplicado, QR errado, valor incorreto, corrida de compras, saldo insuficiente, acesso de outra conta, refund/disputa, timeout de ativação, idempotência da fila e recuperação após falha. Confirmar integração do fornecedor e reconciliação ponta a ponta antes de habilitar depósito real. Não alterar o Worker de produção nem criar cobrança nesta etapa de especificação.
