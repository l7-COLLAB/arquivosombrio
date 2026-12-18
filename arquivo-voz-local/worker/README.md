# Arquivo Voz Local — integração piloto

## Preservação
O Arquivo Sombrio já tem `arquivo_voz_cloud_jobs`, R2 privado, revisão administrativa
e player de narrações aprovadas. A extensão utiliza essa fila. Não há nova tabela de
gravações, alterações em textos editoriais, remoção de Polly, publicação automática
ou chaves de serviço no PC.

## Implantação em ordem (ainda não executada)
1. Conferir o SQL `sql/arquivo_voz_local_pilot.sql` em uma base de teste com esquema e
   funções existentes. Confirmar os privilégios de service_role, nomes e tipos das colunas,
   a comparação do hash com as versões já presentes, as 184 publicações e cobertura.
2. Aplicar a migração aditiva só após revisão. As funções são SECURITY INVOKER, sem
   permissões para anon/authenticated, e a tabela de tokens tem RLS.
3. Implantar a Edge Function `arquivo-voz-local` com `verify_jwt=false` (autenticação
   explícita no handler: token revogável para worker e sessão verificada + RPC de admin
   para gerenciamento). Reutilizar os mesmos secrets R2 já usados pelo player.
4. Confirmar no ambiente de homologação: acesso sem token e usuário comum negados, token
   inválido/desativado negado, operações administrativas exclusivas de admin; checar
   verificações de segurança do banco. Validar assinatura do PUT, GET, CopyObject e
   HEAD no R2 privado, cópia condicional por ETag e reprodução após aprovação.
5. Validar a UI Arquivo Voz; emitir um token, copiar no instalador e confirmar
   SIM. O programa registra agendamento apenas após o teste de conexão.
6. Primeiro piloto: usar ambiente de homologação com um trabalho controlado (ou adaptar
   o worker para --once com a autorização do editor antes de ligar a tarefa permanente).
   Simular falha de internet, suspensão e edição durante processamento; confirmar que
   a versão antiga não segue para revisão. Confirmar player em desktop e celular.
7. Após aprovação do piloto, ativar a produção contínua.

## Funcionamento
* Fila sincronizada a cada três minutos, sondagem a cada minuto, de forma idempotente
  pela identidade + hash existentes. Apenas conteúdo publicado e com data liberada.
* Ignora áudios aprovados/revisões atuais, inclusive importações manuais.
* Trabalho reservado atomicamente (SKIP LOCKED), lease de cinco minutos renovado
  em segundo plano. Apenas leases deste novo worker são recuperados. Até três
  tentativas; o worker não toca em trabalhos em execução pelo sistema antigo.
* MP3 único 96 kbps, segmentação conservadora, validação de amostras e tamanho,
  SHA-256 do arquivo e verificação de download do objeto temporário no R2.
  Cópia privada separa o objeto de revisão da URL temporária de envio.
* A aprovação continua humana. O painel mostra cobertura, hospedeiros e gravações
  Kokoro em revisão; importações manuais continuam no fluxo anterior.
* A voz e velocidade padrão para novas filas seguem padrões existentes pf_dora/0.92.
  O worker usa os valores de cada trabalho e as três vozes PT-BR suportadas pelo Studio.
* Leitura usa o campo narrável existente, não um novo roteiro editorial.

## Limitações e pontos de revisão
* Não há teste E2E com o hardware Windows nem R2 autenticado nesta etapa.
* Um processo interrompido retoma o trabalho desde o início, não do último fragmento.
* Confirmar se o R2 usa a URL S3 padrão *.r2.cloudflarestorage.com; o worker rejeita
  outros hosts. A primeira gravação deve confirmar a transferência em streaming.
* O dossiê especial de ID 4 tem uma exceção editorial antiga no player. A gravação
  aprovada existente permanece; se atualizado, exige revisão dessa exceção antes de
  regenerar. Itens com texto curto demais ou maior que o limite ficam para tratamento editorial.
* Não há customização de voz da fila no painel piloto, nem publicação em massa.
  Falhas definitivas precisam de revisão administrativa. Limpeza de objetos temporários
  órfãos e política de retenção R2 devem ser homologadas, sem excluir áudios existentes.
* Windows precisa estar ligado, desperto, sessão conectada, internet e Kokoro funcional.
  O agendador não garante execução com o PC suspenso/desligado.
* A execução simultânea do fluxo legado em nuvem e local divide a fila por reserva
  atômica, mas não deve ser adotada sem verificar o custo e o estado dos jobs antigos.
