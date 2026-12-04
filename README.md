# Provótica

SaaS para óticas: cada loja tem um catálogo próprio com prova virtual de óculos no navegador, e o lojista administra tudo por um painel.

Planos e cobrança: [docs/decisoes/planos.md](docs/decisoes/planos.md) (plano Vitrine por loja e créditos de 3D; o código já segue esse modelo).

O app tem landing comercial, painel do lojista e catálogo das lojas. Lançamento e variáveis de produção: [docs/PRODUCAO.md](docs/PRODUCAO.md). "Gerar 3D" e a venda de créditos ficam desligados em produção por padrão (`GERAR_3D_HABILITADO`).

## Onde fica cada coisa

| Serviço | Papel |
| --- | --- |
| GitHub `robsonrodrigues01/provotica` | código |
| Vercel, projeto `provotica` | publica o site a partir do `main` |
| Neon, projeto `Provótica` | banco de dados e login (Neon Auth). Branch `production` é a do site; branch `dev` é a do computador local |
| S3 | fotos e modelos 3D dos produtos |
| AbacatePay | cobrança das assinaturas |

## Estrutura

```
apps/web          app Next.js: landing, painel do lojista (app.), catálogo das lojas (slug.)
packages/tryon    provador virtual do produto (MediaPipe, roda no aparelho do cliente)
packages/db       banco: migrations, isolamento por loja (RLS), consultas
packages/billing  planos e cobrança
packages/shared   tipos e regras comuns
packages/storage  armazenamento de arquivos (S3 ou pasta local)
packages/motor    motor 3D: interface, motor falso e a regra de gerar o 3D de uma armação
packages/themes   cores e layouts do catálogo
tools, scripts    utilitários (seed da loja demo, capturas, verificações)
docs              guias (PRODUCAO.md, TESTAR-NO-IPHONE.md, abacatepay.md); docs/decisoes guarda decisões de produto; docs/historico os relatórios das fases
```

## Rodar no computador

Node 22 e npm (não usar pnpm). As variáveis ficam em `.env.local` na raiz, fora do git, apontando para a branch `dev` do Neon.

```bash
npm install
npm run dev
```

Endereços locais: `localhost:3000` (landing), `app.localhost:3000` (painel), `<slug>.localhost:3000` (loja).

Testes: `npm test` roda todos os pacotes. Os testes de banco e de S3 gravam de verdade, por isso o `.env.local` nunca deve apontar para a branch `production`.
Os testes do provador no Chrome também usam `python3` com Pillow para gerar o vídeo de teste. O servidor de testes prepara o Web Worker e o WASM localmente, sem baixar o modelo opcional de cabelo.

## Fluxo de trabalho

Trabalhar sempre nesta pasta: `git pull` antes de começar, commits pequenos, `git push` ao terminar. Mudanças maiores vão por pull request; o `main` publica direto na Vercel.
