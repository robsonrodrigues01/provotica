-- 018_leads_empresas.sql — Leads comerciais B2B do Site Empresas (Emp-Vendas)
-- Idempotente: pode ser executada multiplas vezes sem erro.

CREATE TABLE IF NOT EXISTS leads_empresas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  email text NOT NULL,
  empresa text NOT NULL,
  cargo text NOT NULL,
  volume_skus text NOT NULL,
  numero_lojas text NOT NULL,
  plataforma text NOT NULL,
  objetivo text NOT NULL,
  consentimento boolean NOT NULL CHECK (consentimento = true),
  criado_em timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_leads_empresas_criado_em
  ON leads_empresas (criado_em DESC);

-- O papel do app so grava: os dados de contato sao lidos apenas pelo dono do banco.
ALTER TABLE leads_empresas ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'provotica_app') THEN
    REVOKE ALL ON TABLE leads_empresas FROM provotica_app;
    GRANT INSERT ON TABLE leads_empresas TO provotica_app;
    DROP POLICY IF EXISTS leads_empresas_inserir ON leads_empresas;
    CREATE POLICY leads_empresas_inserir ON leads_empresas
      FOR INSERT TO provotica_app WITH CHECK (true);
  END IF;
END
$$;
