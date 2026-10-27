# Briefing Provótica fase 0 (todos os agentes leem)

Repo: este diretório (monorepo npm workspaces, NÃO usar pnpm). Node 22. TypeScript. Nome dos pacotes: @provotica/db, @provotica/themes, @provotica/billing, @provotica/shared, @provotica/tryon, app apps/web.
Produto: SaaS para óticas. Cada ótica (loja) tem catálogo em slug.provotica.com.br (em dev: slug.localhost:3000). Um banco só, com loja_id em cada registro.
Regras: responder/escrever comentários em português do Brasil; sem travessão e sem emoji; não mexer fora da sua pasta; não fazer git commit nem push (o orquestrador commita); não ler nem copiar nada do protótipo Ótica São José nem do motor de 3D. Não imprimir segredos. DATABASE_URL está em ./.env.local (raiz do repo, fora do git).
Se precisar de algo de outro agente, escreva em docs/PEDIDOS.md (uma linha) e siga com o que der. Ao terminar, escreva docs/feito-<seunome>.md com: o que fez, como rodar os testes, o que ficou pendente. Depois responda "CONCLUÍDO" no terminal.
Instalar dependências: sempre na raiz com npm install <pkg> -w <workspace>. Não rode npm install em paralelo com cuidado: se der erro de lock, espere 10s e tente de novo.
Cada pacote precisa de package.json com "name" @provotica/<x>, "type":"module", "main"/"types" apontando para src/index.ts (sem build), e tsconfig.json simples.

## Contrato do banco (Cofre implementa, Lupa testa, Farol usa)
Tabelas: lojas(id uuid pk default gen_random_uuid(), slug text unique not null, nome text not null, whatsapp text not null, dono_user_id text, criada_em timestamptz default now());
slugs_bloqueados(slug text pk, loja_id uuid fk, liberado_em timestamptz not null) para os 30 dias de reserva do endereço antigo;
produtos(id uuid pk, loja_id uuid not null fk lojas, nome text not null, descricao text, preco_centavos int null, glb_url text null, criado_em timestamptz default now());
produto_fotos(id uuid pk, loja_id uuid not null, produto_id uuid not null, url text not null);
configuracoes_loja(loja_id uuid pk fk, cor_principal text, layout text, logo_url text, frete_texto text, mensagem_quero_este text).
Isolamento: papel de aplicação provotica_app (sem BYPASSRLS, não dono das tabelas). RLS ativado e FORCE em todas as tabelas com loja_id; política: loja_id = current_setting('app.loja_id', true)::uuid. Tabela lojas: política id = current_setting('app.loja_id', true)::uuid, mais função SECURITY DEFINER resolver_loja_por_slug(slug) que devolve só id, slug e nome (usada pelo middleware antes de saber a loja). Sem app.loja_id definido, o app não vê nada.
Helper em @provotica/db: withLoja(lojaId, async (sql) => ...) abre transação e faz set_config('app.loja_id', lojaId, true). Também export resolverLojaPorSlug(slug) e as migrations em packages/db/migrations/NNN_nome.sql, idempotentes (IF NOT EXISTS, DROP POLICY IF EXISTS antes de CREATE POLICY). Runner: npm run migrate -w @provotica/db. Driver: pacote "postgres" (porsager) ou "pg".
Variáveis: DATABASE_URL (dono, para migrations) e DATABASE_URL_APP (papel provotica_app, para o app e testes). Cofre cria o papel provotica_app com senha aleatória gravada em .env.local como DATABASE_URL_APP. Se o papel dono não puder criar papéis, registre em docs/PEDIDOS.md e pare nessa parte.
