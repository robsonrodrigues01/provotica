# Relatorio de conclusao da tarefa: Cofre5 (Fase 5 - Cobranca e Creditos)

## O que fez

1. Exportacao antecipada de tipos e funcoes de billing:
   - Declarados os tipos camelCase e as assinaturas em packages/db/src/billing.ts.
   - Exportados todos os tipos e funcoes em packages/db/src/index.ts para permitir que os outros agentes (como Regente3) pudessem programar imediatamente.

2. Migration packages/db/migrations/010_cobranca.sql completa e idempotente:
   - Tabelas criadas:
     - assinaturas (id, loja_id, plano_id, forma_pagamento, status, gateway_assinatura_id, gateway_cliente_id, periodo_inicio, periodo_fim, proxima_cobranca_em, cancelar_no_fim_do_ciclo, cancelada_em, plano_pendente_id, atraso_desde, fora_do_ar_em, primeira_cobranca_paga_em, creditos_plano_entregues, criada_em, atualizada_em)
     - cobrancas (id, loja_id, tipo, gateway_id, valor_centavos, status, vencimento_em, expira_em, paga_em, pack_qtd, plano_id, br_code, br_code_imagem, externo_id, criada_em)
     - webhook_eventos (id, tipo, recebido_em, processado_em, resultado, erro)
     - creditos_movimentos (id bigserial, loja_id, origem, tipo, quantidade, referencia, chave, expira_em, criado_em)
     - reembolso_pedidos (id, loja_id, cobranca_id, motivo, status, criado_em)
     - avisos (id, loja_id, tipo, referencia, criado_em, com unique em loja_id, tipo, referencia)
     - emails_saida (id, loja_id, para, assunto, corpo, enviado_em, driver, criada_em)
   - Checks e restricoes:
     - forma_pagamento em ('cartao', 'pix', 'cortesia')
     - status da assinatura em ('aguardando_pagamento', 'ativa', 'em_atraso', 'cancelamento_agendado', 'cancelada')
     - tipo de cobranca em ('assinatura', 'mensalidade_pix', 'pack')
     - status de cobranca em ('pendente', 'paga', 'expirada', 'falhou', 'reembolsada')
     - origem de creditos em ('plano', 'pack')
     - tipo de movimento em ('inclusao_plano', 'compra_pack', 'consumo', 'devolucao', 'encerramento_plano', 'expiracao_pack')
     - status de reembolso em ('pendente', 'feito', 'negado')
   - Migracao de legado:
     - Lojas existentes sem assinatura receberam assinatura 'ativa' com forma_pagamento 'cortesia', plano conforme lojas.plano e periodo_fim em now() + 100 anos.
   - Isolamento e RLS FORCE:
     - RLS ativado e forcado em assinaturas, cobrancas, creditos_movimentos, reembolso_pedidos e avisos com filtro por loja_id = NULLIF(current_setting('app.loja_id', true), '')::uuid.
     - Papel provotica_app possui apenas permissao de SELECT nessas tabelas; sem permissoes de escrita (INSERT, UPDATE, DELETE).
     - webhook_eventos e emails_saida sem acesso ao papel provotica_app.
   - Funcoes atomicas SQL (SECURITY DEFINER, search_path public, pg_temp, sem acesso ao provotica_app nem PUBLIC):
     - creditos_creditar: insercao com controle de idempotencia pela chave.
     - creditos_debitar: advisory lock por loja, consome creditos de plano primeiro e depois pack, erro 'saldo_insuficiente' caso total seja menor que o solicitado, idempotente pela chave.
     - creditos_devolver: localiza os movimentos do debito original e devolve para as mesmas origens, garantindo execucao unica e idempotencia.
     - creditos_encerrar_plano: zera o saldo de plano com movimento 'encerramento_plano' e atualiza expira_em para now() + 12 meses nos movimentos de pack ainda sem expiracao.
     - creditos_expirar_packs: rotina de manutencao que zera saldo de packs vencidos.
     - creditos_saldo: calcula saldo consolidado de plano, pack e total.
   - Execucao e validacao de idempotencia via runner npm run migrate -w @provotica/db.

3. Implementacao TypeScript em packages/db/src/billing.ts:
   - Funcoes de leitura sob withLoja (papel provotica_app sujeito a RLS):
     - saldoDaLoja(lojaId)
     - extratoDaLoja(lojaId, opcoes)
     - assinaturaDaLoja(lojaId)
     - cobrancasDaLoja(lojaId)
     - pedidosReembolsoDaLoja(lojaId)
   - Funcoes de escrita sob getSqlOwner() com reintentarConexao:
     - creditarLoja
     - debitarCreditos
     - devolverCreditos
     - encerrarCreditosDoPlano
     - expirarPacksVencidos
     - salvarAssinatura (upsert por loja)
     - atualizarAssinatura (atualizacao dinamica)
     - registrarCobranca
     - atualizarCobranca
     - buscarCobrancaPorGatewayId, buscarCobrancaPorExternoId, buscarCobrancaPorId
     - registrarEventoWebhook, marcarEventoProcessado
     - criarPedidoReembolso
     - registrarAviso
     - gravarEmailSaida
     - listarAssinaturasParaRotina
     - contarCreditosConsumidos

4. Suite de testes packages/db/test/billing.test.ts:
   - 13 testes cobrindo todos os cenarios exigidos:
     1. Idempotencia de creditar e rejeicao de chave duplicada
     2. Idempotencia e processamento de webhook_eventos
     3. Debito consumindo plano antes de pack e suportando chave idempotente
     4. Saldo insuficiente levantando erro e mantendo saldo inalterado
     5. Devolucao para as mesmas origens do debito e protecao contra devolucao duplicada
     6. Encerramento de plano zerando plano e definindo validade de 12 meses nos packs
     7. Expiracao de packs vencidos zerando saldo e registrando movimento
     8. 25 debitos concorrentes simultaneos com Promise.allSettled onde exatamente 10 passam e 15 falham, sem saldo negativo
     9. RLS: loja A nao enxerga extrato, assinatura, cobrancas nem pedidos da loja B
     10. RLS direto: queries diretas nao retornam dados de outra loja
     11. Permissao de escrita: tentativas de INSERT pelo provotica_app falham
     12. Permissao de execucao: provotica_app nao executa as funcoes SQL atomicas
     13. Gestao completa de cobrancas, assinaturas, avisos, emails e rotinas

## Como rodar os testes

- Testes especificos de billing:
  npx vitest run test/billing.test.ts

- Suite inteira de testes do pacote de banco:
  npm run test -w @provotica/db

## O que ficou pendente

Nenhuma pendencia na camada de banco de dados. Todas as tabelas, politicas RLS, funcoes SQL atomicas, funcoes TypeScript e suites de testes foram implementadas, migradas e aprovadas com sucesso.
