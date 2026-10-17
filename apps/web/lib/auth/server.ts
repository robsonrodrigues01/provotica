import { createNeonAuth } from '@neondatabase/auth/next/server';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';

function carregarEnvLocal(): void {
  if (process.env.NEON_AUTH_BASE_URL && process.env.NEON_AUTH_COOKIE_SECRET) return;
  try {
    const __dirname = dirname(fileURLToPath(import.meta.url));
    const caminhos = [
      join(__dirname, '..', '..', '..', '..', '.env.local'),
      join(__dirname, '..', '..', '..', '.env.local'),
      join(process.cwd(), '.env.local'),
      join(process.cwd(), '..', '..', '.env.local'),
    ];
    for (const caminho of caminhos) {
      if (existsSync(caminho)) {
        if (typeof process.loadEnvFile === 'function') {
          process.loadEnvFile(caminho);
        }
        break;
      }
    }
  } catch {
    // Ignora se o arquivo nao existir
  }
}

carregarEnvLocal();

export const auth = createNeonAuth({
  baseUrl: process.env.NEON_AUTH_BASE_URL!,
  cookies: {
    secret: process.env.NEON_AUTH_COOKIE_SECRET!,
  },
});
