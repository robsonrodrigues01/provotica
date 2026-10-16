-- 005_rls_nullif.sql: Correcao do RLS com NULLIF para evitar erro quando app.loja_id nao esta definido
-- Idempotente: DROP POLICY IF EXISTS antes de CREATE POLICY.

-- Politicas para lojas
DROP POLICY IF EXISTS loja_isolamento ON lojas;
CREATE POLICY loja_isolamento ON lojas
  USING (id = NULLIF(current_setting('app.loja_id', true), '')::uuid)
  WITH CHECK (id = NULLIF(current_setting('app.loja_id', true), '')::uuid);

-- Politicas para slugs_bloqueados
DROP POLICY IF EXISTS slug_isolamento ON slugs_bloqueados;
CREATE POLICY slug_isolamento ON slugs_bloqueados
  USING (loja_id = NULLIF(current_setting('app.loja_id', true), '')::uuid)
  WITH CHECK (loja_id = NULLIF(current_setting('app.loja_id', true), '')::uuid);

-- Politicas para produtos
DROP POLICY IF EXISTS produto_isolamento ON produtos;
CREATE POLICY produto_isolamento ON produtos
  USING (loja_id = NULLIF(current_setting('app.loja_id', true), '')::uuid)
  WITH CHECK (loja_id = NULLIF(current_setting('app.loja_id', true), '')::uuid);

-- Politicas para produto_fotos
DROP POLICY IF EXISTS foto_isolamento ON produto_fotos;
CREATE POLICY foto_isolamento ON produto_fotos
  USING (loja_id = NULLIF(current_setting('app.loja_id', true), '')::uuid)
  WITH CHECK (loja_id = NULLIF(current_setting('app.loja_id', true), '')::uuid);

-- Politicas para configuracoes_loja
DROP POLICY IF EXISTS config_isolamento ON configuracoes_loja;
CREATE POLICY config_isolamento ON configuracoes_loja
  USING (loja_id = NULLIF(current_setting('app.loja_id', true), '')::uuid)
  WITH CHECK (loja_id = NULLIF(current_setting('app.loja_id', true), '')::uuid);
