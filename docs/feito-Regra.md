# Feito Regra: Contrato @provotica/billing Puro

## O que fez
1. Atualizou packages/billing/src/planos.ts:
   - Renomeou creditosMensais para creditosInclusos com os valores estipulados: essencial (20), profissional (60), rede (150) e ilimitado (200).
   - Preservou os contratos existentes: PLANOS, PACKS_CREDITOS, LISTA_PACKS_CREDITOS, precoPack e limiteArmacoes.
   - Atualizou os testes existentes em packages/billing/test/planos.test.ts para validar creditosInclusos.
2. Criou packages/billing/src/tipos.ts:
   - Definiu PlanoId, FormaPagamento, StatusAssinatura, AcessoLoja, TipoCobranca e StatusCobranca.
   - Criou as interfaces Assinatura, Cobranca, MovimentoCredito, SaldoCreditos e PedidoReembolso com seus respectivos campos e tipos.
3. Criou packages/billing/src/dominio.ts:
   - Implementou acessoDaAssinatura cobrindo todas as transicoes e regras de borda (ativa, cancelamento_agendado dentro e fora do periodoFim, em_atraso antes e depois de foraDoArEm, cancelada, aguardando_pagamento e assinatura nula).
   - Implementou proximoPeriodo com calculo mensal e clamp para o ultimo dia do mes (incluindo anos bissextos e preservacao de diaAncora).
   - Implementou dataGerarPix calculando exatamente 5 dias antes de periodoFim.
   - Implementou elegivelReembolso validando o prazo limite de ate 7 dias corridos a partir da primeira cobranca paga e consumo estrito de 0 creditos.
   - Implementou validarTrocaDePlano com bloqueio de downgrade caso a quantidade de armacoes da loja exceda o limite do plano de destino, fornecendo mensagem clara e amigavel no padrao exigido.
   - Implementou decidirDebito debitando primeiro do plano e depois do pack, com tratamento de saldo insuficiente.
   - Constante TEXTO_POLITICA_REEMBOLSO com a redacao exata do briefing.
   - Helper formatarValorReais reutilizando formatarReais de @provotica/shared.
4. Criou packages/billing/src/mensagens.ts:
   - Implementou pixChegou, pagamentoConfirmado, atrasoAviso, lojaForaDoAr, cancelamentoAgendado e creditosEntregues.
   - Agrupou as funcoes tambem no objeto mensagensAviso.
   - Garantiu linguagem em portugues do Brasil, tom da marca, sem travessao e sem emoji.
5. Exportou todos os modulos em packages/billing/src/index.ts.
6. Criou suites de testes em packages/billing/test/dominio.test.ts e packages/billing/test/mensagens.test.ts:
   - Cobertura completa de clamp de meses, diaAncora, anos bissextos.
   - Teste de borda de 7 dias exatos e 7 dias mais 1 segundo para reembolso.
   - Teste de borda de 1 segundo antes e depois de foraDoArEm e periodoFim.
   - Validacao de mensagens sem emojis e sem travessao.

## Como rodar os testes
Executar na raiz do repositorio:
npm run test -w @provotica/billing

## O que ficou pendente
Nada pendente no escopo do contrato puro de @provotica/billing.
