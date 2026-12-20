import { defineConfig } from 'vitest/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './'),
    },
  },
  test: {
    // Sobe UM servidor Next de teste para a rodada inteira (o Next nao aceita dois next dev na mesma pasta).
    globalSetup: process.env.VITEST_SEM_SERVIDOR === '1' ? [] : ['./test/global-setup.ts'],
    // Executa suites sequencialmente para evitar concorrencia no servidor e rate-limit de auth
    fileParallelism: false,
    testTimeout: 90000,
    hookTimeout: 180000,
  },
});
