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
    globalSetup: ['./test/global-setup.ts'],
    // O servidor de desenvolvimento compila cada rota na primeira chamada: tempos folgados.
    testTimeout: 90000,
    hookTimeout: 180000,
  },
});
