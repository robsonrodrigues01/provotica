// Runner de migrations: executa todos os .sql em ordem
// Uso: npm run migrate -w @provotica/db

import postgres from "postgres";
import { readdir, readFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import dns from "node:dns";

if (typeof dns.setDefaultResultOrder === "function") {
  dns.setDefaultResultOrder("ipv4first");
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const migrationsDir = join(__dirname, "..", "migrations");

async function carregarEnvLocal(): Promise<void> {
  if (process.env.DATABASE_URL) return;
  const envPath = join(__dirname, "..", "..", "..", ".env.local");
  try {
    if (typeof process.loadEnvFile === "function") {
      process.loadEnvFile(envPath);
    } else {
      const content = await readFile(envPath, "utf-8");
      for (const linha of content.split("\n")) {
        const match = linha.match(/^([A-Z_][A-Z0-9_]*)="?([^"\r\n]*)"?$/);
        if (match) {
          const [, chave, valor] = match;
          if (!process.env[chave]) process.env[chave] = valor;
        }
      }
    }
  } catch {
    // Arquivo pode nao existir se variaveis ja estiverem no ambiente
  }
}

async function migrate() {
  await carregarEnvLocal();

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL nao definida");
  }

  const sql = postgres(databaseUrl);

  try {
    // Gerar senha para provotica_app (se ainda nao existir no .env.local)
    const appPassword = randomBytes(24).toString("base64url");

    // Definir a senha como parametro de sessao para a migration 004
    await sql`SELECT set_config('app.provotica_app_password', ${appPassword}, false)`;

    const files = (await readdir(migrationsDir))
      .filter((f) => f.endsWith(".sql"))
      .sort();

    for (const file of files) {
      const content = await readFile(join(migrationsDir, file), "utf-8");
      console.log(`Aplicando ${file}...`);
      await sql.unsafe(content);
      console.log(`  OK`);
    }

    // Verificar se o papel foi criado e gerar a DATABASE_URL_APP
    const [role] = await sql`
      SELECT 1 FROM pg_roles WHERE rolname = 'provotica_app'
    `;

    if (role) {
      // Construir a DATABASE_URL_APP trocando user:password
      const url = new URL(databaseUrl);
      url.username = "provotica_app";
      url.password = appPassword;
      const appUrl = url.toString();

      // Gravar no .env.local se ainda nao tiver DATABASE_URL_APP
      const envPath = join(__dirname, "..", "..", "..", ".env.local");
      const { readFile: rf, writeFile: wf } = await import("node:fs/promises");
      const envContent = await rf(envPath, "utf-8");

      if (!envContent.includes("DATABASE_URL_APP")) {
        await wf(envPath, envContent.trimEnd() + "\n" + `DATABASE_URL_APP="${appUrl}"\n`);
        console.log("DATABASE_URL_APP gravada em .env.local");
      } else {
        console.log("DATABASE_URL_APP ja existe em .env.local (nao sobrescrita)");
      }
    } else {
      console.log("AVISO: papel provotica_app nao foi criado (permissao insuficiente?)");
      console.log("Registrando em docs/historico/PEDIDOS.md...");
    }

    console.log("Migrations concluidas.");
  } finally {
    await sql.end();
  }
}

migrate().catch((err) => {
  console.error("Erro nas migrations:", err);
  process.exit(1);
});
