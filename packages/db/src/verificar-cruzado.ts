import postgres from "postgres";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

async function verificarCruzado() {
  if (!process.env.DATABASE_URL || !process.env.DATABASE_URL_APP) {
    try {
      const envPath = join(__dirname, "..", "..", "..", ".env.local");
      if (typeof process.loadEnvFile === "function") {
        process.loadEnvFile(envPath);
      }
    } catch {
      // ignora se nao existir
    }
  }

  const ownerUrl = process.env.DATABASE_URL;
  const appUrl = process.env.DATABASE_URL_APP;
  if (!ownerUrl || !appUrl) throw new Error("DATABASE_URL ou DATABASE_URL_APP nao definida");

  const sqlOwner = postgres(ownerUrl);
  const sqlApp = postgres(appUrl);

  try {
    // Criar duas lojas como dono (owner nao sujeito a RLS pois eh dono das tabelas)
    const [lojaA] = await sqlOwner`
      INSERT INTO lojas (slug, nome, whatsapp) VALUES ('rls-teste-a', 'Loja A', '11111111111')
      ON CONFLICT (slug) DO UPDATE SET nome = 'Loja A'
      RETURNING id
    `;
    const [lojaB] = await sqlOwner`
      INSERT INTO lojas (slug, nome, whatsapp) VALUES ('rls-teste-b', 'Loja B', '22222222222')
      ON CONFLICT (slug) DO UPDATE SET nome = 'Loja B'
      RETURNING id
    `;

    console.log(`Loja A: ${lojaA.id}`);
    console.log(`Loja B: ${lojaB.id}`);

    let ok = true;

    // Teste 1: com app.loja_id = lojaA, SELECT de lojas deve retornar apenas lojaA
    await sqlApp.begin(async (tx) => {
      await tx`SELECT set_config('app.loja_id', ${lojaA.id}, true)`;
      const lojas = await tx`SELECT id, slug FROM lojas`;
      if (lojas.length !== 1 || lojas[0].id !== lojaA.id) {
        console.error(`FALHA: esperava ver apenas Loja A, viu ${lojas.length} lojas`);
        ok = false;
      } else {
        console.log("OK: SELECT em lojas como Loja A retorna apenas Loja A");
      }
    });

    // Teste 2: INSERT cruzado (loja_id de outra loja) deve falhar
    try {
      await sqlApp.begin(async (tx) => {
        await tx`SELECT set_config('app.loja_id', ${lojaA.id}, true)`;
        await tx`INSERT INTO produtos (loja_id, nome) VALUES (${lojaB.id}, 'Produto Invasor')`;
      });
      console.error("FALHA: INSERT com loja_id de outra loja deveria ter falhado!");
      ok = false;
    } catch (e: any) {
      console.log(`OK: INSERT cruzado bloqueado (${e.message.substring(0, 70)})`);
    }

    // Teste 3: INSERT na propria loja deve funcionar
    await sqlApp.begin(async (tx) => {
      await tx`SELECT set_config('app.loja_id', ${lojaA.id}, true)`;
      const [produto] = await tx`INSERT INTO produtos (loja_id, nome) VALUES (${lojaA.id}, 'Oculos Teste') RETURNING id`;
      console.log(`OK: INSERT na propria loja funcionou (produto ${produto.id})`);
    });

    // Teste 4: resolver_loja_por_slug funciona para ambas (SECURITY DEFINER)
    const resolvidaA = await sqlApp`SELECT * FROM resolver_loja_por_slug('rls-teste-a')`;
    const resolvidaB = await sqlApp`SELECT * FROM resolver_loja_por_slug('rls-teste-b')`;
    if (resolvidaA.length === 1 && resolvidaB.length === 1) {
      console.log("OK: resolver_loja_por_slug funciona para ambas as lojas (SECURITY DEFINER)");
    } else {
      console.error("FALHA: resolver_loja_por_slug nao retornou resultados esperados");
      ok = false;
    }

    // Limpeza
    await sqlOwner`DELETE FROM produtos WHERE loja_id IN (${lojaA.id}, ${lojaB.id})`;
    await sqlOwner`DELETE FROM lojas WHERE slug IN ('rls-teste-a', 'rls-teste-b')`;

    if (ok) {
      console.log("\nTodos os testes de isolamento cruzado passaram!");
    } else {
      console.log("\nALGUNS TESTES FALHARAM.");
      process.exit(1);
    }
  } finally {
    await sqlOwner.end();
    await sqlApp.end();
  }
}

verificarCruzado().catch((err) => {
  console.error("Erro:", err);
  process.exit(1);
});
