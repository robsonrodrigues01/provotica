# Feito: Previa (Escolha de Layout com Prévia nas Configurações)

## Arquivos criados e alterados
1. `apps/web/app/(painel)/painel/configuracoes/seletor-layout.tsx` (novo)
   - Componente acessível com `role="radiogroup"` e `role="radio"` para os 10 layouts visuais.
   - Navegação por teclado com setas direcionais (ArrowLeft, ArrowRight, ArrowUp, ArrowDown, Enter, Espaço), foco visível e estado via `aria-checked`.
   - Prévia viva em miniatura para cada opção renderizando 4 armações de exemplo com as mesmas classes do catálogo (.cat, .cat-grade, .cat-card, .cat-card-midia, .cat-card-corpo, etc.) e a cor e logotipo atuais do formulário da loja.
   - Escala reduzida via CSS transform calculada dinamicamente com container queries (`transform: scale(calc(100cqw / 390px))`), com `pointer-events: none` e `aria-hidden="true"`.
   - Botão "Ver em tela cheia" em cada opção que abre um diálogo nativo (`<dialog>` com trapping de foco e fechamento com Esc) simulando a largura de 390 px de um celular.
   - Importação dos 10 arquivos CSS de layout e de `catalogo-base.css` no seletor, respeitando o isolamento por seletor escopado.

2. `apps/web/app/(painel)/painel/configuracoes/seletor-layout.css` (novo)
   - Estilização completa do seletor em grade responsiva: 2 opções por linha em telas de 390 px, sem rolagem horizontal da página.
   - Alvos de toque de no mínimo 44 px nos botões e controles interativos.
   - Estilos para a moldura da prévia viva e para o modal de diálogo em tela cheia.

3. `apps/web/app/(painel)/painel/configuracoes/configuracoes-form.tsx` (alterado)
   - Substituição da grade estática anterior pelo componente `SeletorLayout`.
   - Remoção da mensagem provisória "Os layouts completos chegam na próxima etapa".
   - Preservação integral do estado `layout`, envio via PUT `/api/configuracoes` e tratamento de erros por campo.

4. `packages/themes/test/layouts10.test.ts` (novo)
   - Validação da existência e unicidade dos 10 layouts em `LAYOUTS_VISUAIS` e sua paridade com `LAYOUTS` de `@provotica/shared`.
   - Verificação das propriedades de cada layout (nome, descrição, colunas >= 1 para celular, tablet e desktop, estiloCard).
   - Teste de `obterLayoutVisual` com id válido e fallback para `classico`.
   - Validação dos exports dos 10 arquivos CSS no `package.json` de `@provotica/themes`.
   - Varredura de seletores nos 10 arquivos CSS garantindo que todos sejam estritamente prefixados por `.cat[data-layout="<id>"]`.

5. `apps/web/test/layouts.http.test.ts` (novo)
   - Teste de rejeição de layout inválido via API (`PUT /api/configuracoes`) com status de erro 400 ou 422.
   - Para cada um dos 10 layouts visuais (classico, moderno, minimalista, lista, vitrine, escuro, revista, compacto, galeria, faixa):
     - Salva a configuração via `/api/configuracoes`.
     - Confere que a página inicial pública do catálogo retorna 200 com `data-layout="<id>"`, os produtos cadastrados e preço oculto quando configurado.
     - Confere que a página do produto (`/p/[id]`) renderiza com status 200 e `data-layout="<id>"`.
     - Confere a exibição dos preços reais quando a opção de mostrar preço estiver ativada.

6. `apps/web/test/layouts.browser.test.ts` (novo)
   - Teste em navegador real Chrome headless via Puppeteer.
   - Configurações do painel em viewport mobile de 390 px:
     - Ausência de rolagem horizontal (`scrollWidth <= 390`).
     - Presença das 10 opções de rádio e 10 molduras de prévia viva.
     - Seleção de layout via rádio atualizando `aria-checked="true"`.
     - Salvamento do formulário e verificação da vitrine pública com o layout escolhido.
   - Catálogo público em 390 px:
     - Para cada um dos 10 layouts visuais, verificação de que `scrollWidth <= 390` tanto na home quanto na página do produto.

## Como rodar os testes

```bash
# Testes unitários e de validação dos 10 layouts visuais no pacote @provotica/themes
npm run test -w @provotica/themes

# Testes de integração HTTP e testes no navegador real Chrome
cd apps/web && TEST_PORT=3230 NEXT_DIST_DIR=.next-test-v npx vitest run test/layouts.http.test.ts test/layouts.browser.test.ts
```

## Resultados reais da execução dos testes
- `npm run test -w @provotica/themes`:
  - `test/layouts10.test.ts`: 5 testes aprovados.
  - `test/layouts.test.ts`: 5 testes aprovados.
  - `test/themes.test.ts`: 9 testes aprovados.
  - Total: 3 arquivos, 19 testes aprovados (100% de sucesso).
- `cd apps/web && TEST_PORT=3230 NEXT_DIST_DIR=.next-test-v npx vitest run test/layouts.http.test.ts test/layouts.browser.test.ts`:
  - `test/layouts.http.test.ts`: 11 testes aprovados (layout inválido rejeitado com erro + 10 layouts testados com catálogo e página de produto, preço oculto e visível).
  - `test/layouts.browser.test.ts`: 11 testes aprovados (painel em 390 px com 10 prévias sem rolagem horizontal, seleção e salvamento, e verificação de scrollWidth <= 390 na home e no produto para todos os 10 layouts).
  - Total: 2 arquivos, 22 testes aprovados (100% de sucesso).

## Pendências
Nenhuma pendência. Todos os testes foram executados com sucesso total.
