# Conversão de testes de ativação (Cloudflare)
Estado: preparação, **sem disparo de e-mail nem cron ativo**. O banco migration-pilot não é fonte autoritativa de cadastro, expiração, confirmação de e-mail ou consentimento. Não enviar mensagens baseado nele.

A política pura eligibility.mjs e seus testes definem as três janelas: boas-vindas na primeira hora, últimas três horas de acesso e primeira hora após expiração. A fonte de acesso deverá vir do backend autoritativo que concede o teste. As licenças continuam pagas normalmente. Não alterar regras de pagamento ou de segurança do teste.

Antes de publicar:
- Expor registro autoritativo de concessão/expiração, confirmação do e-mail, consentimento, descadastro e acesso válido (assinatura ou revenda), incluindo data de cadastro. Não inferir a data a partir de source_updated_at.
- D1 outbox com chave única (user_id, trial_id, notice_kind), claim atômico, status e identificador de envio; em caso de resultado ambíguo, reconciliação manual, nunca repetir automaticamente. Não acumular janelas vencidas.
- Revalidar acesso, consentimento e descadastro imediatamente antes de enviar. Excluir contas de teste, administradores, contas bloqueadas, e destinatários suprimidos; incluir descadastro funcional.
- Reutilizar provedor de e-mail Cloudflare e remetente verificado. Integrar a primeira mensagem com boas-vindas existentes, evitando duplicação. Envio somente após teste com destinatário interno e aprovação da validação de produção.
- Registrar coortes: cadastro, teste concedido, primeira compra/assinatura aprovada, origem quando atribuível, eventos de aviso, custo por novo pagante. Não incluir dados pessoais em relatórios agregados.
- Testar política: node --test cloudflare/trial-conversion/eligibility.test.mjs.
O painel com relógio já usa /v1/pix/access para determinar o restante do teste; a mudança de texto não concede direitos de acesso. O catálogo nativo Cloudflare é apenas de consulta até a integração de pagamentos e acesso estar validada.
