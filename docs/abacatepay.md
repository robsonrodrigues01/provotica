# Pesquisa de Referencia: AbacatePay (Assinaturas, Cobrancas e Webhooks)

Documento elaborado para a arquitetura de cobranca e faturamento da Provotica, com base na documentacao oficial da API v2 da AbacatePay (https://docs.abacatepay.com).

## 1. Renovacao Automatica
- Meios suportados:
  Na documentacao oficial de assinaturas da AbacatePay (API v2), o unico metodo de pagamento aceito para renovacao automatica recorrente e cartao de credito (CARD). O campo methods no endpoint de criacao de assinatura tem como valor padrao ["CARD"] e aceita exclusivamente CARD. O metodo PIX nao possui suporte nativo para renovacao recorrente automatica dentro do modulo de assinaturas.
  Paginas citadas:
  - https://docs.abacatepay.com/pages/subscriptions/create
  - https://docs.abacatepay.com/pages/subscriptions/reference
  Nota sobre cobranca com cartao salvo fora do modulo de assinaturas: a documentacao descreve a possibilidade de salvar o cardToken permanente retornado em uma cobranca aprovada no Checkout Transparente e efetuar cobrancas avulsas futuras diretamente pelo backend, sem a presenca do cliente, utilizando o endpoint POST /transparents/create com data.cardToken.
  Pagina citada: https://docs.abacatepay.com/pages/guides/cartao-salvo
- Frequencia (ciclos):
  O ciclo de renovacao e determinado na criacao do produto na loja (campo cycle do produto). Os valores aceitos pela plataforma sao:
  - WEEKLY (semanal)
  - MONTHLY (mensal)
  - QUARTERLY (trimestral)
  - SEMIANNUALLY (semestral)
  - ANNUALLY (anual)
  Paginas citadas:
  - https://docs.abacatepay.com/pages/subscriptions/reference
  - https://docs.abacatepay.com/pages/products/create
  - https://docs.abacatepay.com/pages/concepts/subscriptions
- Tentativas em caso de recusa:
  O comportamento de novas tentativas de cobranca em caso de falha no ciclo (por exemplo, cartao sem limite ou recusado) e configuravel por meio do objeto retryPolicy na criacao do checkout de assinatura:
  - maxRetry: numero maximo de tentativas de cobranca antes do cancelamento automatico da assinatura (minimo: 1, maximo: 10, padrao: 3).
  - retryEvery: intervalo em dias entre cada tentativa (minimo: 1, maximo: 30, padrao: 1).
  Apos esgotar todas as tentativas configuradas sem sucesso, a assinatura e cancelada automaticamente pela AbacatePay com o campo cancelledDueTo com o valor "max_payment_retries_exceeded", disparando o evento de webhook subscription.cancelled.
  Paginas citadas:
  - https://docs.abacatepay.com/pages/subscriptions/reference
  - https://docs.abacatepay.com/pages/subscriptions/create

## 2. Cancelamento
- Quem cancela:
  - Pelo lojista: pode ser cancelado a qualquer momento no Dashboard da AbacatePay ou por chamada de API (POST /subscriptions/cancel).
  - Pelo cliente final: a AbacatePay nao oferece tela ou portal nativo publico de cancelamento self-service para o cliente final. A documentacao explicita que, caso o lojista deseje permitir que o proprio cliente cancele de forma autonoma, essa funcionalidade precisa ser implementada no sistema do lojista utilizando a API da AbacatePay.
  Paginas citadas:
  - https://docs.abacatepay.com/pages/concepts/subscriptions#perguntas-comuns
  - https://docs.abacatepay.com/pages/subscriptions/cancel
- Momento do cancelamento (imediato ou no fim do ciclo):
  O cancelamento via API e estritamente imediato (cancelPolicy: NOW). A documentacao alerta de forma taxativa que o cancelamento e aplicado na hora, sem periodo de carencia, cancelando parcelas futuras pendentes e fazendo o cliente perder o acesso imediatamente. A operacao e irreversivel.
  Cancelamento agendado para o fim do ciclo: nao encontrado na documentacao. Caso a aplicacao deseje que o cliente preserve o acesso ate o final dos dias ja quitados, o controle desse agendamento deve ser feito no banco da aplicacao, postergando o disparo da chamada POST /subscriptions/cancel para o ultimo dia do ciclo pago.
  Paginas citadas:
  - https://docs.abacatepay.com/pages/subscriptions/cancel
  - https://docs.abacatepay.com/pages/subscriptions/reference
- API de cancelamento:
  - Endpoint: POST /subscriptions/cancel
  - URL: https://api.abacatepay.com/v2/subscriptions/cancel
  - Permissao necessaria da chave de API: SUBSCRIPTION:DELETE
  - Payload:
    ```json
    {
      "id": "subs_abc123xyz"
    }
    ```
  - Resposta: retorna o objeto da assinatura com status atualizado para "CANCELLED".
  Pagina citada: https://docs.abacatepay.com/pages/subscriptions/cancel

## 3. Webhooks: Eventos, Payload, Verificacao de Assinatura, Reentrega e Idempotencia
- Eventos disponiveis:
  - Assinaturas:
    - subscription.completed: assinatura criada e ativada apos aprovacao do primeiro pagamento.
    - subscription.trial_started: periodo de teste gratuito iniciado.
    - subscription.renewed: cobranca recorrente do ciclo paga com sucesso.
    - subscription.plan_changed: alteracao de plano solicitada e agendada para o proximo ciclo.
    - subscription.payment_failed: falha na cobranca da assinatura (consta no catalogo geral de eventos).
    - subscription.cancelled: assinatura cancelada manualmente ou por limite de retentativas excedido.
  - Checkout comum: checkout.completed, checkout.refunded, checkout.disputed, checkout.lost.
  - Checkout transparente: transparent.completed, transparent.refunded, transparent.disputed, transparent.lost.
  - Saques e transferencias: payout.completed, payout.failed, transfer.completed, transfer.failed.
  Paginas citadas:
  - https://docs.abacatepay.com/pages/webhooks/reference
  - https://docs.abacatepay.com/pages/webhooks
  - https://docs.abacatepay.com/pages/subscriptions/change-plan
- Estrutura do payload:
  Os webhooks v2 compartilham o envelope padrao:
  ```json
  {
    "id": "log_abc123xyz",
    "event": "subscription.renewed",
    "apiVersion": 2,
    "devMode": false,
    "data": { ... }
  }
  ```
  Tratamento de dados sensiveis: o campo taxId (CPF/CNPJ) e mascarado nos payloads (exemplo: 123.***.***-**). Para pagamentos com cartao, apenas a bandeira e os ultimos 4 digitos sao transmitidos. Quando nao houver cliente vinculado ao evento, o objeto customer retorna como null.
  Pagina citada: https://docs.abacatepay.com/pages/webhooks
- Verificacao de assinatura e autenticidade:
  A AbacatePay estabelece duas camadas de verificacao complementares:
  1. Secret na query string da URL: ao criar o webhook, define-se um secret. Em cada envio, a AbacatePay envia esse valor no parametro webhookSecret da URL (exemplo: https://seusite.com/webhook?webhookSecret=SEU_SECRET). O backend deve validar a igualdade estrita desse segredo antes de prosseguir com o processamento.
  2. Assinatura HMAC-SHA256 no header X-Webhook-Signature: calculada sobre o corpo cru (raw body) da requisicao em UTF-8 utilizando a chave publica estatica global da AbacatePay (ABACATEPAY_PUBLIC_KEY = "t9dXRhHHo3yDEj5pVDYz0frf7q6bMKyMRmxxCPIPp3RCplBfXRxqlC6ZpiWmOqj4L63qEaeUOtrCI8P0VMUgo6iIga2ri9ogaHFs0WIIywSMg0q7RmBfybe1E5XJcfC4IW3alNqym0tXoAKkzvfEjZxV6bE0oG2zJrNNYmUCKZyV0KZ3JS8Votf9EAWWYdiDkMkpbMdPggfh1EqHlVkMiTady6jOR3hyzGEHrIz2Ret0xHKMbiqkr9HS1JhNHDX9"). O digest gerado em Base64 deve ser conferido contra o header X-Webhook-Signature usando comparacao em tempo constante (como crypto.timingSafeEqual no Node.js) para eliminar riscos de timing attacks.
  Paginas citadas:
  - https://docs.abacatepay.com/pages/webhooks/security
  - https://docs.abacatepay.com/pages/webhooks
- Politica de reentrega:
  - Condicao de sucesso: resposta com status HTTP 2xx em ate 30 segundos. O corpo da resposta e ignorado.
  - Tentativas em falhas temporarias: se houver timeout (mais de 30 segundos), falha de conexao/DNS/TLS, status 5xx, 408 ou 429, a AbacatePay reenvia o webhook em ate 7 tentativas ao longo de aproximadamente 18 horas:
    - 1a tentativa: imediata, assim que o evento ocorre;
    - 2a tentativa: 5 segundos apos a falha anterior;
    - 3a tentativa: 5 minutos apos a falha anterior;
    - 4a tentativa: 30 minutos apos a falha anterior;
    - 5a tentativa: 2 horas apos a falha anterior;
    - 6a tentativa: 5 horas apos a falha anterior;
    - 7a tentativa: 10 horas apos a falha anterior.
  - Excecoes: status 3xx e codigos 4xx (como 400, 401, 404) nao geram retentativas. Status 410 Gone desativa o webhook imediatamente e cancela reenvios futuros.
  Paginas citadas:
  - https://docs.abacatepay.com/pages/webhooks#entrega-e-retentativas
  - https://docs.abacatepay.com/pages/webhooks/security
- Idempotencia:
  Todas as tentativas de entrega de um mesmo evento possuem rigorosamente o mesmo id no corpo (campo id do payload, com formato log_...). O recebedor deve persistir esse identificador e verificar antes de processar: se o id ja constar como processado, responder status 200 OK sem repetir a acao de negocio.
  Paginas citadas:
  - https://docs.abacatepay.com/pages/webhooks#o-mesmo-evento-pode-chegar-mais-de-uma-vez
  - https://docs.abacatepay.com/pages/webhooks/security#boas-praticas-para-lidar-com-retentativas

## 4. Valor Variavel e Cobranca de Creditos
- Cobrar valor diferente por ciclo:
  A documentacao oferece dois caminhos oficiais:
  1. Alteracao de plano principal (POST /subscriptions/change-plan):
     - Atualiza o productId e quantity da assinatura ativa.
     - O produto obrigatoriamente deve possuir cycle configurado e identico ao ciclo da assinatura atual. Produtos avulsos retornam erro HTTP 422.
     - A alteracao fica com status PENDING e e aplicada automaticamente no inicio do proximo ciclo (o ciclo vigente permanece inalterado). Permite apenas uma alteracao pendente por assinatura por vez e emite o webhook subscription.plan_changed.
     - Pagina citada: https://docs.abacatepay.com/pages/subscriptions/change-plan
  2. Cobranca variavel por uso (POST /subscriptions/record-usage):
     - Permite registrar unidades de consumo de um produto pay-as-you-go em uma assinatura ativa.
     - O produto referenciado em productId deve ser obrigatoriamente um produto sem ciclo (cycle: null). Se for informado produto com ciclo, a API responde com erro HTTP 422.
     - Parametros obrigatorios: id (da assinatura), productId (do item avulso), units (quantidade de unidades, minimo 1) e action ("add" para acrescentar ou "subtract" para estornar unidades).
     - O valor total acumulado no ciclo (soma de unidades adicionadas menos unidades estornadas multiplicado pelo preco unitario) e adicionado na proxima fatura do ciclo da assinatura.
     - Paginas citadas:
       - https://docs.abacatepay.com/pages/subscriptions/record-usage
       - https://docs.abacatepay.com/pages/subscriptions/reference#produtos-de-uso-pay-as-you-go
- Cobrar avulso (creditos de R$ 9,90 a packs de R$ 742,50) junto da assinatura:
  - Cobranca na fatura seguinte da assinatura: e viavel usando POST /subscriptions/record-usage, registrando o produto avulso de credito sem ciclo na assinatura ativa. Esse valor sera faturado junto da mensalidade no ciclo seguinte.
  - Cobranca avulsa imediata (compra instantanea de creditos): o endpoint record-usage nao debita o cartao imediatamente, apenas agenda para a proxima fatura mensal. Caso a aplicacao precise cobrar e liberar creditos imediatamente (por exemplo, compra de pack de 1 credito por R$ 9,90 ou pack de 100 creditos por R$ 742,50), o fluxo adequado e gerar uma cobranca avulsa separada da assinatura:
    - No cartao de credito salvo: via POST /transparents/create com method: "CARD", amount do pack em centavos e o cardToken permanente previamente armazenado, debitando sem presenca do usuario.
    - No PIX: gerando cobranca transparente avulsa com method: "PIX" no mesmo endpoint.
  Paginas citadas:
  - https://docs.abacatepay.com/pages/subscriptions/record-usage
  - https://docs.abacatepay.com/pages/guides/cartao-salvo
  - https://docs.abacatepay.com/pages/transparents/create

## 5. Reembolso por API
- Endpoints de reembolso:
  - POST /checkouts/refund: para checkouts hospedados pagos (aceita bill_..., char_..., pix_char_... ou card_...).
  - POST /payment-links/refund: para cobrancas pagas de links de pagamento (aceita char_..., pix_char_... ou card_...).
  - POST /transparents/refund: para cobrancas transparentes (aceita pix_char_..., card_... ou char_...).
  - Permissao necessaria da chave de API: REFUND:CREATE.
- Regras e restricoes de reembolso:
  - Reembolso total apenas: o valor devolvido e sempre igual ao valor integral da transacao original. Reembolsos parciais nao sao suportados em nenhum endpoint da plataforma.
  - Cobrancas de assinatura nao podem ser reembolsadas via API: a documentacao de POST /checkouts/refund enfatiza expressamente que cobrancas vinculadas a assinaturas (seja o checkout bill_... ou parcelas de uma assinatura) nao podem ser reembolsadas pela API v2, retornando o erro "Cobrancas de assinatura nao podem ser reembolsadas pela API v2." O estorno de assinaturas requer acao manual no dashboard da AbacatePay.
  - Metodos suportados para reembolso: PIX, PIX_QRCODE e CARD. Boletos bancarios, transferencias TED e movimentacoes internas nao sao passiveis de reembolso via API.
  - Saldo em conta: o estorno debita o saldo disponivel (available) da loja. Se o saldo for insuficiente, a API retorna erro INSUFFICIENT_FUNDS.
  - Transacoes em disputa: cobrancas em status de disputa (UNDER_DISPUTE) nao podem ser reembolsadas.
  - Idempotencia: nova solicitacao para cobranca ja reembolsada retorna HTTP 400 com mensagem "Esta cobranca ja foi reembolsada."
  Paginas citadas:
  - https://docs.abacatepay.com/pages/payment/refund
  - https://docs.abacatepay.com/pages/transparents/refund
  - https://docs.abacatepay.com/pages/payment-links/refund

## 6. Modo de Teste (Dev Mode)
- Funcionamento:
  - Toda conta criada inicia em Dev mode. A URL base da API e unica para testes e producao (https://api.abacatepay.com/v2).
  - A separacao de ambiente e feita exclusivamente pela chave de autenticacao:
    - Chaves de desenvolvimento comecam com abc_dev_.
    - Chaves de producao comecam com abc_prod_.
    - Chaves publicas para formularios frontend comecam com pk_dev_ ou pk_prod_.
  - Em Dev mode os pagamentos sao virtuais e nao debitam nem creditam dinheiro real.
- Cartoes de credito para teste:
  - Cartao aprovado:
    - Numero: 4242 4242 4242 4242
    - Validade: qualquer data futura (exemplo: 12/30)
    - CVV: qualquer valor (exemplo: 123)
  - Cartoes rejeitados (para testes de erro, identificados pelos ultimos 4 digitos):
    - 4000 0000 0000 0002: cartao recusado pelo emissor
    - 4000 0000 0000 0069: cartao expirado
    - 4000 0000 0000 0127: CVV invalido
  - Token de teste de cartao salvo retornado para reutilizacao no backend: dev_card_4242.
- Simulacao de pagamentos PIX:
  - Endpoint de teste: POST /transparents/simulate-payment?id=pix_char_...
  - Requer permissao TRANSPARENT:CREATE e opera exclusivamente em devMode (em producao retorna erro).
  - Atualiza a cobranca PIX para o status PAID e aciona os webhooks vinculados para validar a integracao da aplicacao.
- Webhooks no Dev mode:
  - Webhooks registrados com chave de teste recebem eventos simulados de teste.
  - Webhooks de teste nao recebem eventos reais de producao. Ao migrar para producao, novos webhooks devem ser cadastrados com a chave de producao.
  Paginas citadas:
  - https://docs.abacatepay.com/pages/devmode
  - https://docs.abacatepay.com/pages/transparents/simulate-payment
  - https://docs.abacatepay.com/pages/guides/cartao-salvo
  - https://docs.abacatepay.com/pages/production

## 7. Pix Mensal Avulso com Vencimento e Identificacao do Cliente
- Emissao de cobranca PIX avulsa:
  Pode ser emitida via Checkout Transparente (POST /transparents/create com method: "PIX"), devolvendo de forma imediata o codigo copia e cola (brCode) e a imagem em Base64 (brCodeBase64).
- Vencimento do PIX:
  - Validade padrao: por padrao, o QR Code PIX expira em 24 horas apos a criacao.
  - Personalizacao do prazo de expiracao: no Checkout Transparente, e possivel definir um prazo diferente em segundos atraves do campo data.expiresIn (por exemplo, 259200 segundos para 3 dias).
  - Diferenciacao em relacao ao boleto: o campo dueDate (data em formato YYYY-MM-DD) e valido apenas quando o metodo e BOLETO. Para PIX, dueDate, juros (interest) e multa (fine) sao solenemente ignorados pela API.
  - Teto maximo para expiresIn: nao encontrado na documentacao oficial.
- Identificacao do cliente:
  - O cliente e vinculado enviando o objeto data.customer (ou referenciando customerId previamente registrado via POST /customers/create).
  - Campos do pagador:
    - name: nome do cliente
    - taxId: CPF ou CNPJ valido
    - email: endereco de e-mail
    - cellphone: telefone celular
  - No Checkout Transparente com PIX, caso o objeto customer seja enviado, todos os 4 campos tornam-se de preenchimento obrigatorio na requisicao.
- Trava de titularidade do pagador (data.ensureSameTaxId):
  - Quando ensureSameTaxId e definido como true, o pagamento PIX so e aceito se o titular da conta bancaria que efetuar a transferencia possuir o mesmo CPF ou CNPJ informado em customer.taxId.
  - Se um terceiro tentar efetuar o pagamento com outro documento, a operacao e recusada pela instituicao bancaria.
  - Requisitos e restricoes: exige customer.taxId preenchido; aplica-se apenas a method: "PIX"; depende de suporte do provedor bancario de PIX contratado na conta (se o provedor nao suportar, a API recusa com a mensagem de que o provedor nao suporta a trava); em devMode a trava nao e aplicada.
  Paginas citadas:
  - https://docs.abacatepay.com/pages/transparents/create
  - https://docs.abacatepay.com/pages/concepts/pix
  - https://docs.abacatepay.com/pages/client/create

## 8. Limitacoes que Afetam o Plano da Provotica
- PIX sem renovacao automatica:
  - A API de assinaturas da AbacatePay (POST /subscriptions/create) so aceita cartao de credito (methods: ["CARD"]). Nao ha debito automatico recorrente via PIX para assinaturas.
  - Impacto na Provotica: para oticas que pagarem por PIX, a renovacao mensal nao pode ser automatizada diretamente pelo gateway. A Provotica precisara implementar uma rotina interna de cobranca que, a cada mes, emita uma nova cobranca PIX avulsa com prazo de expiracao definido, envie o codigo para a otica e renove a vigencia ao receber o webhook transparent.completed.
- Bloqueio apos 3 dias uteis (inadimplencia):
  - Na AbacatePay, a politica de retentativas para cartao (retryPolicy) opera com intervalo em dias corridos inteiros (retryEvery de 1 a 30 dias), sem distincao de dias uteis, feriados ou finais de semana.
  - Para cobrancas avulsas via PIX, nao ha retentativa automatica: o QR Code vence conforme o prazo estipulado em expiresIn.
  - A AbacatePay nao possui mecanismo de bloqueio de servicos externos: ela apenas cancela a assinatura (status CANCELLED) apos o encerramento das tentativas.
  - Impacto na Provotica: o bloqueio da loja apos 3 dias uteis de atraso deve ser controlado de ponta a ponta pela aplicacao da Provotica. O middleware e o banco de dados da Provotica devem registrar as datas de vencimento, calcular os 3 dias uteis de tolerancia bancaria e bloquear o catalogo (slug.provotica.com.br) e o painel administrativo caso o pagamento nao seja liquidado no prazo.
- Gestao de creditos (packs de 1 a 100 creditos, de R$ 9,90 a R$ 742,50):
  - O endpoint de consumo variavel (POST /subscriptions/record-usage) funciona em modalidade pos-paga (adiciona o valor consumido para faturamento na proxima fatura mensal recorrente da assinatura).
  - Na Provotica, creditos para modelagem 3D e cadastro de armacoes possuem natureza pre-paga. Se a compra de creditos fosse postergada para a fatura seguinte, uma otica poderia consumir dezenas de creditos (como o pack de 100 creditos por R$ 742,50) e, caso o cartao falhasse no fim do ciclo, a Provotica arcaria com o prejuizo da modelagem 3D ja realizada.
  - Alem disso, o checkout de criacao de assinatura aceita estritamente 1 unico produto (items com limite maximo de 1), o que impede adicionar pacotes de creditos iniciais no mesmo checkout de assinatura do plano base.
  - Impacto na Provotica: a venda de pacotes de creditos adicionais deve ser desacoplada da assinatura mensal e processada como cobranca avulsa pre-paga (via PIX transparente ou com cobranca imediata no cartao utilizando o cardToken salvo), liberando os creditos no banco de dados da Provotica apenas apos a confirmacao de pagamento.
- Reembolso de assinaturas bloqueado via API:
  - A API v2 proibe reembolsos de assinaturas programaticamente (retornando erro caso seja solicitado reembolso de faturas de assinaturas).
  - Impacto na Provotica: eventuais cancelamentos de assinaturas com direito a reembolso (por exemplo, direito de arrependimento de 7 dias) precisarao ser executados manualmente pelos administradores da Provotica diretamente no dashboard da AbacatePay.

## Impacto no Plano

### Recomendacoes de Arquitetura e Negocio
1. Modelo hibrido de faturamento:
   - Clientes com Cartao de Credito: utilizar a API de assinaturas da AbacatePay (POST /subscriptions/create com ciclo MONTHLY). A AbacatePay executa as cobrancas automaticas e retentativas configuradas (maxRetry e retryEvery).
   - Clientes com PIX: implementar agendador proprio na Provotica. Cinco dias antes do vencimento da mensalidade, o sistema gera uma cobranca PIX transparente (POST /transparents/create com data.ensureSameTaxId: true e data.expiresIn calibrado para o vencimento mais os 3 dias uteis de tolerancia), disparando notificacao via WhatsApp e e-mail.
2. Venda de creditos adicionais como produto pre-pago avulso:
   - Nao utilizar POST /subscriptions/record-usage para pacotes de creditos avulsos.
   - Tratar os packs de 1 (R$ 9,90), 5 (R$ 47,03), 10 (R$ 89,10), 20 (R$ 168,30), 50 (R$ 396,00) e 100 creditos (R$ 742,50) como compras avulsas pre-pagas.
   - Oferecer pagamento instantaneo via PIX ou cobranca em um clique no cartao de credito ja tokenizado da assinatura (utilizando o cardToken em POST /transparents/create). Os creditos so sao adicionados ao saldo da otica apos a confirmacao via webhook (transparent.completed).
3. Motor proprio de tolerancia e bloqueio por inadimplencia:
   - Adicionar na tabela de lojas campos de controle de situacao financeira: status_cobranca (em_dia, em_atraso, suspensa), data_vencimento e data_limite_bloqueio.
   - O middleware de roteamento da Provotica (apps/web) verifica se a loja esta com status suspensa. Se estiver suspensa, o catalogo publico exibe pagina informativa de manutencao/suspensao e o painel administrativo redireciona para tela de quitacao de pendencias.
   - O calculo dos 3 dias uteis de carencia deve desconsiderar sabados, domingos e feriados nacionais, aplicando a suspensao no quarto dia util sem confirmacao de pagamento.
4. Cancelamento de assinaturas com retencao ate o fim do ciclo:
   - Como a API da AbacatePay cancela imediatamente a cobranca e interrompe o plano, a Provotica deve oferecer opcao de cancelamento programado: o usuario solicita o cancelamento no painel da Provotica, a aplicacao registra a intencao no banco de dados e agenda a chamada ao POST /subscriptions/cancel para o ultimo dia do periodo mensal ja quitado.
5. Verificacao rigorosa e idempotencia de webhooks:
   - Implementar no modulo de billing a verificacao do secret na query string e a checagem criptografica HMAC-SHA256 no header X-Webhook-Signature com comparacao de tempo constante.
   - Registrar cada evento recebido por seu identificador unico (id) para descartar processamentos duplicados originados pelas ate 7 retentativas da AbacatePay.

### Incertezas e Riscos a Acompanhar
1. Previsao do PIX Automatico em assinaturas:
   A documentacao menciona de forma isolada o "QR Code de autorizacao do PIX Automatico, usado em assinaturas", porem na especificacao formal dos endpoints e schemas da API v2 o unico metodo habilitado para assinaturas e "CARD". Nao ha na documentacao indicacao de cronograma ou confirmacao de suporte ao PIX Automatico regulamentado pelo Banco Central na API de assinaturas.
2. Limite maximo do tempo de expiracao no PIX (expiresIn):
   Nao ha mencao na documentacao sobre limites superiores para o campo expiresIn em cobrancas PIX. E necessario validar experimentalmente em ambiente de testes se a plataforma aceita tempos de expiracao estendidos (como 72 a 120 horas para cobrir o periodo de tolerancia de 3 dias uteis) sem rejeicao por parte dos bancos liquidantes.
3. Disponibilidade da trava de titularidade (ensureSameTaxId):
   A documentacao alerta que a trava ensureSameTaxId depende do provedor bancario da conta na AbacatePay. E indispensavel validar no momento da homologacao da conta de producao da Provotica se o provedor ativo suporta essa validacao, evitando pagamentos de PIX realizados por CPFs ou CNPJs divergentes do cadastro da otica.
4. Impossibilidade de estorno proporcional via API:
   A ausencia de suporte a reembolso parcial em qualquer rota da API impede a devolucao automatica de packs de creditos parcialmente consumidos caso uma otica solicite cancelamento com saldo remanescente, exigindo tratamento operacional manual.

## Fase 5: contrato implementado

Secao registrada pelo agente Abaco2 apos leitura minuciosa da documentacao oficial da API v2 da AbacatePay (https://docs.abacatepay.com).

### 1. Endpoints confirmados e mapeamento de campos
- Produtos:
  - Criar: POST /products/create com externalId, name, price (centavos inteiros), currency ("BRL"), cycle ("MONTHLY" para planos recorrentes) e description opcional. Retorna data.id (prod_...).
  - Listar: GET /products/list com filtros por externalId, status e paginacao. Retorna lista em data.
- Clientes:
  - Criar: POST /customers/create com email (obrigatorio), name, taxId, cellphone e metadata. Se ja existir cliente com o mesmo taxId, a API retorna o registro existente com data.id (cust_...).
- Assinaturas:
  - Criar checkout: POST /subscriptions/create com items [{ id: produtoId, quantity: 1 }], customerId, methods ["CARD"], returnUrl, completionUrl, externalId e retryPolicy { maxRetry: 3, retryEvery: 1 }. Retorna data.id (bill_...) e data.url (checkout hospedado).
  - Cancelar: POST /subscriptions/cancel com id (subs_...). Cancelamento imediato (status CANCELLED).
  - Trocar de plano: POST /subscriptions/change-plan com id (subs_...), productId (novo produto mensal) e quantity: 1. Agendado com status PENDING para o proximo ciclo.
- Checkout Transparente PIX:
  - Criar cobranca: POST /transparents/create com method: "PIX", data.amount (centavos), data.expiresIn (segundos), data.description, data.externalId e data.customerId. Retorna data.id (pix_char_...), data.brCode, data.brCodeBase64 e data.expiresAt.
  - Simular pagamento (devMode): POST /transparents/simulate-payment?id=pix_char_... com o id informado via query parameter. Atualiza o status para PAID.
  - Consultar status: GET /transparents/check?id=pix_char_... para PIX, retornando data.status. Para checkouts hospedados: GET /checkouts/get?id=bill_....
- Webhook e seguranca:
  - Secret na query: parametro webhookSecret enviado pela AbacatePay na URL, conferido em tempo constante via crypto.timingSafeEqual.
  - Assinatura HMAC: header X-Webhook-Signature com digest HMAC-SHA256 em Base64 calculado sobre o corpo cru (raw body em UTF-8) com a chave publica oficial ABACATEPAY_CHAVE_PUBLICA_WEBHOOK ("t9dXRhHHo3yDEj5pVDYz0frf7q6bMKyMRmxxCPIPp3RCplBfXRxqlC6ZpiWmOqj4L63qEaeUOtrCI8P0VMUgo6iIga2ri9ogaHFs0WIIywSMg0q7RmBfybe1E5XJcfC4IW3alNqym0tXoAKkzvfEjZxV6bE0oG2zJrNNYmUCKZyV0KZ3JS8Votf9EAWWYdiDkMkpbMdPggfh1EqHlVkMiTady6jOR3hyzGEHrIz2Ret0xHKMbiqkr9HS1JhNHDX9"), comparado em tempo constante.
  - Idempotencia: campo id do envelope (log_...) identico em todas as retentativas.

### 2. Mapeamento de Eventos para EventoGateway
- subscription.completed: tipo 'assinatura_ativada', idEvento = id, assinaturaId = data.subscription.id, cobrancaId = data.payment.id || data.checkout.id, externoId = data.payment.externalId || data.checkout.externalId, valorCentavos = data.payment.amount || data.subscription.amount.
- subscription.renewed: tipo 'assinatura_renovada', idEvento = id, assinaturaId = data.subscription.id, cobrancaId = data.payment.id || data.checkout.id, externoId = data.payment.externalId || data.checkout.externalId, valorCentavos = data.payment.amount || data.subscription.amount.
- subscription.payment_failed: tipo 'assinatura_falhou', idEvento = id, assinaturaId = data.subscription.id, cobrancaId = data.installmentId, valorCentavos = data.subscription.amount, motivo = retryNumber.
- subscription.cancelled: tipo 'assinatura_cancelada', idEvento = id, assinaturaId = data.subscription.id, canceladaPor = data.subscription.cancelledDueTo (ex.: 'max_payment_retries_exceeded'), cobrancaId = data.payment.id || data.checkout.id, externoId = data.payment.externalId || data.checkout.externalId.
- subscription.plan_changed: tipo 'assinatura_plano_alterado', idEvento = id, assinaturaId = data.subscriptionId || data.subscription.id, valorCentavos = data.newAmount.
- transparent.completed: tipo 'pix_pago', idEvento = id, cobrancaId = data.transparent.id, externoId = data.transparent.externalId || data.transparent.metadata.pedidoId || data.transparent.metadata.externoId, valorCentavos = data.transparent.amount.
- transparent.refunded: tipo 'pix_reembolsado', idEvento = id, cobrancaId = data.transparent.id, externoId = data.transparent.externalId, valorCentavos = data.transparent.amount, motivo = data.reason.
- checkout.refunded: tipo 'pagamento_reembolsado', idEvento = id, cobrancaId = data.checkout.id, externoId = data.checkout.externalId, valorCentavos = data.checkout.amount, motivo = data.reason.
- Eventos desconhecidos ou nao tratados nesta fase (como payout.*, transfer.*, subscription.trial_started): tipo 'ignorado'.

### 3. Itens nao encontrados na documentacao oficial
- Teto maximo para o campo expiresIn no PIX transparente: nao encontrado na documentacao oficial. A documentacao especifica que o padrao e 24 horas (86400 segundos) e aceita customizacao em segundos, mas nao define um limite superior rigido. O script tools/abacatepay-verificar.mjs foi preparado para testar 3 dias (259200 s) e 30 dias (2592000 s).
- Cancelamento agendado para o fim do ciclo via API: nao encontrado na documentacao oficial. A API executa cancelamento estritamente imediato (cancelPolicy: NOW). O agendamento para o encerramento do ciclo pago precisa ser gerenciado internamente pela Provotica.
- Reembolso de assinaturas via API: nao encontrado / proibido expressamente pela API v2. Chamadas de reembolso para faturas de assinatura retornam erro, sendo obrigatoria a realizacao manual no dashboard da AbacatePay.
- Criacao de assinatura com ciclo recorrente via PIX nativo: nao encontrado na documentacao oficial. Apenas o metodo CARD e aceito para recorrencia automatica no endpoint POST /subscriptions/create.



## Verificação no ambiente de testes (19/10/2026, chave abc_dev_)
Rodado com `node tools/abacatepay-verificar.mjs` (modo de desenvolvimento, nenhuma cobrança real).

| Item | Resultado |
|---|---|
| Teto de validade do QR Pix (`expiresIn`) | Aceitou 3 dias (259200 s) e 30 dias (2592000 s). O teto real é maior ou igual a 30 dias; não achamos limite menor. O Pix mensal pode usar a validade que a regra de negócio pedir (vencimento da mensalidade). |
| Criar cliente | Exige `taxId` (CPF/CNPJ) válido quando enviado: CPF inválido devolve 400 "Invalid taxId". No nosso gateway o CPF/CNPJ é opcional e só vai se informado; se informarmos, validar o dígito antes de enviar. |
| Criar assinatura (cartão) | Devolve um checkout hospedado (`bill_...` + URL `https://app.abacatepay.com/pay/...`). O id da assinatura (`subs_...`) só existe depois que o cliente paga; ele chega pelo webhook `subscription.completed`. |
| Cancelar assinatura | `POST /subscriptions/cancel` com corpo `{ "id": "subs_..." }`, imediato e sem desfazer. Com id de checkout (`bill_...`) devolve 422 "Expected object". Nosso gateway já envia só `{id}`; guardar o `subs_...` do webhook, não o `bill_...`. |
| Simular pagamento Pix | `POST /transparents/simulate-payment?id=pix_char_...` funciona só em modo dev e marca como PAID. Consulta em `GET /transparents/check?id=...` devolve `PAID`. |
| Renovação e eventos de webhook | Documentados na referência (`subscription.completed/renewed/cancelled/payment_failed`, `transparent.completed/refunded`); a entrega real de webhook depende de um endereço público (túnel ou prévia) e ainda NÃO foi exercitada contra o AbacatePay. |

Pendência: testar um webhook real ponta a ponta (cadastrar o endereço público no painel do AbacatePay com `?webhookSecret=`).
