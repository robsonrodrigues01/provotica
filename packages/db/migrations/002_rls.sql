-- 002_rls.sql — Row Level Security para isolamento por loja
-- Idempotente: DROP POLICY IF EXISTS antes de CREATE POLICY.

-- Habilitar RLS em todas as tabelas com loja_id
ALTER TABLE lojas ENABLE ROW LEVEL SECURITY;
ALTER TABLE lojas FORCE ROW LEVEL SECURITY;

ALTER TABLE slugs_bloqueados ENABLE ROW LEVEL SECURITY;
ALTER TABLE slugs_bloqueados FORCE ROW LEVEL SECURITY;

ALTER TABLE produtos ENABLE ROW LEVEL SECURITY;
ALTER TABLE produtos FORCE ROW LEVEL SECURITY;

ALTER TABLE produto_fotos ENABLE ROW LEVEL SECURITY;
ALTER TABLE produto_fotos FORCE ROW LEVEL SECURITY;

ALTER TABLE configuracoes_loja ENABLE ROW LEVEL SECURITY;
ALTER TABLE configuracoes_loja FORCE ROW LEVEL SECURITY;

-- Politicas para lojas: id = current_setting('app.loja_id')
DROP POLICY IF EXISTS loja_isolamento ON lojas;
CREATE POLICY loja_isolamento ON lojas
  USING (id = current_setting('app.loja_id', true)::uuid)
  WITH CHECK (id = current_setting('app.loja_id', true)::uuid);

-- Politicas para slugs_bloqueados
DROP POLICY IF EXISTS slug_isolamento ON slugs_bloqueados;
CREATE POLICY slug_isolamento ON slugs_bloqueados
  USING (loja_id = current_setting('app.loja_id', true)::uuid)
  WITH CHECK (loja_id = current_setting('app.loja_id', true)::uuid);

-- Politicas para produtos
DROP POLICY IF EXISTS produto_isolamento ON produtos;
CREATE POLICY produto_isolamento ON produtos
  USING (loja_id = current_setting('app.loja_id', true)::uuid)
  WITH CHECK (loja_id = current_setting('app.loja_id', true)::uuid);

-- Politicas para produto_fotos
DROP POLICY IF EXISTS foto_isolamento ON produto_fotos;
CREATE POLICY foto_isolamento ON produto_fotos
  USING (loja_id = current_setting('app.loja_id', true)::uuid)
  WITH CHECK (loja_id = current_setting('app.loja_id', true)::uuid);

-- Politicas para configuracoes_loja
DROP POLICY IF EXISTS config_isolamento ON configuracoes_loja;
CREATE POLICY config_isolamento ON configuracoes_loja
  USING (loja_id = current_setting('app.loja_id', true)::uuid)
  WITH CHECK (loja_id = current_setting('app.loja_id', true)::uuid);
