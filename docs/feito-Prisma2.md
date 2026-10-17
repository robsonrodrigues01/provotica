# Feito: Prisma2 (CSS do Catálogo e Registro de Layouts)

## O que foi feito

1. Registro de Layouts em TypeScript (`packages/themes/src/layouts.ts` e exportação em `src/index.ts`):
   - Definida a constante `LAYOUTS_VISUAIS` contendo os 3 layouts:
     - `classico`: grade de cartoes arredondados com fundo suave na imagem, 2 colunas no celular e 3 a 4 no desktop, fiel a identidade Provotica.
     - `moderno`: imagens grandes quase sem borda, textos sobrepostos em faixa na base do cartao, titulos em Outfit, 1 coluna em telas menores que 360 px, 2 colunas a partir de 360 px, 3 no desktop e destaque forte na cor da loja.
     - `minimalista`: fundo limpo, cartoes sem borda nem sombra, apenas imagem e texto fino alinhado a esquerda, linhas finas separando, muito respiro, 2 colunas no celular e 4 no desktop.
   - Implementada a funcao `obterLayoutVisual(id)` que devolve o layout correspondente ou realiza fallback seguro para `classico` caso o id seja invalido ou nulo.
   - Implementada a funcao `corTextoSobre(corHex)` que avalia o contraste WCAG relativo entre a cor informada e as duas cores basicas de texto (`#11131B` e `#FAFAF6`), retornando a opcao com maior taxa de contraste.

2. Configuracao do Pacote (`packages/themes/package.json`):
   - Adicionadas as exportacoes publicas no campo `exports`:
     - `./catalogo-base.css` apontando para `./src/catalogo-base.css`
     - `./layouts/classico.css` apontando para `./src/layouts/classico.css`
     - `./layouts/moderno.css` apontando para `./src/layouts/moderno.css`
     - `./layouts/minimalista.css` apontando para `./src/layouts/minimalista.css`
   - Adicionada a dependencia de desenvolvimento `@provotica/shared` no workspace.

3. CSS Base do Catalogo (`packages/themes/src/catalogo-base.css`):
   - Estrutura completa, responsiva e acessivel para todas as classes do contrato descritas no briefing:
     - Raiz e cabecalho: `.cat`, `.cat-cabecalho`, `.cat-logo`, `.cat-nome`, `.cat-acoes`.
     - Frete e busca: `.cat-frete`, `.cat-frete-texto`, `.cat-frete-regiao`, `.cat-busca`, `.cat-busca-campo`.
     - Filtros e controles: `.cat-filtros`, `.cat-filtro`, `.cat-select`, `.cat-faixa`, `.cat-campo-num`, `.cat-chip`, `.cat-contagem`.
     - Grade e cartoes: `.cat-grade`, `.cat-item`, `.cat-card`, `.cat-card-midia`, `.cat-card-link`, `.cat-card-img`, `.cat-selo`, `.cat-selo-3d`, `.cat-selo-desc`, `.cat-fav`, `.cat-card-corpo`, `.cat-card-marca`, `.cat-card-nome`, `.cat-card-preco`, `.cat-preco-original`, `.cat-preco-final`, `.cat-preco-consulte`.
     - Estados e rodape: `.cat-vazio`, `.cat-rodape`.
     - Pagina do produto: `.prod`, `.prod-voltar`, `.prod-midia`, `.prod-visualizador`, `.prod-galeria`, `.prod-galeria-principal`, `.prod-galeria-miniaturas`, `.prod-miniatura`, `.prod-info`, `.prod-marca`, `.prod-nome`, `.prod-preco`, `.prod-acoes`, `.prod-descricao`, `.prod-specs`, `.prod-quero`, `.prod-quero-botao`.
   - Caracteristicas de engenharia CSS aplicadas:
     - Prevensao de vazamento horizontal (overflow-x) e estrita observancia de `min-width: 0` em itens flex e grid.
     - Quebra de palavras longas com `overflow-wrap: break-word` e `word-break: break-word`.
     - Alvos de clique com altura minima de 44 px em todos os controles, links, botoes e miniaturas.
     - Estados de foco com `:focus-visible` visivel e padronizado na cor de foco ou cor da loja.
     - Barra de acao `.prod-quero` fixada na parte inferior da tela, respeitando `env(safe-area-inset-bottom)` e aplicando padding inferior compensatorio em `.prod`.

4. Arquivos CSS de Layout:
   - `packages/themes/src/layouts/classico.css` escopado por `.cat[data-layout="classico"]`.
   - `packages/themes/src/layouts/moderno.css` escopado por `.cat[data-layout="moderno"]`.
   - `packages/themes/src/layouts/minimalista.css` escopado por `.cat[data-layout="minimalista"]`.

5. Suite de Testes Automatizados (`packages/themes/test/layouts.test.ts`):
   - Validacao de correspondencia exata entre os ids de `LAYOUTS_VISUAIS` e `LAYOUTS` de `@provotica/shared`.
   - Validacao de fallback para layout classico com ids invalidos, nulos ou indefinidos.
   - Validacao da existencia fisica dos 3 arquivos de layout e do escopo `[data-layout="<id>"]`.
   - Validacao de contraste WCAG AA (taxa >= 4.5:1) pela funcao `corTextoSobre` para 20 cores representativas.
   - Validacao automatizada via expressao regular de que todas as 53 classes do contrato estao contempladas em `catalogo-base.css`.

6. Verificacao Visual com Chrome Real (Puppeteer Core):
   - Criado script de verificacao visual em `/tmp/gerar-e-testar-visual.mjs` com páginas HTML completas utilizando fotos reais de armacoes da identidade visual.
   - Renderizados e validados os 3 layouts em resolucoes de 390 px (celular) e 1280 px (desktop).
   - Confirmado programaticamente que `scrollWidth <= clientWidth` em todos os cenarios (sem transbordamento horizontal).
   - Inspecionadas as capturas visuais para afinamento fino de legibilidade, alinhamento de filtros de preco e posicionamento de selos e botoes de favoritos.

## Como rodar os testes

Execute no terminal:

```bash
npm run test -w @provotica/themes
```

Para rodar todos os testes de pacotes compartilhados:

```bash
npm run test -w @provotica/shared
```

## O que ficou pendente

Nenhuma pendencia. Todas as entregas previstas no roteiro da tarefa foram concluidas e validadas.
