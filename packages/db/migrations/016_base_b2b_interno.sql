-- 015_base_b2b_interno.sql — Base B2B (Empresas, marcas, membros RBAC) e Operador Interno (acesso + auditoria)
-- Idempotente: segura para reexecucao em qualquer ambiente.

-- 1. Empresas (contas B2B: redes de oticas, marcas e e-commerces)
CREATE TABLE IF NOT EXISTS empresas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  razao_social text,
  cnpj text,
  plano text NOT NULL DEFAULT 'Sandbox',
  status text NOT NULL DEFAULT 'em_teste',
  preco_armacao_centavos int,
  preco_prova_centavos int,
  forma_cobranca text NOT NULL DEFAULT 'Faturado, boleto',
  limite_armacoes_mes int NOT NULL DEFAULT 20,
  limite_provas_mes int NOT NULL DEFAULT 0,
  limite_req_min int,
  armacoes_usadas_mes int NOT NULL DEFAULT 0,
  provas_usadas_mes int NOT NULL DEFAULT 0,
  max_marcas int NOT NULL DEFAULT 1,
  fatura_unica boolean NOT NULL DEFAULT true,
  mostrar_selo_provotica boolean NOT NULL DEFAULT true,
  contrato_assinado_em date,
  dpa_assinado_em date,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE empresas DROP CONSTRAINT IF EXISTS empresas_status_check;
ALTER TABLE empresas ADD CONSTRAINT empresas_status_check
  CHECK (status IN ('ativa', 'em_teste', 'limite_atingido', 'suspensa'));

ALTER TABLE empresas DROP CONSTRAINT IF EXISTS empresas_limites_nao_negativos_check;
ALTER TABLE empresas ADD CONSTRAINT empresas_limites_nao_negativos_check
  CHECK (
    limite_armacoes_mes >= 0
    AND limite_provas_mes >= 0
    AND (limite_req_min IS NULL OR limite_req_min > 0)
    AND armacoes_usadas_mes >= 0
    AND provas_usadas_mes >= 0
    AND max_marcas >= 1
  );

-- 2. Marcas e CNPJs pertencentes a uma Empresa
CREATE TABLE IF NOT EXISTS empresa_marcas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  nome text NOT NULL,
  cnpj text,
  status text NOT NULL DEFAULT 'ativa',
  criado_em timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE empresa_marcas DROP CONSTRAINT IF EXISTS empresa_marcas_status_check;
ALTER TABLE empresa_marcas ADD CONSTRAINT empresa_marcas_status_check
  CHECK (status IN ('ativa', 'configurando', 'inativa'));

CREATE INDEX IF NOT EXISTS idx_empresa_marcas_empresa ON empresa_marcas(empresa_id);

-- 3. Membros da Empresa (4 papeis RBAC: admin, dev, marketing, financeiro)
CREATE TABLE IF NOT EXISTS empresa_membros (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  user_id text,
  email text NOT NULL,
  nome text,
  papel text NOT NULL,
  status text NOT NULL DEFAULT 'ativo',
  criado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, email)
);

ALTER TABLE empresa_membros DROP CONSTRAINT IF EXISTS empresa_membros_papel_check;
ALTER TABLE empresa_membros ADD CONSTRAINT empresa_membros_papel_check
  CHECK (papel IN ('admin', 'dev', 'marketing', 'financeiro'));

ALTER TABLE empresa_membros DROP CONSTRAINT IF EXISTS empresa_membros_status_check;
ALTER TABLE empresa_membros ADD CONSTRAINT empresa_membros_status_check
  CHECK (status IN ('ativo', 'convite_enviado', 'revogado'));

CREATE INDEX IF NOT EXISTS idx_empresa_membros_empresa ON empresa_membros(empresa_id);
CREATE INDEX IF NOT EXISTS idx_empresa_membros_user ON empresa_membros(user_id) WHERE user_id IS NOT NULL;

-- 4. Operadores internos da equipe Provotica (acesso restrito)
CREATE TABLE IF NOT EXISTS operadores_internos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL UNIQUE,
  email text NOT NULL UNIQUE,
  nome text NOT NULL,
  ativo boolean NOT NULL DEFAULT true,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);

-- 5. Trilha de auditoria de todas as mutacoes internas
CREATE TABLE IF NOT EXISTS auditoria_interna (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operador_id uuid NOT NULL REFERENCES operadores_internos(id),
  acao text NOT NULL,
  alvo_tipo text NOT NULL,
  alvo_id text NOT NULL,
  detalhes jsonb NOT NULL DEFAULT '{}'::jsonb,
  criado_em timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_auditoria_interna_alvo ON auditoria_interna(alvo_tipo, alvo_id, criado_em DESC);
CREATE INDEX IF NOT EXISTS idx_auditoria_interna_operador ON auditoria_interna(operador_id, criado_em DESC);

-- ============================================================================
-- Row Level Security (ENABLE + FORCE + WITH CHECK)
-- ============================================================================

ALTER TABLE empresas ENABLE ROW LEVEL SECURITY;
ALTER TABLE empresas FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS empresa_isolamento ON empresas;
CREATE POLICY empresa_isolamento ON empresas
  USING (id = NULLIF(current_setting('app.empresa_id', true), '')::uuid)
  WITH CHECK (id = NULLIF(current_setting('app.empresa_id', true), '')::uuid);

ALTER TABLE empresa_marcas ENABLE ROW LEVEL SECURITY;
ALTER TABLE empresa_marcas FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS empresa_marca_isolamento ON empresa_marcas;
CREATE POLICY empresa_marca_isolamento ON empresa_marcas
  USING (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::uuid)
  WITH CHECK (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::uuid);

ALTER TABLE empresa_membros ENABLE ROW LEVEL SECURITY;
ALTER TABLE empresa_membros FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS empresa_membro_isolamento ON empresa_membros;
CREATE POLICY empresa_membro_isolamento ON empresa_membros
  USING (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::uuid)
  WITH CHECK (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::uuid);

-- Tabelas internas: bloqueadas para provotica_app (zero leitura/escrita em conexoes de tenant)
ALTER TABLE operadores_internos ENABLE ROW LEVEL SECURITY;
ALTER TABLE operadores_internos FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS operadores_internos_bloqueio_app ON operadores_internos;
CREATE POLICY operadores_internos_bloqueio_app ON operadores_internos
  USING (false)
  WITH CHECK (false);

ALTER TABLE auditoria_interna ENABLE ROW LEVEL SECURITY;
ALTER TABLE auditoria_interna FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS auditoria_interna_bloqueio_app ON auditoria_interna;
CREATE POLICY auditoria_interna_bloqueio_app ON auditoria_interna
  USING (false)
  WITH CHECK (false);

-- Permissoes ao papel provotica_app (sujeito a RLS em todas as tabelas)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'provotica_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON empresas TO provotica_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON empresa_marcas TO provotica_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON empresa_membros TO provotica_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON operadores_internos TO provotica_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON auditoria_interna TO provotica_app;
  END IF;
END $$;
