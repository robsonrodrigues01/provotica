// Uso: node tools/demo-layout.mjs <slug> <layout>
// Libera a loja (assinatura de cortesia) e troca o layout, direto no banco. So para desenvolvimento.
import postgres from '../node_modules/postgres/src/index.js';
import fs from 'node:fs';

for (const l of fs.readFileSync('.env.local', 'utf8').split('\n')) {
  const m = l.match(/^([A-Z_]+)="?(.*?)"?$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
}
const [slug, layout] = process.argv.slice(2);
if (!slug || !layout) {
  console.error('Uso: node tools/demo-layout.mjs <slug> <layout>');
  process.exit(1);
}
const sql = postgres(process.env.DATABASE_URL);
const [loja] = await sql`SELECT id FROM lojas WHERE slug = ${slug}`;
if (!loja) {
  console.error('Loja nao encontrada:', slug);
  process.exit(1);
}
await sql`
  INSERT INTO assinaturas (loja_id, plano_id, forma_pagamento, status, periodo_inicio, periodo_fim, creditos_plano_entregues)
  VALUES (${loja.id}::uuid, 'ilimitado', 'cortesia', 'ativa', now(), now() + interval '100 years', true)
  ON CONFLICT (loja_id) DO UPDATE SET status = 'ativa', forma_pagamento = 'cortesia', periodo_fim = now() + interval '100 years'
`;
await sql`UPDATE configuracoes_loja SET layout = ${layout} WHERE loja_id = ${loja.id}::uuid`;
console.log(`Loja ${slug} liberada, layout = ${layout}`);
await sql.end();
