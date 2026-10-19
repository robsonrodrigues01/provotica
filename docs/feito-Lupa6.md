# Feito Lupa6: Testes E2E Adversariais de Cobranca (HTTP e Browser)

## O que fez
1. Ajustou apps/web/test/helpers/servidor.ts para incluir as configuracoes de teste de faturamento no processo filho do Next.js:
   - BILLING_GATEWAY=simulado
   - ABACATEPAY_WEBHOOK_SECRET=segredo-de-teste
   - CRON_SECRET=cron-de-teste
   - BILLING_RELOGIO_TESTE=/tmp/provotica-relogio-teste.txt
   - Exportou os utilitarios definirRelogioTeste(data) e limparRelogioTeste() para permitir manipulacao dinamica do relogio do servidor durante as suites E2E.
2. Atualizou apps/web/test/global-setup.ts para limpar o relogio de teste no setup e teardown do servidor global de testes.
3. Registrou em docs/PEDIDOS.md a especificacao do relogio de teste compartilhado com Regente3 e Cabine2.
4. Criou apps/web/test/billing.http.test.ts cobrindo de forma adversarial todos os cenarios obrigatorios do briefing:
   - Rotas /api/billing/* rejeitam requisicoes sem sessao autenticada (401).
   - Nenhuma rota aceita loja_id ou lojaId do corpo (blindagem multitenant contra manipulacao de loja alvo).
   - Rota /api/cron/billing exige Authorization: Bearer CRON_SECRET (401 sem Bearer ou com token invalido; 200 com contagens quando autenticado).
   - Loja recem-cadastrada inicia com status aguardando_pagamento, painel bloqueado redirecionando para /painel/contratar e catalogo publico exibindo pagina Loja indisponivel.
   - Contratacao de plano via Pix gerando cobranca pendente com brCode.
   - Webhook /api/webhooks/abacatepay rejeita com 401 requisicoes sem webhookSecret na query, com webhookSecret invalido, sem header X-Webhook-Signature ou com assinatura HMAC-SHA256 adulterada, sem alterar estado no banco de dados.
   - Webhook valido de confirmacao de pagamento libera o painel administrativo (status 200) e entrega os creditos do plano (20 creditos para o plano essencial), liberando o catalogo publico.
   - Idempotencia estrita: o mesmo webhook de pagamento repetido 3 vezes nao duplica creditos nem lanca erro.
   - Webhook de renovacao (subscription.renewed) nao concede creditos novos.
   - Compra de pack de creditos por Pix credita o saldo uma unica vez e repeticoes do webhook nao duplicam os creditos.
   - Cancelamento com cancelledDueTo max_payment_retries_exceeded coloca a assinatura em_atraso e acesso painel_bloqueado, redirecionando o painel para /painel/plano-e-cobranca enquanto o catalogo permanece no ar durante os 3 dias uteis de tolerancia.
   - Avanco do relogio de teste alem dos 3 dias uteis coloca a loja em fora_do_ar, exibindo a pagina Loja indisponivel no catalogo publico, e um pagamento subsequente restaura painel e catalogo.
   - Cancelamento agendado mantem acesso liberado ate o fim do ciclo, e apos o vencimento perde os creditos do plano e preserva os creditos de pack por 12 meses.
   - Reembolso e permitido apenas no prazo de 7 dias da primeira cobranca e sem consumo de creditos, gravando pedido na fila reembolso_pedidos sem acionar estorno automatico no gateway; tentativas fora do prazo ou com creditos consumidos sao rejeitadas.
   - Isolamento multitenant estrito entre Loja A e Loja B: extrato, cobrancas e assinaturas da Loja A nunca aparecem para a Loja B, tanto via HTTP quanto via consultas diretas ao banco sob o papel provotica_app com politicas RLS ativas.
5. Criou apps/web/test/billing.browser.test.ts com Google Chrome real (puppeteer-core) validando:
   - Tela /painel/contratar em viewport mobile de 390 px: scrollWidth <= 390 px, nenhum elemento estourando largura horizontal, visualizacao do QR Code/opcao Pix e presenca do botao de simulacao de pagamento em modo teste.
   - Tela /painel/plano-e-cobranca em 390 px: scrollWidth <= 390 px, nenhum estouro horizontal, informacoes de plano, saldos de creditos, packs e texto da politica de reembolso.

## Como rodar os testes
Dentro do diretorio apps/web:
npx vitest run test/billing.http.test.ts test/billing.browser.test.ts

## O que ficou pendente
Conforme instrucao expressa em docs/tarefas-f5/Lupa6.md ("Prepare os arquivos enquanto os outros trabalham; rode só quando docs/feito-Cabine2.md e docs/feito-Regente3.md existirem"), a execucao final da suite aguarda a finalizacao das tarefas dos agentes Cabine2 (rotas e telas de cobranca em apps/web) e Regente3 (camada de servicos em packages/billing). Todos os arquivos de teste e utilitarios estao prontos para rodar assim que essas entregas forem concluidas.
