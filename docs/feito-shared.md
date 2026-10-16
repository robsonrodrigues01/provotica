# Feito: @provotica/shared

## O que foi feito
- Criada a estrutura do pacote `packages/shared` com `package.json` (@provotica/shared, type module, apontando para `./src/index.ts`) e `tsconfig.json`.
- Implementadas em `src/slug.ts`:
  - `PALAVRAS_RESERVADAS`: lista imutável com 35 palavras reservadas do sistema (mais de 30 itens).
  - `ehPalavraReservada`: verificação case-insensitive de palavras reservadas.
  - `normalizarSlug`: remoção de acentos via NFD, conversão para minúsculas, remoção de caracteres inválidos e pontas com hífen.
  - `validarSlug`: validação de comprimento (entre 3 e 50 caracteres), formato alfanumérico com hífen intermediário, e bloqueio de palavras reservadas.
  - `hostParaRota`: resolução de domínios e portas (ex.: `slug.provotica.com.br` e `slug.localhost:3000` para tipo loja, domínios de sistema e palavras reservadas para tipo app, hosts inválidos para desconhecido).
- Implementadas em `src/types.ts`:
  - Interfaces do domínio Provótica de acordo com o briefing: `Loja`, `LojaResumo`, `SlugBloqueado`, `Produto`, `ProdutoFoto`, `ConfiguracoesLoja` e `TipoRotaHost`.
- Criados testes unitários em `test/slug.test.ts` cobrindo todas as funções e regras com Vitest (15 testes passando).

## Como rodar os testes
Na raiz do repositório:
```bash
npm test -w packages/shared
```
Ou rodando o script geral do monorepo:
```bash
npm test
```

## O que ficou pendente
- Nenhum item pendente no pacote @provotica/shared.
