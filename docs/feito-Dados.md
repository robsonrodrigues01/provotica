# Feito: Dados (Fase 6)

## O que foi feito
1. Migracao SQL idempotente `packages/db/migrations/011_eventos.sql`:
   - Criacao da tabela agregada `eventos_dia(loja_id, dia, tipo, produto_id, termo, quantidade)` sem qualquer dado pessoal (sem IP, sem user-agent, sem sessao, sem imagem, sem hora exata).
   - Indice unico composto por `(loja_id, dia, tipo, COALESCE(produto_id, '00000000-0000-0000-0000-000000000000'::uuid), COALESCE(termo, ''))`.
   - Indice de consulta por `(loja_id, dia)`.
   - RLS ativada e forcada (FORCE ROW LEVEL SECURITY) com politica de isolamento por `app.loja_id`.
   - Permissoes restritas: apenas SELECT concedido a `provotica_app`; operacoes diretas de INSERT, UPDATE e DELETE revogadas.
   - Funcao SECURITY DEFINER `registrar_evento(p_loja uuid, p_tipo text, p_produto uuid, p_termo text)` com search_path `public, pg_temp`: valida tipo permitido, valida se a loja existe, verifica se o produto pertence a loja (ignorando se pertencer a outra loja), valida formato de termo para `busca_sem_resultado` (minusculo, trim, entre 3 e 60 caracteres, rejeitando se contiver '@' ou 6 ou mais digitos), e executa upsert incrementando `quantidade`.
   - Funcao SECURITY DEFINER `eventos_limpar_antigos()` que remove registros com mais de 400 dias e retorna a contagem de linhas excluidas.
   - Execucao de ambas as funcoes concedida ao papel `provotica_app`.
2. Modulo TypeScript `packages/db/src/eventos.ts`:
   - Exportacao dos tipos `TipoEvento`, `TIPOS_EVENTO`, `DiasIndicadores`, `Indicadores`.
   - Implementacao de `registrarEvento(lojaId, e)` com suporte a chamada segura sem sessao ativa (utilizando `getSqlApp()` e reintento em falhas de conexao).
   - Implementacao de `limparEventosAntigos()` retornando total de linhas removidas.
   - Implementacao de `indicadoresDaLoja(lojaId, dias)` com isolamento via `withLoja` (RLS):
     - Periodo de `hoje - dias + 1` ate `hoje` no fuso `America/Sao_Paulo`.
     - Totais agregados (visitas, modelosVistos, provasCamera, provasFoto, cliquesQueroEste, favoritos, compartilhamentos).
     - Taxa de conversao calculada como `cliquesQueroEste / visitas` (entre 0 e 1, 0 se visitas for 0).
     - Serie temporal dia a dia preenchida com zeros para dias sem atividade.
     - Ranking de produtos ordenado por cliques, provas e vistas, com filtro de presenca no periodo.
     - Lista `semVisita` contendo produtos cadastrados da loja sem nenhum evento `produto_visto` no periodo.
     - Top 20 buscas sem resultado ordenadas por frequencia.
     - Metricas de uso: contagem total de produtos e saldo de creditos via funcao existente `saldoDaLoja(lojaId)`.
3. Ponto de entrada `packages/db/src/index.ts`:
   - Acrescentado `export * from "./eventos";`.
4. Suite de testes automatizados `packages/db/test/eventos.test.ts`:
   - Teste em banco real com fixtures isoladas por sufixo e teardown no `afterAll`.
   - Cobertura de todos os 11 cenarios requeridos: soma incremental, produto de outra loja ignorado, rejeicao de termos invalidos (@ e digitos), rejeicao de tipo invalido, inspecao do information_schema comprovando ausencia de colunas de identificacao/imagem, isolamento RLS entre lojas, proibicao de escrita direta pelo provotica_app, isolamento de produtos nos indicadores, serie temporal completa para 7, 30 e 90 dias, taxa de conversao zero sem visitas, e rotina de retencao de 400 dias.

## Como rodar os testes
A partir da raiz do repositorio ou dentro de `packages/db`:
```bash
cd packages/db && npx vitest run test/eventos.test.ts
```

Para aplicar e validar as migracoes:
```bash
npm run migrate -w @provotica/db
```

## Pendencias
Nenhuma. Todos os 11 testes passaram com sucesso e o contrato esta pronto para consumo pelos demais agentes.
