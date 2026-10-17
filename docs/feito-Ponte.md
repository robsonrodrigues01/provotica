# Feito Ponte (Rotas de API em apps/web/app/api)

## O que fez
1. Criou o helper de autenticacao e escopo de loja em `apps/web/lib/loja-da-sessao.ts`:
   - Funcao `lojaDaSessao()` que invoca `obterSessao()` e em seguida `lojaDoUsuario(userId)`.
   - Retorna `{ ok: true, loja, sessao, resposta: null }` quando autenticado e com loja valida.
   - Devolve resposta JSON 401 `{ erro: 'Não autenticado' }` se o usuario nao possuir sessao ativa.
   - Devolve resposta JSON 404 `{ erro: 'Loja não encontrada' }` se o usuario nao tiver loja cadastrada.

2. Criou os utilitarios de integracao de arquivos e formatacao em `apps/web/lib/produtos-api.ts`:
   - `validarEInspecionarChave(chave, lojaId, finalidade, armazenamento)`:
     - Valida pertencimento da chave a loja com `chavePertenceALoja`.
     - Inspeciona o arquivo no armazenamento conferindo sua existencia real.
     - Confere tamanho real em relacao ao limite da finalidade (`FINALIDADES_UPLOAD`).
     - Detecta a assinatura binaria (magic bytes) via `detectarTipoArquivo(primeirosBytes)` e compara com os tipos aceitos pela finalidade (JPEG, PNG, WEBP ou GLB).
     - Remove automaticamente o arquivo do armazenamento se o tamanho ou o formato falharem, retornando mensagem descritiva de erro em portugues.
   - Helpers de formatacao de respostas com adicao das URLs publicas calculadas via `armazenamento.urlPublica(chave)`:
     - `formatarProdutoDetalhes`: inclui `urlFotoFrente`, `urlFotoLado`, `urlGlb` e `fotosExtras[].url`.
     - `formatarProdutoResumo`: inclui `urlFotoFrente`.
     - `formatarConfiguracoes`: inclui `urlLogo`.

3. Implementou todas as rotas da API em `apps/web/app/api` aderentes ao Next.js 16 (`params` tratado como `Promise` assincrona):
   - `POST /api/upload/solicitar`:
     - Exige sessao e escopo de loja via `lojaDaSessao()`.
     - Valida finalidade, contentType/mime e tamanho declarado contra `FINALIDADES_UPLOAD`.
     - Rejeita finalidades inexistentes, mimes nao autorizados (como GIF) e tamanhos invalidos ou excedentes (ex.: 25 MB + 1 byte para GLB) com 422 `{ erro }`.
     - Gera chave restrita a loja com `chaveParaLoja(loja.id, finalidade, extensao)`.
     - Gera instrucoes de upload via `armazenamento.gerarUrlUpload` e devolve 200 `{ chave, upload }`.
   - `PUT /api/upload/local`:
     - Extrai o token de autorizacao via query param (`?token=`).
     - Processa o corpo da requisicao em streaming com `gravarUploadLocal(token, bodyStream)`.
     - Devolve 200 com a chave e tamanho gravados, ou 400 em caso de token invalido ou erro no stream.
   - `GET /api/arquivos/[...chave]`:
     - Le o arquivo com `lerArquivoLocal(chave)`.
     - Bloqueia tentativas de directory traversal contendo `..` ou barras invertidas com 400.
     - Bloqueia qualquer requisicao que fuja do padrao `lojas/<uuid>/...` com 400.
     - Determina o `Content-Type` pela extensao (jpeg, png, webp, glb).
     - Retorna o binario com header `Cache-Control: public, max-age=31536000, immutable`.
   - `GET /api/produtos` e `POST /api/produtos`:
     - GET lista todos os produtos da loja autenticada com suas URLs publicas de foto de frente.
     - POST valida dados com `validarProduto`. Nunca aceita `loja_id` da entrada.
     - Inspeciona cada foto, glb e foto extra enviada no armazenamento. Se qualquer arquivo falhar, apaga os arquivos enviados e retorna 422 com mapa de erros.
     - Cria produto no banco via `criarProduto(loja.id, dados)`.
     - Captura erro do trigger de limite de armacoes (`ErroLoja` com codigo `limite_do_plano`) e retorna 409 `{ codigo: 'limite_do_plano', mensagem: 'Limite do plano atingido' }`.
     - Retorna 201 com os dados do produto criado e suas URLs publicas.
   - `GET /api/produtos/[id]`, `PATCH /api/produtos/[id]` e `DELETE /api/produtos/[id]`:
     - GET busca detalhes do produto pelo id no escopo da loja, retornando 404 se pertencer a outra loja.
     - PATCH atualiza somente os campos enviados, inspeciona novos arquivos caso substituidos, apaga arquivos antigos substituidos com base em `chavesRemovidas` do banco, e retorna 200 com o produto atualizado.
     - DELETE remove o produto do banco e em seguida apaga permanentemente todos os arquivos vinculados do armazenamento atraves de `armazenamento.remover(chavesRemovidas)`.
   - `GET /api/configuracoes` e `PUT /api/configuracoes`:
     - GET devolve as configuracoes da loja autenticada com `urlLogo`.
     - PUT valida os campos com `validarConfiguracoes`, inspeciona novo logo se fornecido, salva configuracoes e apaga o logo anterior substituido atraves de `chavesRemovidas`.

4. Escreveu bateria completa de testes de rotas em `apps/web/test/produtos-api.test.ts`:
   - 17 cenarios de teste cobrindo ponta a ponta:
     1. Rejeicao de solicitacao de upload com finalidade invalida (422).
     2. Rejeicao de tamanho invalido ou negativo na solicitacao de upload (422).
     3. Recusa de GLB com tamanho declarado de 25 MB + 1 byte (422).
     4. Recusa de upload de GIF (422).
     5. Rejeicao 401 para usuario sem sessao.
     6. Upload local em streaming e leitura com `GET /api/arquivos/[...chave]` com cabeçalhos corretos.
     7. Bloqueio de path traversal com `..` em `/api/arquivos`.
     8. Recusa de chave pertencente a outra loja no cadastro de produto (422).
     9. Recusa de arquivo com extensao certa mas conteudo divergente (arquivo de texto renomeado como `.jpg`) via magic bytes com delecao do arquivo (422).
     10. Criacao de produto de ponta a ponta com fotos e modelo GLB (201).
     11. Consulta de detalhes de produto com URLs publicas calculadas (200).
     12. Listagem de produtos da loja da sessao (200).
     13. Atualizacao via PATCH com substituicao de foto e remocao da anterior do armazenamento (200).
     14. Delecao via DELETE com exclusao fisica dos arquivos do armazenamento e 404 em consultas subsequentes.
     15. Consulta de configuracoes da loja com `urlLogo` (200).
     16. Atualizacao de configuracoes da loja via PUT com nova cor e layout (200).
     17. Verificacao de estouro do limite do plano com retorno 409 `{ codigo: 'limite_do_plano', mensagem: 'Limite do plano atingido' }`.

5. Configurou o alias `@/*` no `apps/web/vitest.config.ts` e dependencia `@provotica/storage` no `apps/web/package.json`.

6. Garantiu compatibilidade em `apps/web/app/(painel)/painel/page.tsx` para evitar chamadas conflitantes de redirecionamento concorrente entre layout e pagina quando nao ha sessao.

7. Executou a suite completa de testes de `apps/web` com 100% de sucesso (38 testes passando em 3 arquivos: `middleware.test.ts`, `produtos-api.test.ts` e `fase1.e2e.test.ts`).

## Como rodar os testes
Para rodar a suite de testes das rotas da API da Fase 2:
```bash
npx vitest run test/produtos-api.test.ts
```

Para rodar todos os testes do workspace `apps/web`:
```bash
npm run test -w apps/web
```

## O que ficou pendente
Nenhum item pendente para a tarefa Ponte.
