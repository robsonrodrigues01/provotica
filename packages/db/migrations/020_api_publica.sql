-- 020_api_publica.sql: chaves de API, dominios, limite de chamadas, webhooks e ambiente do Job 3D
-- Idempotente: segura para reexecucao em qualquer ambiente.

-- 1. Job 3D: ambiente da chave que o criou, franquia e retomada apos queda do processo
ALTER TABLE jobs_3d ADD COLUMN IF NOT EXISTS ambiente text NOT NULL DEFAULT 'live';
ALTER TABLE jobs_3d DROP CONSTRAINT IF EXISTS jobs_3d_ambiente_check;
ALTER TABLE jobs_3d ADD CONSTRAINT jobs_3d_ambiente_check CHECK (ambiente IN ('live', 'test'));
ALTER TABLE jobs_3d ADD COLUMN IF NOT EXISTS marca_dagua boolean GENERATED ALWAYS AS (ambiente = 'test') STORED;
ALTER TABLE jobs_3d ADD COLUMN IF NOT EXISTS consome_franquia boolean NOT NULL DEFAULT false;
ALTER TABLE jobs_3d ADD COLUMN IF NOT EXISTS tentativas int NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_jobs_3d_frames ON jobs_3d(empresa_id, ambiente, sku, criado_em DESC);

-- Mes a que armacoes_usadas_mes e provas_usadas_mes se referem (horario de Brasilia)
CREATE OR REPLACE FUNCTION competencia_atual() RETURNS date LANGUAGE sql STABLE AS $$
  SELECT date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo')::date
$$;
ALTER TABLE empresas ADD COLUMN IF NOT EXISTS uso_competencia date NOT NULL DEFAULT competencia_atual();

-- Job que falhou devolve a franquia, se ainda for o mesmo mes. Roda na mesma transacao da falha.
CREATE OR REPLACE FUNCTION jobs_3d_devolver_franquia() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE empresas
  SET armacoes_usadas_mes = greatest(armacoes_usadas_mes - 1, 0),
      status = CASE WHEN status = 'limite_atingido' AND armacoes_usadas_mes - 1 < limite_armacoes_mes THEN 'ativa' ELSE status END
  WHERE id = NEW.empresa_id
    AND uso_competencia = date_trunc('month', NEW.criado_em AT TIME ZONE 'America/Sao_Paulo')::date;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS jobs_3d_franquia ON jobs_3d;
CREATE TRIGGER jobs_3d_franquia AFTER UPDATE ON jobs_3d
  FOR EACH ROW WHEN (NEW.consome_franquia AND NEW.status = 'failed' AND OLD.status <> 'failed')
  EXECUTE FUNCTION jobs_3d_devolver_franquia();

-- 2. Chaves de API: so o SHA-256 e uma mascara ficam no banco
CREATE TABLE IF NOT EXISTS empresa_chaves_api (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  nome text NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('secreta', 'publicavel')),
  ambiente text NOT NULL CHECK (ambiente IN ('live', 'test')),
  hash text NOT NULL UNIQUE,
  mascara text NOT NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  ultimo_uso_em timestamptz,
  revogada_em timestamptz
);
CREATE INDEX IF NOT EXISTS idx_empresa_chaves_api_empresa ON empresa_chaves_api(empresa_id);

-- Descobre a Empresa pela chave, antes de existir app.empresa_id.
CREATE OR REPLACE FUNCTION resolver_chave_api(p_hash text)
RETURNS TABLE(id uuid, empresa_id uuid, tipo text, ambiente text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT c.id, c.empresa_id, c.tipo, c.ambiente
  FROM empresa_chaves_api c
  WHERE c.hash = p_hash AND c.revogada_em IS NULL
$$;
REVOKE ALL ON FUNCTION resolver_chave_api(text) FROM PUBLIC;

-- 3. Dominios autorizados para a chave publicavel, verificados por registro TXT
CREATE TABLE IF NOT EXISTS empresa_dominios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  ambiente text NOT NULL CHECK (ambiente IN ('live', 'test')),
  dominio text NOT NULL,
  token text NOT NULL DEFAULT replace(gen_random_uuid()::text, '-', ''),
  verificado_em timestamptz,
  criado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, ambiente, dominio)
);

-- 4. Janela de 1 minuto do limite de chamadas, por conta
CREATE TABLE IF NOT EXISTS empresa_api_uso (
  empresa_id uuid PRIMARY KEY REFERENCES empresas(id) ON DELETE CASCADE,
  janela timestamptz NOT NULL,
  chamadas int NOT NULL
);

-- 5. Webhooks. O segredo whsec_ nao fica no banco: e derivado de WEBHOOK_SIGNING_KEY, do id e da versao.
CREATE TABLE IF NOT EXISTS empresa_webhooks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  ambiente text NOT NULL CHECK (ambiente IN ('live', 'test')),
  url text NOT NULL,
  eventos text[] NOT NULL CHECK (cardinality(eventos) > 0 AND eventos <@ ARRAY['job.done', 'job.failed']),
  segredo_versao int NOT NULL DEFAULT 1,
  criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_empresa_webhooks_empresa ON empresa_webhooks(empresa_id, ambiente);

CREATE TABLE IF NOT EXISTS empresa_webhook_entregas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  webhook_id uuid NOT NULL REFERENCES empresa_webhooks(id) ON DELETE CASCADE,
  evento_id uuid NOT NULL REFERENCES eventos_job_3d(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'entregue', 'falhou')),
  tentativas int NOT NULL DEFAULT 0,
  http_status int,
  erro text,
  proxima_tentativa_em timestamptz NOT NULL DEFAULT now(),
  ultima_tentativa_em timestamptz,
  criado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (webhook_id, evento_id)
);
CREATE INDEX IF NOT EXISTS idx_empresa_webhook_entregas_pendentes
  ON empresa_webhook_entregas(proxima_tentativa_em) WHERE status = 'pendente';
CREATE INDEX IF NOT EXISTS idx_empresa_webhook_entregas_empresa
  ON empresa_webhook_entregas(empresa_id, criado_em DESC);

-- Row Level Security e permissoes
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'empresa_chaves_api', 'empresa_dominios', 'empresa_api_uso', 'empresa_webhooks', 'empresa_webhook_entregas'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_isolamento', t);
    EXECUTE format(
      'CREATE POLICY %I ON %I
         USING (empresa_id = NULLIF(current_setting(''app.empresa_id'', true), '''')::uuid)
         WITH CHECK (empresa_id = NULLIF(current_setting(''app.empresa_id'', true), '''')::uuid)',
      t || '_isolamento', t);
  END LOOP;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'provotica_app') THEN
    GRANT SELECT, INSERT, UPDATE ON empresa_chaves_api, empresa_api_uso, empresa_webhook_entregas TO provotica_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON empresa_dominios, empresa_webhooks TO provotica_app;
    GRANT DELETE ON jobs_3d TO provotica_app;
    GRANT UPDATE (processado_em) ON eventos_job_3d TO provotica_app;
    GRANT EXECUTE ON FUNCTION resolver_chave_api(text) TO provotica_app;
  END IF;
END $$;
