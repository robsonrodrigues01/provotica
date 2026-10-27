# Feito Vitrine (apps/web)

## O que fez
1. Configurou as fontes oficiais self-hosted da Provotica:
   - Copiou os arquivos de fontes de `identity/assets/fonts/` para `apps/web/public/fonts/`:
     - Outfit-Bold.ttf (Outfit 700 para titulos)
     - InstrumentSans-Regular.ttf, InstrumentSans-Bold.ttf, InstrumentSans-BoldItalic.ttf (Instrument Sans 400, 700 para interface)
     - DMMono-Regular.ttf (DM Mono 400 para numeros e dados tecnicos)
   - Declarou os `@font-face` com `font-display: swap` e `font-synthesis: none`.

2. Criou o CSS global unificado em `apps/web/app/globals.css`:
   - Importado em `apps/web/app/layout.tsx` logo apos `@provotica/themes/tokens.css`.
   - Definiu `body` com `background-color: var(--background)`, `color: var(--text)` e tipografia base Instrument Sans.
   - Titulos `h1` e `h2` com Outfit 700 e cores semanticas dos tokens.
   - Campos de formulario com altura minima de 44px, borda `var(--control-border)` e anel de foco acessivel nos tokens `var(--focus)`.
   - Botoes primarios com `var(--action)` e `var(--on-action)`, alem de variacoes secundarias com borda.
   - Mensagens de feedback e alertas com contraste WCAG AA conforme `identity/colors.md` (sucesso com #176843 sobre #E8F5EE, erro com #B42338 sobre #FDECEF, aviso com #855600 sobre #FFF4DC).
   - Estrutura responsiva mobile primeiro (430px) com largura maxima centrada em ~560px para formularios.

3. Corrigiu os planos em `/cadastro`:
   - Adicionou dependencia `@provotica/billing` em `apps/web/package.json`.
   - Importou `PLANOS` de `@provotica/billing`, renderizando os 4 planos reais (Essencial R$ 199, Profissional R$ 299, Rede R$ 499, Ilimitado R$ 799).
   - Formatou precos em reais via `Intl.NumberFormat`.
   - Derivou os textos de limites de armacoes, creditos mensais e quantidade de lojas dinamicamente a partir dos dados do pacote, sem textos fixos no componente.
   - Organizou os cartoes de planos em grade de 1 coluna em telas menores e 2 colunas no desktop.

4. Corrigiu o campo de endereco com o sufixo `.provotica.com.br`:
   - Implementou `.input-group` flexivel com `min-width: 0`, `overflow: hidden` e largura 100%.
   - Input interno com `flex: 1 1 0%` e `min-width: 0`, e sufixo com `flex: 0 1 auto`, `text-overflow: ellipsis`.
   - Garantiu que o texto `.provotica.com.br` fique 100% contido dentro do cartao em telas estreitas (430px ou menos) e em desktop, tanto em `/cadastro` quanto em `/painel/endereco`.

5. Padronizou e corrigiu o visual de todas as telas:
   - `/cadastro`: layout em cartoes limpos, campos acessiveis, feedback de slug em tempo real com contraste AA, selecao de planos e botao primario.
   - `/entrar`: formulario centralizado, cartao elevado, botoes e links nos tokens do tema.
   - `/painel`: cabecalho com saudacao e botao Sair, exibicao dos dados da loja, link de catalogo e plano ativo.
   - `/painel/endereco`: aviso em destaque sobre desativacao imediata e bloqueio de 30 dias, formulario de troca com checkbox obrigatorio e confirmacao.
   - Vitrine da loja (`slug.localhost:3000`): layout de catalogo digital exibindo o nome cadastrado da otica e estrutura de vitrine.
   - Home de marketing (`/`): apresentacao da plataforma com cartoes informativos e botoes de acesso.
   - Paginas 404 (`not-found.tsx` raiz e de loja): mensagens centradas com cartoes estilizados e botoes de retorno.

6. Verificacao visual e funcional com Maestri Portal:
   - Criou portal para `http://app.localhost:3000/cadastro` com tamanho 430x900.
   - Capturou e inspecionou screenshots comprovando a renderizacao das fontes oficiais, o alinhamento correto dos cartoes e o sufixo de endereco sem transbordamento.
   - Redimensionou para 1280x800 e comprovou a grade de planos em 2 colunas e formulario centralizado.
   - Avaliou o tema escuro (`dataset.theme='dark'`) e o tema claro (`dataset.theme='light'`), comprovando a correcao dos contrastes em ambos os modos.
   - Realizou cadastro real de teste com e-mail `@example.com` atraves do portal, navegou para `/painel`, `/painel/endereco` e `http://otica-vitrine-teste.localhost:3000/`.
   - Limpou integralmente os registros de teste criados no banco Neon (usuarios, sessoes, contas, lojas, configuracoes e slugs).

7. Testes automatizados:
   - Executou `npm test -w web` com 100% de sucesso (21 testes em `fase1.e2e.test.ts` e `middleware.test.ts`).

## Como rodar os testes
Para rodar os testes do web:
```bash
npm test -w web
```

Para rodar todos os testes dos pacotes do monorepo:
```bash
npm test
```

## O que ficou pendente
Nenhum item pendente. Todas as telas estao funcionais, corrigidas visualmente e aderentes aos tokens e diretrizes de identidade.
