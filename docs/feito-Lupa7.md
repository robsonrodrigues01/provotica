# Feito Lupa7: Passada Final de Qualidade, Acessibilidade e Isolamento Multitenant (Fase 6)

## O que fez
1. Leu integralmente `docs/BRIEFING.md`, `docs/BRIEFING-F6.md`, `docs/tarefas-f6/Lupa7.md` e os arquivos de teste de referência (`billing.browser.test.ts`, `catalogo.browser.test.ts`).
2. Criou e executou `apps/web/test/final.vazamento.http.test.ts` (15 testes):
   - Criação automatizada de duas lojas completas (Loja A e Loja B) com donos, e-mails, telefones e produtos distintos no banco Neon PostgreSQL, com liberação de faturamento e uma delas configurada com preço oculto.
   - Auditoria de todas as respostas públicas: Home do catálogo (`GET /`), página de produto (`GET /p/:id`), `/api/catalogo`, `/api/eventos` e páginas institucionais legais (`/termos`, `/privacidade`, `/reembolso`).
   - Confirmação de que nenhuma resposta pública contém o e-mail do lojista, chaves restritas (`loja_id`, `lojaId`, `dono_user_id`, `donoUserId`, `email`, `senha`, `gateway`, `assinatura`) nem qualquer dado da Loja B.
   - Confirmação de que catálogo com preço oculto não vaza valor numérico nem centavos em nenhuma rota pública.
   - Auditoria de todas as rotas autenticadas do painel administrativo de A (`GET /api/produtos`, `/api/configuracoes`, `/api/billing/estado`, `/api/billing/extrato`, `/api/indicadores`, `/api/endereco` e HTML das telas do painel), confirmando isolamento total de dados contra a Loja B.
   - Testes adversariais de violação de fronteira: requisição autenticada do lojista A para produto de B retorna 404; envio de evento com host de A e produtoId de B é descartado sem pontuar em nenhuma das lojas; agregador de métricas em `/api/indicadores` não mistura armações de outras lojas.
   - **Resultado: 15/15 testes APROVADOS (100%)**.
3. Criou e executou `apps/web/test/final.a11y.browser.test.ts` (23 testes):
   - Execução com Google Chrome real (Puppeteer-core) em viewport mobile de 390x844px (`isMobile: true`, touch ativado), utilizando cookies de autenticação e banco de dados real.
   - Auditoria das 13 telas centrais: `/painel` (produtos), `/painel/indicadores`, `/painel/configuracoes`, `/painel/plano-e-cobranca`, `/painel/endereco`, `/cadastro`, landing page (`/`, localhost), `/termos`, `/privacidade`, `/reembolso`, catálogo home e produto (`<slug>.localhost`), página 404 de loja inexistente.
   - Auditoria das 10 variações visuais de layout do catálogo público (`classico`, `moderno`, `minimalista`, `lista`, `vitrine`, `escuro`, `revista`, `compacto`, `galeria`, `faixa`), alternadas dinamicamente via `POST /api/configuracoes`.
   - Ajustou a suíte para reconhecer contenção legítima de overflow por ancestral (`overflow: hidden` / `overflow-x: auto`), desconsiderar o overlay de desenvolvimento (`nextjs-portal`), reconhecer indicador visual de foco via `:focus-within` em grupos de formulário e registrar captura de tela em `docs/prints-f6/404-foco-390.png`.
   - **Resultado: 23/23 testes APROVADOS (100%)**.
4. Elaborou `docs/passada-final-f6.md`:
   - Matriz final real com status PASS em todas as 23 telas e variações avaliadas nos 7 critérios de qualidade.
   - Histórico consolidado das correções aplicadas e confirmação de evidência visual.

## Como rodar os testes
Dentro do diretório `apps/web`:

1. Para a suíte de vazamento e isolamento multitenant (HTTP):
```bash
TEST_PORT=3260 NEXT_DIST_DIR=.next-test-t npx vitest run test/final.vazamento.http.test.ts
```

2. Para a suíte de acessibilidade e responsividade mobile 390px (Browser):
```bash
TEST_PORT=3260 NEXT_DIST_DIR=.next-test-t npx vitest run test/final.a11y.browser.test.ts
```

## Status Final
- `final.vazamento.http.test.ts`: **15/15 testes APROVADOS (100%)**.
- `final.a11y.browser.test.ts`: **23/23 testes APROVADOS (100%)**.
- Todas as 23 telas e variações de layout do catálogo passam em todos os critérios de acessibilidade, responsividade, foco, contraste e alvos de toque.
