# Feito Silo (@provotica/storage)

## O que fez
1. Criou o pacote `packages/storage` com a estrutura completa exigida:
   - `package.json` com nome `@provotica/storage`, `"type": "module"`, `"main"` e `"types"` apontando para `./src/index.ts`, script de teste com vitest, dependencias `@aws-sdk/client-s3` e `@aws-sdk/s3-request-presigner`, e devDependencies `vitest` e `typescript`.
   - `tsconfig.json` alinhado aos outros pacotes do monorepo.
   - `src/tipos.ts` definindo a interface `Armazenamento` (`gerarUrlUpload`, `inspecionar`, `remover`, `urlPublica`), alem dos tipos `ParametrosGerarUrlUpload`, `SolicitacaoUpload`, `ResultadoUrlUpload` e `ResultadoInspecao`.
   - `src/env.ts` com helper `carregarEnvLocal` para carregar `.env.local` da raiz caso as variaveis nao estejam definidas.
   - `src/chaves.ts` com as funcoes:
     - `chaveParaLoja(lojaId, finalidade, extensao)`: gera chaves no formato `lojas/<loja_id>/<finalidade>/<uuid>.<ext>`.
     - `chavePertenceALoja(chave, lojaId)`: valida pertencimento a loja e rejeita chaves vazias, navegacao relativa com `..`, barras duplas `//`, barras invertidas `\` ou lojas divergentes.
   - `src/local.ts` implementando o driver local:
     - Gravacao de arquivos no diretorio local (padrao `<raiz>/.storage-local`, configuravel via `STORAGE_LOCAL_DIR`).
     - Seguranca de caminhos com `caminhoParaChave`, impedindo qualquer acesso fora da pasta base.
     - Tokens de autorizacao de upload assinados com HMAC-SHA256 (`STORAGE_SIGNING_SECRET`) contendo chave, contentType, tamanho e expiracao de 10 minutos.
     - `verificarTokenUpload(token)` com verificacao de assinatura em tempo constante (`timingSafeEqual`), validacao de expiracao e conferencia de caminho seguro.
     - `gravarUploadLocal(token, stream)` com suporte a streams web, streams Node.js e buffers, recusando uploads caso a quantidade de bytes recebida seja diferente do tamanho declarado no token, gravando arquivo temporario antes da renomeacao atomica e persistindo arquivo auxiliar de metadados `.meta.json`.
     - `lerArquivoLocal(chave)` que retorna o conteudo e metadados, devolvendo `null` se o arquivo nao for encontrado.
     - `inspecionarLocal(chave)` que devolve o tamanho real do arquivo e os primeiros 16 bytes em `Uint8Array`, devolvendo `null` para chave inexistente.
     - `removerLocal(chaves)` que apaga com seguranca os arquivos e seus metadados.
     - `urlPublicaLocal(chave)` que monta a URL publica via `STORAGE_PUBLIC_BASE_URL` ou base padrao `http://app.localhost:3000/api/arquivos`.
   - `src/s3.ts` implementando o driver S3 para Neon Object Storage:
     - Cliente S3 com `forcePathStyle: true` e `requestChecksumCalculation: "WHEN_REQUIRED"`.
     - `gerarUrlUpload` gerando URL pre-assinada para `PutObjectCommand` com `ContentType` e `ContentLength` assinados e validade de 600 segundos (10 minutos).
     - `inspecionar` executando `HeadObjectCommand` e `GetObjectCommand` com intervalo de bytes `bytes=0-15`.
     - `remover` executando `DeleteObjectsCommand`.
     - `urlPublica` retornando `${AWS_ENDPOINT_URL_S3}/${STORAGE_BUCKET}/${chave}`.
   - `src/index.ts` exportando todas as funcoes e tipos, alem de `temVariaveisS3` e a fabrica `criarArmazenamento`, que seleciona o driver `s3` apenas se todas as variaveis `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION` e `STORAGE_BUCKET` existirem, caindo para `local` caso contrario.
2. Implementou bateria completa de testes unitarios em `packages/storage/test/` sem dependencia de rede:
   - `test/chaves.test.ts`: formato da chave, prefixo da loja, rejeicao de chaves vazias, `..`, `//`, `\` e lojas divergentes.
   - `test/local.test.ts`: geracao de token, gravacao com tamanho exato, recusa de tamanho divergente (a mais ou a menos), recusa de token adulterado, recusa de token vencido, recusa de chave fora de `.storage-local`, inspecao com devolucao de tamanho e primeiros 16 bytes, remocao com delecao real do arquivo, inspecao de chave inexistente retornando `null` e construcao de URL publica.
   - `test/s3.test.ts`: assinatura com credenciais simuladas e endpoint `https://exemplo.storage.neon.test`, confirmando presenca de `X-Amz-Signature`, `X-Amz-Expires=600`, host do endpoint preservado, `forcePathStyle` com bucket no caminho e `urlPublica` correta.
   - `test/fabrica.test.ts`: selecao automatica do driver (`s3` apenas quando todas as 5 variaveis estao presentes, `local` caso falte qualquer uma) e selecao manual explicita.
3. Executou a suite de testes do pacote com sucesso total (24 testes passando).
4. Nao realizou git commit nem git push.

## Como rodar os testes
Para rodar todos os testes do pacote `@provotica/storage`:
```bash
npm run test -w @provotica/storage
```

## O que ficou pendente
Nenhum item pendente para a tarefa Silo.
