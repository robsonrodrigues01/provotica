# Feito: Layouts A (lista, vitrine, escuro, revista)

## O que foi feito
Implementacao visual completa dos quatro layouts atribuidos ao agente LayoutsA em packages/themes/src/layouts/:

1. lista (packages/themes/src/layouts/lista.css):
   - Grade em 1 coluna no celular e 2 colunas no desktop (min-width: 1024px).
   - Cartoes em formato horizontal com linhas separadas.
   - Foto da armacao a esquerda fixada em 112 px com proporcao 4:3 para manter foco total na armacao.
   - Posicionamento estrategico do botao de favorito na extremidade direita do cartao com area de toque minima de 44 px.
   - Informacoes de marca, nome e preco organizadas a direita sem sobreposicao.

2. vitrine (packages/themes/src/layouts/vitrine.css):
   - O primeiro cartao do catalogo ocupa a largura total (grid-column: 1 / -1) com fotografia em destaque 16:9 e tipografia marcante.
   - Demais produtos organizados em grade equilibrada com 2 colunas no celular, 3 no tablet e 4 no desktop.
   - Hierarquia visual clara com estilizacao completa de selos, chips e botoes com alvo de toque de 44 px.

3. escuro (packages/themes/src/layouts/escuro.css):
   - Fundo escuro em #0E1017, cartoes e paineis em #181B25, texto principal em #F2F3F7, textos secundarios em #9CA3AF e bordas em #2A2E3B.
   - Area de midia dos produtos com fundo #12141D e contraste refinado.
   - Tratamento de contraste para a cor principal da loja via color-mix: como a funcao de ajuste em packages/themes/src/index.ts ajusta cor contra fundo unico, no layout escuro foi calculada a variavel CSS --loja-cor-clara via color-mix(in srgb, var(--loja-cor, #002BFD) 45%, #FFFFFF 55%) para garantir contraste WCAG AA superior a 4.5:1 em textos, bordas, botoes de busca e seletores mesmo quando a loja escolhe uma cor escura.
   - Botoes com background na cor da loja e borda na cor clareada para garantir distincao de 3:1 de contraste nao textual.
   - Foco com anel visivel de 2 px e afastamento.

4. revista (packages/themes/src/layouts/revista.css):
   - Tipografia editorial com titulos em serifa do sistema (Georgia, 'Times New Roman', serif).
   - Cartoes altos com proporcao vertical de 3:4 na midia e enquadramento limpo da armacao.
   - Grade com 2 colunas no celular e 3 no desktop.
   - Rotulos de marca, contagem e legendas em caixa-alta pequena com espacamento entre letras generoso (letter-spacing de 0.12em a 0.15em).
   - Linhas finas de separacao de 1 px mantendo estilo editorial sofisticado.

5. Criterios de qualidade atendidos em todos os layouts:
   - Celular de 390 px: scrollWidth do documento <= 390 px na home e na pagina de produto, sem rolagem horizontal.
   - Alvos de toque minimos de 44 px em botoes, chips e seletores (e 48 px na barra Quero este).
   - Suporte completo a prefers-reduced-motion desativando animacoes para usuarios com sensibilidade.
   - Foco visivel acessivel (outline 2px com offset).

6. Capturas de tela geradas e anexadas em docs/prints-f6/:
   - docs/prints-f6/lista-390.png
   - docs/prints-f6/lista-1280.png
   - docs/prints-f6/vitrine-390.png
   - docs/prints-f6/vitrine-1280.png
   - docs/prints-f6/escuro-390.png
   - docs/prints-f6/escuro-1280.png
   - docs/prints-f6/revista-390.png
   - docs/prints-f6/revista-1280.png

## Como testar

1. Testes unitarios do pacote themes:
   npm test -w @provotica/themes

2. Validacao visual e medicao de scrollWidth no navegador real via script:
   node .orq/capturar-layouts-a.mjs
   O script altera o layout da loja demo-a usando a ferramenta oficial (node tools/demo-layout.mjs demo-a <layout>), acessa http://demo-a.localhost:3000/, valida que document.documentElement.scrollWidth <= 390 px tanto na home quanto na pagina de produto em 390 px, e salva os prints em docs/prints-f6/.

3. Alternancia manual de layout da loja demo:
   node tools/demo-layout.mjs demo-a lista
   node tools/demo-layout.mjs demo-a vitrine
   node tools/demo-layout.mjs demo-a escuro
   node tools/demo-layout.mjs demo-a revista
   Abrir http://demo-a.localhost:3000/ no navegador.

## Pendencias
Nenhuma. Todos os requisitos dos 4 layouts foram implementados, testados no Chrome real e validados sem rolagem horizontal e com conformidade de contraste.
