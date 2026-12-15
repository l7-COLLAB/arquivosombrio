# Notificações de atendimento da MIANI

A migração acrescenta uma fila privada aos protocolos existentes. A abertura cria um aviso ao leitor e um aviso administrativo. Reembolso e arrependimento têm prioridade no painel e na fila. A resposta publicada gera um aviso ao leitor, que consulta o teor entrando na própria conta. A migração não inclui envio retroativo, scheduler, alteração de RLS dos protocolos ou ação financeira.

## Ativação após homologar as caixas

1. Confirmar o remetente existente no Resend e validar recebimento e resposta dos três endereços institucionais. Manter os contatos públicos atuais até a confirmação.
2. Aplicar a migração e implantar a função `miani-support-mail`. Manter o `RESEND_API_KEY` existente nos Secrets do Supabase. Configurar um valor aleatório exclusivo em `MIANI_SUPPORT_MAIL_CRON_TOKEN`, sem reutilizar a chave de serviço.
3. Configurar `MIANI_SUPPORT_MAIL_MODE=test`, `MIANI_SUPPORT_MAIL_FROM` com o remetente verificado e `MIANI_SUPPORT_MAIL_AFTER` com o instante ISO 8601 a partir do qual os casos de teste serão criados. O modo de teste atende somente protocolos da conta confirmada `arquivosombrio3108@gmail.com`. Os avisos administrativos vão apenas às caixas institucionais correspondentes.
4. Acionar a função por POST interno com `x-miani-cron`, usando o token guardado no Vault quando o acionamento estiver no Supabase Cron. Conferir entrega, resposta e status na fila privada. O aceite do Resend registra envio aceito, e a caixa de destino confirma entrega.
5. Depois de validar os testes e a transição dos contatos, ajustar o corte para o início da operação e mudar `MIANI_SUPPORT_MAIL_MODE` para `live`. Agendar uma execução recorrente. O corte separa eventos anteriores à ativação dos novos.

## Repetições e reversão

A fila define uma chave por protocolo e tipo de evento. Cada tentativa persiste a mensagem antes de enviá-la e reutiliza a mesma chave do Resend. Falhas recuperáveis voltam à fila. Erros definitivos ou itens com mais de 20 horas ficam retidos. Se a identidade de destino mudar, o aviso fica retido para revisão. Em caso de resposta incerta após expirar a janela de idempotência, conferir o histórico do Resend antes de qualquer reenvio manual.

Para pausar, desligar o agendamento e remover ou alterar `MIANI_SUPPORT_MAIL_MODE` para um valor diferente de `test` e `live`. Protocolos, respostas, pagamentos, direitos de leitura e notificações de compra continuam pelos caminhos existentes. Nenhuma decisão de reembolso é executada pela fila.
