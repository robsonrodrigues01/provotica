# Provótica

Mapa do projeto, serviços e como rodar: [README.md](README.md). Decisões de produto (planos, créditos): [docs/decisoes/](docs/decisoes/). Lançamento e variáveis de produção: [docs/PRODUCAO.md](docs/PRODUCAO.md).

- **Commits:** adicione os arquivos do trabalho pelo caminho. A pasta guarda modelos 3D grandes, listados no `.gitignore`, e o hook `.githooks/pre-commit` recusa arquivos acima de 5 MB.
- **Antes de um PR:** rode `npm run typecheck` e `npm test`. A suíte do app web sobe o próprio servidor Next na porta 3100 e leva uns 10 minutos (rode em segundo plano). O log do servidor fica em `apps/web/.test-server.log`.
- **Banco:** o `.env.local` aponta para a branch `dev` do Neon. Os testes recusam a branch `production`.
- **Migrations:** não rodam no deploy. Depois de mesclar uma migration, rode `npm run migrate -w @provotica/db` com `DATABASE_URL` da branch `production` (a do `.env.local` com o endpoint `ep-misty-king-b5x8g5tu`).
- **Provador de demonstração:** `/demo` é uma página do site que usa o provador do produto com as armações que têm 3D na loja exemplo `otica-demo`.
