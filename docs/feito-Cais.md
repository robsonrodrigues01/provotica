# Feito Cais

## O que foi feito
1. Estrutura do pacote `@provotica/billing` criada em `packages/billing`:
   - `package.json` com nome `@provotica/billing`, `"type": "module"`, `"main"` e `"types"` apontando para `./src/index.ts`.
   - `tsconfig.json` configurado.
   - `src/planos.ts` implementando os planos em centavos inteiros (Essencial R$199 / 19900 centavos, Profissional R$299 / 29900 centavos, Rede R$499 / 49900 centavos, Ilimitado R$799 / 79900 centavos com creditos null), packs de creditos em centavos (1 R$9,90 / 990 centavos, 5 R$47,03 / 4703 centavos, 10 R$89,10 / 8910 centavos, 20 R$168,30 / 16830 centavos, 50 R$396,00 / 39600 centavos, 100 R$742,50 / 74250 centavos) e a funcao `precoPack(qtd)`.
   - `src/index.ts` exportando as definicoes.
   - Testes vitest em `test/planos.test.ts` cobrindo valores dos planos, limites, integridade dos centavos inteiros, totais dos packs de creditos e tratamento de erros.

2. Estrutura do pacote `@provotica/tryon` criada em `packages/tryon`:
   - `package.json` com nome `@provotica/tryon`, `"type": "module"`, `"main"` e `"types"` apontando para `./src/index.ts`.
   - `tsconfig.json` configurado.
   - `src/index.ts` contendo placeholder documentado para sessao de provador virtual client-side.
   - `README.md` curto documentando que a execucao ocorre exclusivamente no navegador e nenhum rosto ou dado biometrico sai do aparelho do cliente.

## Como rodar os testes
Para rodar os testes de faturamento:
```bash
npm test -w @provotica/billing
```

Para checagem de tipos TypeScript:
```bash
npx tsc --noEmit -p packages/billing/tsconfig.json
npx tsc --noEmit -p packages/tryon/tsconfig.json
```

## O que ficou pendente
- Nada pendente referente a estrutura basica solicitada para Cais. Futuras integracoes de pagamento (gateways) ou motor WebGL/WebXR do provador virtual serao desenvolvidos nas etapas seguintes.
