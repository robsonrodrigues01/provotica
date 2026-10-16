# Feito Cofre2

## O que foi feito
1. Leitura e analise dos contratos em `docs/BRIEFING-F1.md` (secao Contrato do banco), `docs/tarefas-f1/Cofre2.md`, migrations 001 a 005 e codigo existente em `packages/db`.
2. Criacao e atualizacao da migration idempotente `packages/db/migrations/006_lojas_fase1.sql`:
   - Adicao da coluna `plano text NOT NULL DEFAULT 'essencial'` na tabela `lojas` com constraint de verificacao nos 4 planos validos (`essencial`, `profissional`, `rede`, `ilimitado`).
   - Implementacao das 4 funcoes `SECURITY DEFINER` com `SET search_path = public, pg_temp`:
     - `slug_status(p_slug text, p_loja_id uuid DEFAULT NULL) RETURNS text`: valida formato (`^[a-z0-9]([a-z0-9-]{1,38}[a-z0-9])$`), ocupacao em `lojas` por outra loja, e bloqueio em `slugs_bloqueados` com `liberado_em > now()` para outras lojas (retorna `livre` se a loja informada for a dona do bloqueio ou se o prazo expirou).
     - `criar_loja(p_user_id text, p_nome text, p_whatsapp text, p_slug text, p_plano text) RETURNS uuid`: rejeita imediatamente `p_user_id` nulo ou vazio com `RAISE EXCEPTION 'sem_permissao' USING ERRCODE = 'P0001'`; valida tamanho do nome (2 a 80), whatsapp (10 a 13 digitos), plano, disponibilidade do slug (`slug_status`), unicidade de loja por usuario (`usuario_ja_tem_loja`), insere em `lojas` e `configuracoes_loja`, e lanca excecoes com `ERRCODE 'P0001'` e codigos estaveis.
     - `trocar_slug(p_user_id text, p_loja_id uuid, p_novo_slug text) RETURNS text`: valida que o solicitante e o dono da loja (`sem_permissao`), rejeita troca para o mesmo slug (`slug_igual`), valida disponibilidade do novo slug, grava o slug antigo em `slugs_bloqueados` por 30 dias, atualiza a loja e desfaz bloqueio se a loja estiver retornando ao seu proprio slug antigo.
     - `loja_do_usuario(p_user_id text) RETURNS TABLE(...)`: retorna a loja do usuario autenticado (`id`, `slug`, `nome`, `plano`, `whatsapp`).
   - Aplicacao das diretivas de seguranca: `REVOKE ALL ON FUNCTION ... FROM PUBLIC` e `GRANT EXECUTE ON FUNCTION ... TO provotica_app` para todas as 4 funcoes.
3. Execucao e reaplicacao da migration no banco Neon atraves de `npm run migrate -w @provotica/db`, concluida com sucesso.
4. Implementacao do modulo TypeScript `packages/db/src/lojas.ts`:
   - Funcoes `slugStatus`, `criarLoja`, `trocarSlug` e `lojaDoUsuario` usando `getSqlApp()`.
   - Classe `ErroLoja` que captura erros de codigo PostgreSQL `P0001` (com `.codigo` extraido da mensagem) e codigo `23505` (violacao de unicidade em `lojas.slug` traduzida para `slug_ocupado`).
   - Suporte a sobrecargas para receber parametros posicionais ou via objeto.
   - Exportacao completa das funcoes, tipos e da classe `ErroLoja` no ponto de entrada `packages/db/src/index.ts`.
5. Implementacao da suite de testes `packages/db/test/lojas.test.ts` cobrindo:
   - Criacao de loja com sucesso e inicializacao de `configuracoes_loja`.
   - `slugStatus` para slugs livres, formatos invalidos, ocupados e bloqueados.
   - Erros de validacao em `criarLoja`: `sem_permissao` para `user_id` vazio, concorrencia simultanea via `Promise.all` com mesmo slug (exatamente uma passa e a outra lanca `slug_ocupado`), `slug_ocupado`, `slug_invalido`, `usuario_ja_tem_loja`, `whatsapp_invalido`, `nome_invalido`, `plano_invalido`.
   - Seguranca e regras de `trocarSlug`: tentativa por quem nao e dono (`sem_permissao`), tentativa de troca para o mesmo slug (`slug_igual`), interrupcao imediata da resolucao do slug antigo por `resolverLojaPorSlug`, bloqueio de 30 dias para outras lojas, permissao para a propria loja dona reassumir o slug antigo com remocao da linha em `slugs_bloqueados`, e liberacao automatica de slugs com bloqueio vencido no passado.
   - Consulta via `lojaDoUsuario`.
   - Teardown com remocao limpa de todas as lojas, produtos, fotos, configs e slugs de teste no banco real.
6. Execucao e aprovacao de todos os testes via `npm run test -w @provotica/db`:
   - 16 testes em `test/lojas.test.ts` (100% aprovados).
   - 18 testes em `test/isolamento.test.ts` (100% aprovados).
   - Total de 34 testes passando com sucesso.

## Como rodar os testes
Para rodar as migrations:
```bash
npm run migrate -w @provotica/db
```

Para rodar toda a suite de testes do banco:
```bash
npm run test -w @provotica/db
```

## O que ficou pendente
- Nada pendente. Ajustes concluidos e validados.
