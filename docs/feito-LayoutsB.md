# Feito: Layouts B (compacto, galeria e faixa)

## O que foi feito

Foram implementados os 3 layouts visuais do catálogo atribuídos à tarefa: `compacto`, `galeria` e `faixa`. Todos os seletores em cada arquivo são estritamente prefixados por `.cat[data-layout="<id>"]`.

### 1. Layout Compacto (`packages/themes/src/layouts/compacto.css`)
- Grade responsiva densa com 2 colunas em 390 px (gap de 8 px), 4 colunas em tablet (min-width: 768px, gap 12 px) e 5 colunas em desktop (min-width: 1024px, gap 12 px).
- Cartões compactos com padding reduzido (6 px) e cantos de 8 px.
- Tipografia base de 0.8125rem no corpo do cartão.
- Nome do produto e preço limitados a no máximo 2 linhas com ellipsis (`-webkit-line-clamp: 2`).
- Selos (3D e desconto) em escala reduzida proporcional ao cartão compacto.
- Botão de favorito reduzido visualmente (28 px x 28 px), com área de toque efetiva ampliada para 44 px x 44 px através de pseudo-elemento `::before`.
- Preservação dos botões de ação e favoritos com alvos de toque mínimos de 44 px na página do produto.
- Estilização completa de cabeçalho, faixa de frete, busca, filtros rápidos, painel expansível de filtros, contagem, estado vazio, rodapé e especificações do produto.

### 2. Layout Galeria (`packages/themes/src/layouts/galeria.css`)
- Foco visual nas fotos: cartões sem borda e sem sombra de caixa, com fundo transparente.
- Ritmo de grade irregular sem JavaScript: proporção da imagem alternando entre `aspect-ratio: 4 / 5` e `aspect-ratio: 1 / 1` com pseudo-classes `:nth-child(odd)` e `:nth-child(even)`.
- Preenchimento total da mídia fotográfica nos containers de aspect-ratio via `object-fit: cover` e `height: 100% !important`.
- Textos discretos e elegantes posicionados abaixo da foto.
- Grade em 2 colunas no celular (390 px), 3 colunas em tablet e 4 colunas em desktop.
- Estilização completa de cabeçalho, busca, chips arredondados, filtros, estado vazio, rodapé e página do produto com visual limpo e refinado.

### 3. Layout Faixa (`packages/themes/src/layouts/faixa.css`)
- No celular (telas até 767 px): a grade de produtos se transforma em uma faixa horizontal com rolagem independente do próprio container (`display: flex; overflow-x: auto; scroll-snap-type: x mandatory`).
- Cartões com largura de 72vw e largura máxima de 280 px, garantindo que o cartão seguinte apareça visivelmente cortado na borda direita como indicação de continuidade.
- Contenção estrita de largura: somente o container da grade rola horizontalmente; a página inteira mantém `scrollWidth <= 390` em 390 px.
- Suporte a navegação por teclado com `scroll-padding: 0 16px`.
- No tablet e desktop: transição suave para grade tradicional de 3 e 4 colunas.
- Estilização completa de cabeçalho, busca, chips, filtros, cartão, rodapé e página do produto.

### Requisitos comuns atendidos em todos os layouts
- Celular de 390 px sem rolagem horizontal da página (`document.documentElement.scrollWidth <= 390`).
- Foco por teclado visível em todos os elementos focáveis com outline de 2 px e offset de 2 px.
- Alvos de toque com tamanho mínimo de 44 px x 44 px.
- Contraste em conformidade com WCAG AA utilizando as variáveis CSS da loja (`--loja-cor` e `--loja-cor-texto`).
- Respeito à preferência do usuário por redução de movimento (`prefers-reduced-motion: reduce`).
- Imagens com aspect-ratio definido para evitar quebra de layout durante o carregamento.

---

## Como rodar os testes

```bash
# 1. Testes unitários e validação de seletores escopados de @provotica/themes
npm test -w @provotica/themes

# 2. Teste automatizado com Chrome real (Puppeteer) gerando prints e validando scrollWidth <= 390
node /Users/robsoncoffy/.gemini/antigravity-cli/brain/3eb55054-eb04-4741-9765-a00292ebad84/scratch/tirar-prints.mjs
```

---

## Resultados das validações

### 1. Testes de seletores e integridade (`@provotica/themes`)
- 3 arquivos de teste executados (`themes.test.ts`, `layouts10.test.ts`, `layouts.test.ts`).
- 19 testes aprovados (100% de sucesso).
- Validação automática de que cada seletor CSS nos arquivos implementados é prefixado pelo escopo correto.

### 2. Validação no Chrome real (Puppeteer)
Loja de demonstração utilizada: `demo-b` (http://demo-b.localhost:3000).

Medições de `scrollWidth` em viewport de 390 px:
- Layout Compacto:
  - Home: 390 px (OK, <= 390)
  - Produto: 390 px (OK, <= 390)
- Layout Galeria:
  - Home: 390 px (OK, <= 390)
  - Produto: 390 px (OK, <= 390)
- Layout Faixa:
  - Home: 390 px (OK, <= 390)
  - Produto: 390 px (OK, <= 390)

Capturas de tela geradas em `docs/prints-f6/`:
- `docs/prints-f6/compacto-390.png`
- `docs/prints-f6/compacto-1280.png`
- `docs/prints-f6/galeria-390.png`
- `docs/prints-f6/galeria-1280.png`
- `docs/prints-f6/faixa-390.png`
- `docs/prints-f6/faixa-1280.png`

---

## Pendências
Nenhuma pendência técnica. Todos os requisitos da tarefa foram concluídos e validados no navegador real.
