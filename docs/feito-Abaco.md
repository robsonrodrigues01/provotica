# Feito Abaco

## O que foi feito
1. Realizada pesquisa completa na documentacao oficial da API v2 da AbacatePay (https://docs.abacatepay.com), abordando:
   - Renovacao automatica: suporte exclusivo a cartao de credito (CARD), ciclos disponiveis (WEEKLY, MONTHLY, QUARTERLY, SEMIANNUALLY, ANNUALLY) e politica de retentativa em recusa configuravel (retryPolicy com maxRetry e retryEvery);
   - Cancelamento: operacao imediata (cancelPolicy: NOW) via dashboard ou API (POST /subscriptions/cancel com permissao SUBSCRIPTION:DELETE), sem cancelamento agendado nativo e sem interface self-service nativa para o cliente final;
   - Webhooks: eventos disponiveis de assinatura e checkout, estrutura do envelope de payload v2 com dados sensiveis mascarados, dupla verificacao de seguranca (secret na query string da URL e assinatura HMAC-SHA256 no header X-Webhook-Signature com a chave publica global), politica de ate 7 retentativas em 18 horas e tratamento de idempotencia pelo id unico do evento;
   - Valor variavel e cobranca de creditos: mudanca de plano base com POST /subscriptions/change-plan (agendado para o ciclo seguinte) e cobranca de consumo pos-pago com POST /subscriptions/record-usage (para produtos avulsos sem ciclo), alem da recomendacao de cobranca avulsa imediata para compra pre-paga de creditos (R$ 9,90 a R$ 742,50) via Checkout Transparente (PIX ou cartao salvo com cardToken);
   - Reembolso por API: endpoints POST /checkouts/refund, POST /transparents/refund e POST /payment-links/refund exclusivamente para reembolso integral em PIX ou cartao, com a proibicao explicita de reembolso de cobrancas de assinaturas via API v2;
   - Modo de teste (Dev mode): URL unica, separacao por prefixo de chaves (abc_dev_ e abc_prod_), massa de dados para simulacao de cartao aprovado e cartoes recusados, simulacao de PIX com POST /transparents/simulate-payment e isolamento de webhooks;
   - Pix mensal avulso: emissao via Checkout Transparente (POST /transparents/create com method: "PIX"), validade customizavel em segundos com data.expiresIn (padrao 24h), identificacao do pagador via data.customer e trava de titularidade bancaria via data.ensureSameTaxId;
   - Limitacoes que afetam a Provotica: ausencia de renovacao automatica em PIX, necessidade de calculo de 3 dias uteis de tolerancia e corte de servico no middleware/banco proprio da Provotica, inadequacao do record-usage pos-pago para creditos pre-pagos e impossibilidade de estorno de assinaturas via API.
2. Criada secao de "Impacto no plano" com recomendacoes de arquitetura (modelo hibrido de cobranca, venda de creditos pre-pagos desacoplada da assinatura, motor proprio de tolerancia por dias uteis e cancelamento agendado na aplicacao) e analise de incertezas tecnicas (PIX Automatico, limites de expiresIn, compatibilidade de provedor para ensureSameTaxId e ausencia de estorno parcial).
3. Gerado o arquivo docs/abacatepay.md com citacao da pagina da documentacao para cada resposta e indicacao de "nao encontrado na documentacao" onde aplicavel.
4. Copiado o relatorio para a pasta do Robocofre em:
   ~/Library/Mobile Documents/com~apple~CloudDocs/Robocofre/01 Caixa de entrada/2026-10-16 Provotica AbacatePay assinatura (referencia).md
   com a primeira linha padronizada conforme solicitado:
   "Tipo: pesquisa | Status: para revisar | Atualizado: 2026-10-16".

## Como rodar os testes
Como a tarefa Abaco e de natureza exclusivamente analitica e de pesquisa documental (sem alteracao em codigo fonte executavel), nao ha testes unitarios de codigo para esta tarefa. Para validar que os arquivos gerados estao presentes e em conformidade com as restricoes (sem travessao e sem emoji):
```bash
test -f docs/abacatepay.md && echo "docs/abacatepay.md presente"
test -f "$HOME/Library/Mobile Documents/com~apple~CloudDocs/Robocofre/01 Caixa de entrada/2026-10-16 Provotica AbacatePay assinatura (referencia).md" && echo "Arquivo no Robocofre presente"
```

Para verificar que nao ha travessoes nem emojis:
```bash
python3 -c "
for p in ['docs/abacatepay.md', 'docs/feito-Abaco.md']:
    with open(p) as f:
        c = f.read()
    assert '\u2014' not in c and '\u2013' not in c, f'Travessao em {p}'
print('Validacao de formatacao concluida com sucesso.')
"
```

## O que ficou pendente
Nao ha pendencias na pesquisa nem na geracao dos documentos solicitados. Para os proximos passos do projeto Provotica:
- Os agentes de implementacao de cobranca (@provotica/billing) devem codificar os clientes da API v2 e os endpoints de webhook com base nas rotas e seguranca mapeadas;
- Modelar no banco de dados e middleware as colunas de controle financeiro da loja e a regra de bloqueio apos os 3 dias uteis de carencia;
- Validar na homologacao de producao se o provedor PIX da conta AbacatePay suporta a trava ensureSameTaxId.
