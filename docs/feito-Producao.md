# Tarefa Concluída: Produção (Fase 6)

## 1. O que foi feito

1. **Documentação de Produção (`docs/PRODUCAO.md`)**:
   - Elaboração de manual completo em linguagem acessível e passo a passo literal de clique para não desenvolvedores.
   - Lista exaustiva de todas as variáveis de ambiente necessárias em produção (`DATABASE_URL`, `DATABASE_URL_APP`, variáveis do Neon Auth, S3/AWS, AbacatePay, Resend, Vercel Crons e URLs base), com descrições, locais onde obter e exemplos sem expor dados reais.
   - Registro detalhado das variáveis terminantemente proibidas em produção (`BILLING_GATEWAY=simulado`, `BILLING_RELOGIO_TESTE`, `DEV_FORCAR_LOJA`, `STORAGE_DRIVER=local`), explicando a trava em código que recusa cobrança simulada sob `NODE_ENV=production`.
   - Instruções literais para criação e configuração do webhook de produção no painel do AbacatePay (URL com `webhookSecret` e seleção dos 8 eventos).
   - Documentação da rotina diária agendada na Vercel (`vercel.json`) via `CRON_SECRET`.
   - Procedimento de conferência de origens confiáveis no Neon Auth.
   - Apontamento de DNS no dia do lançamento (registros apex A, CNAME `app` e CNAME curinga `*.provotica.com.br`), detalhando as duas opções da Vercel para domínios curinga (delegação de nameservers ou registro TXT de desafio) e marcando como decisão do Robson.
   - Checklist cronológico de lançamento e checklist de reversão (rollback) com 1 clique na Vercel.
   - Instruções de teste do provador virtual e da câmera no iPhone via HTTPS em URLs de prévia da Vercel.

2. **Roteamento Curinga e Prévia Vercel (`apps/web/lib/host.ts`, `apps/web/middleware.ts`, `apps/web/test/host-curinga.test.ts`)**:
   - Garantido que `qualquerslug.provotica.com.br` vira loja e `app.provotica.com.br` vira painel.
   - Confirmado que `www.provotica.com.br` e `provotica.com.br` viram marketing, e `painel.provotica.com.br` redireciona para `app.provotica.com.br`.
   - Assegurado que palavras reservadas (`admin`, `api`, `painel`, `app`, `www`, `billing`, `loja`, etc.) nunca viram loja.
   - Implementado tratamento estrito para hosts da Vercel (`*.vercel.app`): tornam-se marketing por padrão (nunca viram loja por engano). O painel é acessível em subdomínio `app.*` ou no host configurado em `PREVIEW_HOST_PAINEL`.
   - Implementado suporte ao parâmetro de teste no iPhone `?loja=<slug>` em prévias da Vercel, ativo exclusivamente quando `PREVIEW_LOJA_PARAM=1`, `NODE_ENV=production` e `VERCEL_ENV=preview`. Em produção real (`VERCEL_ENV=production`), o parâmetro é categoricamente ignorado.
   - Cobertura completa com 15 testes puros em `apps/web/test/host-curinga.test.ts`.

3. **Cabeçalhos de Segurança em `next.config.ts`**:
   - Adicionada a função assíncrona `headers()` preservando integralmente todas as configurações pré-existentes.
   - Implementados: `Strict-Transport-Security` (`max-age=63072000; includeSubDomains`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: SAMEORIGIN`, `Permissions-Policy: camera=(self), microphone=(), geolocation=()`, `Cross-Origin-Opener-Policy: same-origin`.
   - Adicionado `Content-Security-Policy-Report-Only` cobrindo `@google/model-viewer`, MediaPipe WASM (`'wasm-unsafe-eval'`), workers, blobs, dados e conexões necessárias.

4. **Páginas de Erro e 404 no Tom da Marca**:
   - `apps/web/app/not-found.tsx`: 404 global com título "Página não encontrada", mensagem acolhedora, botão "Voltar para o início", foco visível e contraste AA.
   - `apps/web/app/(loja)/loja-site/not-found.tsx` e `[slug]/not-found.tsx`: 404 do catálogo com a frase literal "Esta loja não existe ou mudou de endereço.", sem expor detalhes internos.
   - `apps/web/app/error.tsx`: 500 global com "Algo deu errado do nosso lado" e botão "Tentar de novo", sem expor stack trace.
   - `apps/web/app/global-error.tsx`: boundary de nível raiz com tags `<html>` e `<body>`, título "Algo deu errado do nosso lado" e botão "Tentar de novo".
   - `apps/web/app/(painel)/error.tsx`: boundary do painel com "Algo deu errado do nosso lado", botão "Tentar de novo" e atalho para o painel.
   - Todos os layouts testados em largura de 390 px, sem rolagem horizontal, sem emojis e sem travessões longos.

5. **Identidade Visual, Ícones e Metadados**:
   - Ícone de aplicativo em `apps/web/app/icon.tsx` respondendo com imagem 200 via `ImageResponse`.
   - Ícone Apple Touch em `apps/web/app/apple-icon.png` (180x180 px copiado da identidade oficial).
   - Favicon tradicional em `apps/web/public/favicon.ico`.
   - Script gerador de Open Graph em `tools/gerar-og.mjs` utilizando Puppeteer Core e Google Chrome real, produzindo `apps/web/public/og.png` em 1200x630 px com as cores oficiais Cobalto `#002BFD`, Lima `#E5FF00` e Papel `#FAFAF6`.
   - Metadados completos no `apps/web/app/layout.tsx` (`metadataBase`, `title.template`, `description`, `openGraph`, `twitter`, `themeColor`, `robots`).
   - Rotas de SEO `apps/web/app/robots.ts` (bloqueando `/painel` e `/api`) e `apps/web/app/sitemap.ts` (landing e páginas legais).

6. **Testes HTTP de Produção (`apps/web/test/producao.http.test.ts`)**:
   - Validação dos cabeçalhos de segurança na landing, no painel (`app.localhost`) e no catálogo de loja.
   - Verificação de `Permissions-Policy` contendo `camera=(self)`.
   - Verificação de `/robots.txt` bloqueando `/painel` e `/api`.
   - Verificação de rota inexistente retornando status 404 sem vazamento de pilha.
   - Verificação de `/icon` respondendo status 200 com imagem.

---

## 2. Arquivos Criados ou Alterados

- `docs/PRODUCAO.md` (criado)
- `apps/web/lib/host.ts` (alterado)
- `apps/web/middleware.ts` (alterado)
- `apps/web/next.config.ts` (alterado apenas com `headers()`)
- `apps/web/app/layout.tsx` (alterado)
- `apps/web/app/not-found.tsx` (alterado)
- `apps/web/app/(loja)/loja-site/not-found.tsx` (alterado)
- `apps/web/app/(loja)/loja-site/[slug]/not-found.tsx` (alterado)
- `apps/web/app/error.tsx` (criado)
- `apps/web/app/global-error.tsx` (criado)
- `apps/web/app/(painel)/error.tsx` (criado)
- `apps/web/app/icon.tsx` (criado)
- `apps/web/app/apple-icon.png` (criado)
- `apps/web/public/favicon.ico` (criado)
- `apps/web/public/icon.png` (criado)
- `apps/web/public/og.png` (criado)
- `apps/web/app/robots.ts` (criado)
- `apps/web/app/sitemap.ts` (criado)
- `tools/gerar-og.mjs` (criado)
- `apps/web/test/host-curinga.test.ts` (criado)
- `apps/web/test/producao.http.test.ts` (criado)
- `docs/feito-Producao.md` (criado)

---

## 3. Como Rodar os Testes

Os testes da suíte de produção devem ser executados na porta 3240 e diretório de build `.next-test-r`:

```bash
cd apps/web && TEST_PORT=3240 NEXT_DIST_DIR=.next-test-r npx vitest run test/host-curinga.test.ts test/producao.http.test.ts test/middleware.test.ts
```

Resultado verificado:
- `test/host-curinga.test.ts`: 15 testes aprovados.
- `test/producao.http.test.ts`: 6 testes aprovados.
- `test/middleware.test.ts`: 14 testes aprovados.
- Total: 35 testes aprovados sem falhas.

---

## 4. Pendências Honestas

1. **Decisão sobre Nameservers vs Registro TXT na Vercel**:
   O Robson precisa definir no dia do lançamento se delega os nameservers do domínio `provotica.com.br` para a Vercel (Opção A) ou se insere o registro TXT de desafio de verificação mantendo o DNS no provedor atual (Opção B), conforme documentado na seção 5 de `docs/PRODUCAO.md`.

2. **Ativação da chave de produção do AbacatePay**:
   A chave de produção `abc_prod_...` só deve ser gerada e cadastrada no dia do lançamento oficial, mantendo até lá o ambiente de homologação.

3. **Promoção de CSP Report-Only para Bloqueio**:
   A política CSP foi configurada como `Content-Security-Policy-Report-Only` para prevenir quebras com bibliotecas dinâmicas de 3D. A alteração para bloqueio rígido deve ser avaliada após acompanhamento dos primeiros dias de tráfego real.
