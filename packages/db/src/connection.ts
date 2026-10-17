// Helpers de conexao com isolamento por loja via RLS
// withLoja(lojaId, callback): abre transacao com set_config('app.loja_id')
// resolverLojaPorSlug(slug): chama funcao SECURITY DEFINER

import postgres, { type Sql } from "postgres";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import dns from "node:dns";

if (typeof dns.setDefaultResultOrder === "function") {
  dns.setDefaultResultOrder("ipv4first");
}

const __dirname = dirname(fileURLToPath(import.meta.url));

let _sqlApp: Sql | null = null;
let _sqlOwner: Sql | null = null;

function carregarEnvLocal(): void {
  if (process.env.DATABASE_URL && process.env.DATABASE_URL_APP) return;
  try {
    const envPath = join(__dirname, "..", "..", "..", ".env.local");
    if (typeof process.loadEnvFile === "function") {
      process.loadEnvFile(envPath);
    }
  } catch {
    // ignora se o arquivo nao existir
  }
}

/** Conexao como provotica_app (sujeita a RLS). */
export function getSqlApp(): Sql {
  if (!_sqlApp) {
    carregarEnvLocal();
    const url = process.env.DATABASE_URL_APP;
    if (!url) throw new Error("DATABASE_URL_APP nao definida");
    _sqlApp = postgres(url);
  }
  return _sqlApp;
}

/** Conexao como dono (para migrations e operacoes administrativas). */
export function getSqlOwner(): Sql {
  if (!_sqlOwner) {
    carregarEnvLocal();
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL nao definida");
    _sqlOwner = postgres(url);
  }
  return _sqlOwner;
}

/**
 * Executa callback dentro de uma transacao com app.loja_id configurado.
 * Garante isolamento RLS: apenas registros da loja informada sao visiveis.
 */
export async function withLoja<T>(
  lojaId: string,
  callback: (sql: Sql) => Promise<T>,
): Promise<T> {
  const sql = getSqlApp();
  return sql.begin(async (tx) => {
    await tx`SELECT set_config('app.loja_id', ${lojaId}, true)`;
    return callback(tx);
  });
}

/**
 * Resolve loja pelo slug usando funcao SECURITY DEFINER.
 * Nao depende de app.loja_id (usada pelo middleware antes de saber a loja).
 */
export async function resolverLojaPorSlug(
  slug: string,
): Promise<{ id: string; slug: string; nome: string } | null> {
  const sql = getSqlApp();
  const rows = await sql`SELECT * FROM resolver_loja_por_slug(${slug})`;
  if (rows.length === 0) return null;
  return rows[0] as { id: string; slug: string; nome: string };
}

/** Encerra todas as conexoes. Util para cleanup em testes. */
export async function closeAll(): Promise<void> {
  if (_sqlApp) {
    await _sqlApp.end();
    _sqlApp = null;
  }
  if (_sqlOwner) {
    await _sqlOwner.end();
    _sqlOwner = null;
  }
}
