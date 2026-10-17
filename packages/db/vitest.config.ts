import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Testes de banco real precisam de timeout generoso
    testTimeout: 60_000,
    hookTimeout: 60_000,
    // Arquivo unico de ambiente com .env.local da raiz
    env: {},
    // Sem workers paralelos: cada teste de banco usa sua propria transacao/loja
    pool: "forks",
    fileParallelism: false,
    forks: {
      singleFork: true,
    },
  },
});
