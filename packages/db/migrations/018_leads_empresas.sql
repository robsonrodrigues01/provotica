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
  origem_ip text,
  criado_em timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_leads_empresas_criado_em
  ON leads_empresas (criado_em DESC);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'provotica_app') THEN
    GRANT INSERT, SELECT ON TABLE leads_empresas TO provotica_app;
  END IF;
END
$$;
