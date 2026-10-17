// Carregamento de variaveis de ambiente de .env.local

import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

let envCarregado = false;

export function carregarEnvLocal(): void {
  if (envCarregado) return;
  envCarregado = true;
  try {
    const envPath = join(__dirname, "..", "..", "..", ".env.local");
    if (typeof process.loadEnvFile === "function") {
      process.loadEnvFile(envPath);
    }
  } catch {
    // ignora se o arquivo nao existir
  }
}

export function resetarEnvCarregado(): void {
  envCarregado = false;
}
