// Script rapido de verificacao: como provotica_app sem app.loja_id,
// nenhuma linha deve ser visivel em nenhuma tabela.

import postgres from "postgres";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

async function verificar() {
  if (!process.env.DATABASE_URL_APP) {
    try {
      const envPath = join(__dirname, "..", "..", "..", ".env.local");
      if (typeof process.loadEnvFile === "function") {
        process.loadEnvFile(envPath);
      }
    } catch {
      // ignora se nao existir
    }
  }

  const appUrl = process.env.DATABASE_URL_APP;
  if (!appUrl) throw new Error("DATABASE_URL_APP nao definida");

  const sql = postgres(appUrl);

  try {
    const tabelas = ["lojas", "slugs_bloqueados", "produtos", "produto_fotos", "configuracoes_loja"];
    let ok = true;

    for (const tabela of tabelas) {
      const rows = await sql.unsafe(`SELECT count(*) as total FROM ${tabela}`);
      const total = Number(rows[0].total);
      if (total !== 0) {
        console.error(`FALHA: ${tabela} retornou ${total} linhas sem app.loja_id!`);
        ok = false;
      } else {
        console.log(`OK: ${tabela} - 0 linhas (RLS bloqueou)`);
      }
    }

    // Tentar inserir na tabela lojas sem app.loja_id (deve falhar por WITH CHECK)
    try {
      await sql`INSERT INTO lojas (slug, nome, whatsapp) VALUES ('teste-rls', 'Teste', '11999999999')`;
      console.error("FALHA: INSERT em lojas sem app.loja_id deveria ter falhado!");
      ok = false;
      // Limpar caso tenha sido inserido
      await sql`DELETE FROM lojas WHERE slug = 'teste-rls'`;
    } catch (e: any) {
      console.log(`OK: INSERT em lojas sem app.loja_id bloqueado (${e.message.substring(0, 60)})`);
    }

    // Testar resolver_loja_por_slug (SECURITY DEFINER, deve funcionar mesmo sem app.loja_id)
    const lojaResult = await sql`SELECT * FROM resolver_loja_por_slug('slug-inexistente')`;
    console.log(`OK: resolver_loja_por_slug retornou ${lojaResult.length} linhas (esperado 0 para slug inexistente)`);

    if (ok) {
      console.log("\nTodos os testes de isolamento passaram!");
    } else {
      console.log("\nALGUNS TESTES FALHARAM: verifique acima.");
      process.exit(1);
    }
  } finally {
    await sql.end();
  }
}

verificar().catch((err) => {
  console.error("Erro na verificacao:", err);
  process.exit(1);
});
