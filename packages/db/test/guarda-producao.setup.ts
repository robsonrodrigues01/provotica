import { fileURLToPath } from "node:url";
import { garantirBancoDeTeste } from "../src/ambiente-teste";

// Mesmo .env.local que o modulo de conexao carrega; conferido antes de qualquer teste abrir conexao.
try {
  process.loadEnvFile(fileURLToPath(new URL("../../../.env.local", import.meta.url)));
} catch {
  // sem .env.local: os testes de banco falham sozinhos por falta de DATABASE_URL
}
garantirBancoDeTeste();
