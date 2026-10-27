# Feito por Farol

## O que foi feito

1. Verificacao da estrutura de apps/web:
   - Validada a configuracao do Next.js (App Router, TypeScript) com tres grupos de rotas: app/(marketing), app/(painel) e app/(loja).
   - Validada a integracao de estilos com o arquivo css de tokens (@provotica/themes/tokens.css) no layout raiz.
   - Validado o middleware em apps/web/middleware.ts e o resolvedor de host em apps/web/lib/host.ts.

2. Ajuste de build e compatibilidade com Next.js 16 (Turbopack):
   - Adicionada a propriedade turbopack: {} em next.config.ts para permitir execucao compativel com o motor padrao do Next.js 16.
   - Ajustadas as referencias de imports relativos com extensao .js nos pontos de entrada dos pacotes compartilhados (packages/shared, packages/db, packages/billing), permitindo a resolucao correta dos arquivos TypeScript em tempo de build e desenvolvimento.

3. Correcao da rota de loja privada (`_loja` para `loja-site`):
   - No Next.js App Router, pastas prefixadas com `_` sao consideradas pastas privadas e nao sao registradas como segmentos de rota acessiveis.
   - Renomeada a pasta `apps/web/app/(loja)/_loja` para `apps/web/app/(loja)/loja-site`.
   - Atualizado o middleware em `apps/web/middleware.ts` para reescrever as requisicoes de lojas para `/loja-site/${destino.slug}${caminhoLoja}`.
   - Atualizados os testes unitarios em `apps/web/test/middleware.test.ts` para validar o caminho `/loja-site/`.
   - Na pagina `apps/web/app/(loja)/loja-site/[slug]/page.tsx`, o import de `resolverLojaPorSlug` de `@provotica/db` passou a ser estatico no topo do arquivo (Server Component), removendo o bloco try/catch de import dinamico que mascarava eventuais falhas do banco.
   - Garantido acesso as variaveis de ambiente pelo `apps/web` via symlink `apps/web/.env.local -> ../../.env.local` (ignorado pelo `.gitignore`), permitindo conexao ao Neon via `DATABASE_URL_APP`.

4. Testes do middleware:
   - Executada a suite de testes vitest cobrindo os cenarios de host:
     - Apex e localhost direcionando para marketing.
     - Subdominios do sistema (www, app, painel) direcionando para painel.
     - Subdominios de loja (ex: otica1.localhost:3000) reescrevendo para `/loja-site/<slug>`.
     - Subdominios com rotas filhas (ex: `/produtos`) preservando caminho secundario.
     - Hosts nao reconhecidos retornando status 404.
   - Todos os 9 testes passaram com sucesso (`npm test -w apps/web`).

5. Validacao em desenvolvimento e conexao com banco real:
   - Build de producao (`npm run build -w apps/web`) concluido com sucesso, registrando a rota dinamica `/loja-site/[slug]`.
   - Servidor de desenvolvimento iniciado na porta 3000 (`npm run dev -w apps/web`).
   - Confirmacao via curl com banco de dados real:
     - `curl -H 'Host: otica1.localhost:3000' http://localhost:3000` -> Exibe `<h1>Ótica Demo Um</h1>`.
     - `curl -H 'Host: otica2.localhost:3000' http://localhost:3000` -> Exibe `<h1>Ótica Demo Dois</h1>`.
     - `curl -H 'Host: naoexiste.localhost:3000' http://localhost:3000` -> Retorna HTTP 404 (`Loja nao encontrada`).
     - `curl -H 'Host: localhost:3000' http://localhost:3000` -> Exibe pagina de marketing (`Provotica`).
     - `curl -H 'Host: painel.localhost:3000' http://localhost:3000` -> Exibe pagina do painel administrativo (`Painel Provotica`).
   - Servidor de desenvolvimento finalizado e porta 3000 liberada.

## Como rodar os testes

- Testes unitarios do middleware:
  ```bash
  npm run test -w apps/web
  ```

- Build do Next.js:
  ```bash
  npm run build -w apps/web
  ```

- Servidor de desenvolvimento:
  ```bash
  npm run dev -w apps/web
  ```

- Teste de chamadas curl com o servidor rodando:
  ```bash
  curl -i -H 'Host: otica1.localhost:3000' http://localhost:3000
  curl -i -H 'Host: otica2.localhost:3000' http://localhost:3000
  curl -i -H 'Host: naoexiste.localhost:3000' http://localhost:3000
  curl -i -H 'Host: localhost:3000' http://localhost:3000
  curl -i -H 'Host: painel.localhost:3000' http://localhost:3000
  ```

## O que ficou pendente

- Nenhum item pendente para a tarefa do Farol.
