-- 004_papel_app.sql — Papel de aplicacao provotica_app
-- Sem BYPASSRLS, sem ser dono das tabelas. Sujeito a RLS.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'provotica_app') THEN
    EXECUTE format(
      'CREATE ROLE provotica_app LOGIN PASSWORD %L',
      current_setting('app.provotica_app_password', true)
    );
  END IF;
END
$$;

-- Permissoes de uso no schema e nas tabelas
GRANT USAGE ON SCHEMA public TO provotica_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON lojas TO provotica_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON slugs_bloqueados TO provotica_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON produtos TO provotica_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON produto_fotos TO provotica_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON configuracoes_loja TO provotica_app;

-- Permissao para chamar a funcao de resolver slug
GRANT EXECUTE ON FUNCTION resolver_loja_por_slug(text) TO provotica_app;
