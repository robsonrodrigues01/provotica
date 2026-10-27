# Feito por Prisma (@provotica/themes)

## O que foi feito
1. Criacao do pacote `@provotica/themes` dentro de `packages/themes`.
2. Configuracao de `package.json` com `name: "@provotica/themes"`, `type: "module"`, `main` e `types` apontando para `./src/index.ts`, e exportacao de `./tokens.css` apontando para `./src/tokens.css`.
3. Configuracao do `tsconfig.json`.
4. Copia fiel de `tokens.css` da pasta de identidade (`~/Library/Mobile Documents/com~apple~CloudDocs/Provótica/identity/implementation/tokens.css`) para `packages/themes/src/tokens.css` sem qualquer alteracao de valores.
5. Inclusao de `tokens.json` e exportacao do objeto tipado `tokens` em `src/index.ts`.
6. Implementacao da funcao `contrasteWcag(corA, corB)` com base nas formulas oficiais de luminancia relativa sRGB linearizada e razao de contraste WCAG 2.2.
7. Implementacao da funcao `ajustarCorPrincipal(corHex, fundoHex)` que devolve `{ cor, ajustada: boolean, aviso?: string }`, garantindo contraste minimo AA de 4.5:1 atraves de escurecimento ou clareamento progressivo.
8. Criacao e execucao de suite de testes completa com Vitest em `packages/themes/test/themes.test.ts`.

## Como rodar os testes
Para rodar os testes do pacote:
```bash
npm test -w @provotica/themes
```
Ou checagem de tipos TypeScript:
```bash
npx tsc --noEmit -p packages/themes/tsconfig.json
```

## O que ficou pendente
Nenhuma pendencia identificada para o escopo do pacote `@provotica/themes`.
