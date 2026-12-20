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

const OPCOES_POSTGRES = {
  connect_timeout: 10,
  idle_timeout: 20,
  max_lifetime: 60 * 30,
};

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

/**
 * Detecta se o erro e estritamente de conexao antes ou durante abertura de socket.
 * Erros de SQL, RLS, sintaxe ou restricoes (P0001, 23505, etc.) NUNCA sao erros de conexao.
 */
export function ehErroConexao(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;

  const errObj = err as Record<string, unknown>;
  const code = String(errObj.code ?? "");
  const msg = String(errObj.message ?? "");

  // Codigos Postgres de violacao de restricao ou erro de execucao de comando
  if (
    code === "P0001" ||
    code.startsWith("23") ||
    code.startsWith("42") ||
    code.startsWith("08") === false && code.length === 5 && /^[0-9A-Z]{5}$/.test(code)
  ) {
    return false;
  }

  const codigosConexao = new Set([
    "ETIMEDOUT",
    "CONNECT_TIMEOUT",
    "ECONNRESET",
    "EHOSTUNREACH",
    "ECONNREFUSED",
    "ECONNABORTED",
  ]);

  if (codigosConexao.has(code)) {
    return true;
  }

  if (
    msg.includes("CONNECT_TIMEOUT") ||
    msg.includes("ETIMEDOUT") ||
    msg.includes("EHOSTUNREACH") ||
    msg.includes("ECONNRESET") ||
    msg.includes("ECONNREFUSED")
  ) {
    return true;
  }

  if (Array.isArray(errObj.errors) && errObj.errors.length > 0) {
    return errObj.errors.some((e: unknown) => ehErroConexao(e));
  }

  return false;
}

/**
 * Helper que repete a execucao ate 3 vezes (com 400 ms de espera)
 * APENAS quando o erro for de conexao de rede.
 */
export async function reintentarConexao<T>(
  fn: () => Promise<T>,
  tentativas = 3,
  esperaMs = 400,
): Promise<T> {
  let ultimaFalha: unknown;
  for (let i = 1; i <= tentativas; i++) {
    try {
      return await fn();
    } catch (err) {
      ultimaFalha = err;
      if (i < tentativas && ehErroConexao(err)) {
        await new Promise((r) => setTimeout(r, esperaMs));
        continue;
      }
      throw err;
    }
  }
  throw ultimaFalha;
}

/** Conexao como provotica_app (sujeita a RLS). */
export function getSqlApp(): Sql {
  if (!_sqlApp) {
    carregarEnvLocal();
    const url = process.env.DATABASE_URL_APP;
    if (!url) throw new Error("DATABASE_URL_APP nao definida");
    _sqlApp = postgres(url, OPCOES_POSTGRES);
  }
  return _sqlApp;
}

/** Conexao como dono (para migrations e operacoes administrativas). */
export function getSqlOwner(): Sql {
  if (!_sqlOwner) {
    carregarEnvLocal();
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL nao definida");
    _sqlOwner = postgres(url, OPCOES_POSTGRES);
  }
  return _sqlOwner;
}

/**
 * Executa callback dentro de uma transacao com app.loja_id configurado.
 * Garante isolamento RLS: apenas registros da loja informada sao visiveis.
 * Repete a transacao do zero caso ocorra falha de conexao.
 */
export async function withLoja<T>(
  lojaId: string,
  callback: (sql: Sql) => Promise<T>,
): Promise<T> {
  return reintentarConexao(async () => {
    const sql = getSqlApp();
    // O TransactionSql do postgres tem a mesma interface de consulta que o Sql usado nos callbacks.
    return sql.begin(async (tx) => {
      await tx`SELECT set_config('app.loja_id', ${lojaId}, true)`;
      return callback(tx as unknown as Sql);
    }) as Promise<T>;
  });
}

/**
 * Executa callback dentro de uma transacao com app.empresa_id configurado.
 * Espelha withLoja para o ecossistema B2B, garantindo isolamento RLS por Empresa.
 * Repete a transacao do zero caso ocorra falha de conexao.
 */
export async function withEmpresa<T>(
  empresaId: string,
  callback: (sql: Sql) => Promise<T>,
): Promise<T> {
  return reintentarConexao(async () => {
    const sql = getSqlApp();
    return sql.begin(async (tx) => {
      await tx`SELECT set_config('app.empresa_id', ${empresaId}, true)`;
      return callback(tx as unknown as Sql);
    }) as Promise<T>;
  });
}

/**
 * Contexto dedicado cross-tenant exclusivo para Operador interno ja validado.
 * Nunca relaxa RLS de withLoja/withEmpresa e registra app.operador_interno_id na transacao.
 */
export async function withOperadorInterno<T>(
  operadorId: string,
  callback: (sql: Sql) => Promise<T>,
): Promise<T> {
  return reintentarConexao(async () => {
    const sql = getSqlOwner();
    return sql.begin(async (tx) => {
      await tx`SELECT set_config('app.operador_interno_id', ${operadorId}, true)`;
      return callback(tx as unknown as Sql);
    }) as Promise<T>;
  });
}

/**
 * Resolve loja pelo slug usando funcao SECURITY DEFINER.
 * Nao depende de app.loja_id (usada pelo middleware antes de saber a loja).
 * Repete a consulta caso ocorra falha de conexao.
 */
export async function resolverLojaPorSlug(
  slug: string,
): Promise<{ id: string; slug: string; nome: string } | null> {
  return reintentarConexao(async () => {
    const sql = getSqlApp();
    const rows = await sql`SELECT * FROM resolver_loja_por_slug(${slug})`;
    if (rows.length === 0) return null;
    return rows[0] as { id: string; slug: string; nome: string };
  });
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
