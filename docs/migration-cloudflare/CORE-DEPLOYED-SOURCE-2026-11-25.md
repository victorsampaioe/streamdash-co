# Correspondência entre código e Worker implantado

Em 25/11/2026, os seis módulos do Worker privado `streammonitor-core-api-staging` foram recuperados via API Cloudflare e registrados nesta branch. O código anterior não incluía a projeção da conta, acesso, finanças e as proteções atuais do login por cookie opaco.

Este commit não troca DNS, não publica novos módulos do core, não habilita escrita, não altera saldos e não remove a lista de contas permitidas. Os bindings e segredos permanecem exclusivamente no ambiente Cloudflare.

As rotas de redefinição de senha e confirmação de novos cadastros ainda dependem de um serviço de autenticação de escrita nativo. Login por link para contas autorizadas não equivale a redefinir senha nem a confirmar cadastro novo. Não remover essas dependências da auditoria enquanto não houver substituição funcional.
