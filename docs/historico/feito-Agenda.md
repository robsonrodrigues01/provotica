# Feito Agenda: Contrato de Calendario da Fase 5

## O que fez
1. Implementou o contrato de calendario e datas em packages/shared/src/calendario.ts:
   - Algoritmo anonimo gregoriano (Meeus/Jones/Butcher) para calculo da Pascoa.
   - Calculo da Sexta-feira Santa (Pascoa menos 2 dias).
   - Lista oficial de feriados nacionais fixos e moveis (1/1, Sexta-feira Santa, 21/4, 1/5, 7/9, 12/10, 2/11, 15/11, 20/11 nacional e 25/12).
   - Tabela minima de feriados estaduais FERIADOS_ESTADUAIS com RS (20/09) e SP (09/07).
   - Resolucao de feriados do ano com suporte a UF e datas extras.
   - Funcao auxiliar pura opcoesDoAmbiente(env) lendo BILLING_UF e BILLING_FERIADOS_EXTRAS.
   - Verificacao de dias uteis (ehDiaUtil) e navegacao no calendario (proximoDiaUtil, adicionarDiasUteis, diasUteisEntre).
   - Calculo do fuso horario fixo de America/Sao_Paulo (-03:00) com dataLocalSaoPaulo e instanteSaoPaulo.
   - Regra de saida do ar por atraso foraDoArEm(atrasoEm, opcoes, diasUteis = 3) que projeta o instante UTC correspondente a 00:00 de America/Sao_Paulo do dia util seguinte ao 3o dia util contado a partir do dia local do atraso (dia 0).
2. Exportou todas as funcoes e tipos em packages/shared/src/index.ts adicionando uma linha ao final.
3. Criou bateria completa de testes em packages/shared/test/calendario.test.ts com 46 testes e 143 assercoes (superando a meta minima de 60), cobrindo:
   - Pascoa e Sexta-feira Santa de 2026 a 2030.
   - Feriados nacionais e estaduais com normalizacao de UF e datas extras.
   - Verificacao de dias uteis, fins de semana e feriados.
   - Proximo dia util e adicao de dias uteis atravessando fins de semana, feriados e virada de ano.
   - Contagem de dias uteis entre datas (diasUteisEntre) e sua consistencia matematica.
   - Conversao de fuso horario fixo de America/Sao_Paulo (-03:00) em diversos horarios e datas.
   - Regra de foraDoArEm cobrindo todos os dias da semana de atraso, vesperas de feriado, feriados emendados, fim de ano e feriados estaduais.

## Como rodar os testes
Executar na raiz do repositorio:
npm run test -w @provotica/shared

## O que ficou pendente
Nada pendente na parte de calendario da shared. Todos os requisitos e contratos foram plenamente atendidos e validados por testes.
