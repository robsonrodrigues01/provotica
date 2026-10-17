# Feito: Vitrine3 (Catálogo Público da Ótica)

## O que foi feito

1. Biblioteca de Favoritos e Sincronizacao (`apps/web/lib/favoritos.ts`):
   - Criado o hook `useFavoritos(slug)` baseado em `localStorage` na chave `provotica:favoritos:<slug>`.
   - Implementado tratamento defensivo com `try/catch` para operacao segura em renderizacao no servidor (SSR).
   - Implementada sincronizacao entre abas do navegador via evento global `storage` e sincronizacao entre componentes na mesma aba via evento customizado.
   - Fornecidas funcoes `ehFavorito`, `alternarFavorito`, `adicionarFavorito` e `removerFavorito`.

2. Componentes Compartilhados do Catálogo (`apps/web/app/(loja)/loja-site/components/`):
   - `botao-favorito.tsx`: botao acessivel com classe `.cat-fav`, atributo `aria-pressed`, icone de coracao dinamico (preenchido quando favoritado) e alvo de toque de no minimo 44 px.
   - `botao-compartilhar.tsx`: botao de compartilhamento que prioriza `navigator.share` e utiliza `navigator.clipboard` como fallback, exibindo aviso 'Link copiado' em elemento com `role="status"` e `aria-live="polite"`.
   - `preco-produto.tsx`: componente que formata precos de acordo com o contrato, tratando precos ocultos com 'Consulte no WhatsApp' (`.cat-preco-consulte`), precos com desconto exibindo preco original riscado (`.cat-preco-original`), preco final (`.cat-preco-final`) e selo de desconto (`.cat-selo.cat-selo-desc`).
   - `selo-3d.tsx`: selo visual acessivel com classes `.cat-selo.cat-selo-3d` indicando disponibilidade de modelo 3D.
   - `index.ts`: exportacoes centralizadas de todos os componentes da pasta.

3. Carregamento de Dados Publicos (`apps/web/lib/catalogo-publico.ts` e `catalogo-filtros.ts`):
   - `carregarCatalogo(slug)` envelopado com `cache()` do React para compartilhamento eficiente entre layout e pagina na mesma requisicao.
   - Integracao com `obterCatalogoPorSlug` de `@provotica/db` e resolucao de URLs publicas via `criarArmazenamento().urlPublica(...)` para foto de frente, foto de lado, modelo GLB, fotos extras e logotipo.
   - Exportacao e reaproveitamento de funcoes de filtro, normalizacao e formatacao de rotulos de preco via `@provotica/shared`.

4. Layout do Catálogo (`apps/web/app/(loja)/loja-site/[slug]/layout.tsx`):
   - Importacao do CSS base (`@provotica/themes/catalogo-base.css`) e dos tres layouts visuais (`classico.css`, `moderno.css`, `minimalista.css`).
   - Renderizacao do container raiz `<div className="cat" data-layout="..." style="--loja-cor: ...; --loja-cor-texto: ...">` aplicando layout visual e cores calculadas com contraste WCAG AA (`corTextoSobre`).
   - Cabecalho `.cat-cabecalho` exibindo o logotipo da otica (quando cadastrado) ou o nome em tipografia Outfit, com link para a raiz da loja.
   - Faixa de frete `.cat-frete` condicional, exibida apenas quando o frete esta ativo, contendo `.cat-frete-texto` e `.cat-frete-regiao`.
   - Rodape `.cat-rodape` discreto com o texto contratual 'Catálogo digital por Provótica'.
   - `generateMetadata` configurando titulo, descricao e Open Graph (og:title, og:description, og:image).
   - Invocacao de `notFound()` quando o slug nao resolve loja valida.

5. Pagina e Interatividade do Catálogo (`page.tsx` e `catalogo-cliente.tsx`):
   - `page.tsx`: componente de servidor que carrega o catalogo via `carregarCatalogo(slug)` e trata o estado de catalogo vazio exibindo o bloco `.cat-vazio` com o texto exato 'Esta ótica ainda não publicou armações.'.
   - `catalogo-cliente.tsx`: busca textual reativa (`.cat-busca-campo`) filtrando marca e modelo em tempo real sem diferenciar maiusculas e acentos.
   - Filtros dinâmicos com seletores `.cat-select` para tipo, publico e marca, agregados com contagem de itens.
   - Filtro de faixa de preco (`.cat-faixa` com dois `.cat-campo-num`) exibido apenas quando a loja opta por mostrar preco e ha precos validos cadastrados.
   - Chip de filtro rapido 'Favoritos' com `aria-pressed` para exibir apenas os produtos favoritados pelo usuario no aparelho.
   - Sincronizacao bidirecional do estado de filtros na URL via `history.replaceState` (?q=&tipo=&publico=&marca=&min=&max=) e leitura na carga inicial via `queryParaFiltros`.
   - Contagem reativa de armacoes exibidas (`.cat-contagem`, ex: '3 armações', '1 armação').
   - Grade `.cat-grade` com cards `.cat-card` contendo imagem com `loading="lazy"`, proporcao 4:3 para evitar saltos visuais, selos 3D e desconto, botao de favorito e links relativos `/p/<id>`.
   - Estado vazio de busca (`.cat-vazio`) com o texto 'Nenhuma armação encontrada' e botao para limpar filtros.

6. Pagina de Nao Encontrado (`not-found.tsx`):
   - Implementada em `apps/web/app/(loja)/loja-site/[slug]/not-found.tsx` e `apps/web/app/(loja)/loja-site/not-found.tsx`.
   - Retorna status 404 e exibe com clareza o texto exato 'Loja não encontrada', sem cookies e sem exigir autenticacao.

## Como rodar a validacao

1. Verificacao visual com Chrome headless (puppeteer-core):
   - O script de validacao testa tanto em 390 px (mobile) quanto em 1280 px (desktop), conferindo largura, interatividade e layout:
   ```bash
   node /Users/robsoncoffy/.gemini/antigravity-cli/brain/5fc45f93-c49a-4e64-8c5d-4d06d8abf5f9/scratch/test-vitrine3.mjs
   ```

2. Testes de requisicao HTTP:
   ```bash
   curl -i -H "Host: otica-demo.localhost:3000" http://localhost:3000/
   curl -i -H "Host: inexistente12345.localhost:3000" http://localhost:3000/
   ```

## O que ficou pendente

Nenhum item pendente para a tarefa Vitrine3. Todos os requisitos, contratos de classes, responsividade mobile-first e acessibilidade foram implementados e validados.
