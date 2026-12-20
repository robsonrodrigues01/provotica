-- 019_jobs_3d.sql — Jobs 3D (fila de producao + revisao de qualidade) e eventos para o dispatcher de webhooks
-- Idempotente: segura para reexecucao em qualquer ambiente.

CREATE TABLE IF NOT EXISTS jobs_3d (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  sku text NOT NULL,
  nome text NOT NULL,
  status text NOT NULL DEFAULT 'queued',
  ficha jsonb NOT NULL,
  fotos jsonb NOT NULL,
  glb_chave text,
  motivo_falha text,
  checklist jsonb,
  revisado_por uuid REFERENCES operadores_internos(id),
  revisado_em timestamptz,
  -- shortcut: SLA fixo de 24 h (prazo ainda nao definido no produto); trocar quando houver SLA por contrato.
  prazo_em timestamptz NOT NULL DEFAULT now() + interval '24 hours',
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE jobs_3d DROP CONSTRAINT IF EXISTS jobs_3d_status_check;
ALTER TABLE jobs_3d ADD CONSTRAINT jobs_3d_status_check
  CHECK (status IN ('queued', 'processing', 'review', 'done', 'failed'));
ALTER TABLE jobs_3d DROP CONSTRAINT IF EXISTS jobs_3d_glb_check;
ALTER TABLE jobs_3d ADD CONSTRAINT jobs_3d_glb_check
  CHECK (status NOT IN ('review', 'done') OR glb_chave IS NOT NULL);
ALTER TABLE jobs_3d DROP CONSTRAINT IF EXISTS jobs_3d_motivo_check;
ALTER TABLE jobs_3d ADD CONSTRAINT jobs_3d_motivo_check
  CHECK (status <> 'failed' OR btrim(coalesce(motivo_falha, '')) <> '');

CREATE INDEX IF NOT EXISTS idx_jobs_3d_empresa ON jobs_3d(empresa_id, sku);
CREATE INDEX IF NOT EXISTS idx_jobs_3d_status ON jobs_3d(status, prazo_em);

-- Caixa de saida: o dispatcher de webhooks (ticket 09) consome e marca processado_em.
CREATE TABLE IF NOT EXISTS eventos_job_3d (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  job_id uuid NOT NULL REFERENCES jobs_3d(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('job.done', 'job.failed')),
  dados jsonb NOT NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  processado_em timestamptz
);
CREATE INDEX IF NOT EXISTS idx_eventos_job_3d_pendentes ON eventos_job_3d(criado_em) WHERE processado_em IS NULL;

-- Maquina de estados no banco: vale para qualquer conexao.
CREATE OR REPLACE FUNCTION jobs_3d_guardar_estado() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'queued' OR NEW.glb_chave IS NOT NULL OR NEW.revisado_por IS NOT NULL THEN
      RAISE EXCEPTION 'job_3d_transicao_invalida: um job nasce em queued';
    END IF;
    RETURN NEW;
  END IF;

  -- Empresa (provotica_app) nao mexe em job que esta em revisao ou entregue.
  IF current_user = 'provotica_app' AND (OLD.status IN ('review', 'done') OR NEW.revisado_por IS DISTINCT FROM OLD.revisado_por) THEN
    RAISE EXCEPTION 'job_3d_revisao_exclusiva_operador';
  END IF;

  IF NEW.status <> OLD.status THEN
    IF NOT (
      (OLD.status = 'queued' AND NEW.status = 'processing')
      OR (OLD.status = 'processing' AND NEW.status IN ('review', 'failed'))
      OR (OLD.status = 'review' AND NEW.status IN ('done', 'failed'))
    ) THEN
      RAISE EXCEPTION 'job_3d_transicao_invalida: % -> %', OLD.status, NEW.status;
    END IF;
    IF OLD.status = 'review' AND (
      NEW.revisado_por IS NULL
      OR NEW.revisado_por::text IS DISTINCT FROM current_setting('app.operador_interno_id', true)
    ) THEN
      RAISE EXCEPTION 'job_3d_revisao_exclusiva_operador';
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS jobs_3d_estado ON jobs_3d;
CREATE TRIGGER jobs_3d_estado BEFORE INSERT OR UPDATE ON jobs_3d
  FOR EACH ROW EXECUTE FUNCTION jobs_3d_guardar_estado();

-- O evento sai na mesma transacao da mudanca de status (aprovacao, reprovacao ou falha do motor).
CREATE OR REPLACE FUNCTION jobs_3d_emitir_evento() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status <> OLD.status AND NEW.status IN ('done', 'failed') THEN
    INSERT INTO eventos_job_3d (empresa_id, job_id, tipo, dados)
    VALUES (NEW.empresa_id, NEW.id, 'job.' || NEW.status, jsonb_build_object(
      'job_id', NEW.id, 'sku', NEW.sku, 'glb_chave', NEW.glb_chave, 'motivo', NEW.motivo_falha));
  END IF;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS jobs_3d_evento ON jobs_3d;
CREATE TRIGGER jobs_3d_evento AFTER UPDATE ON jobs_3d
  FOR EACH ROW EXECUTE FUNCTION jobs_3d_emitir_evento();

ALTER TABLE jobs_3d ENABLE ROW LEVEL SECURITY;
ALTER TABLE jobs_3d FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS jobs_3d_isolamento ON jobs_3d;
CREATE POLICY jobs_3d_isolamento ON jobs_3d
  USING (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::uuid)
  WITH CHECK (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::uuid);

ALTER TABLE eventos_job_3d ENABLE ROW LEVEL SECURITY;
ALTER TABLE eventos_job_3d FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS eventos_job_3d_isolamento ON eventos_job_3d;
CREATE POLICY eventos_job_3d_isolamento ON eventos_job_3d
  USING (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::uuid)
  WITH CHECK (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::uuid);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'provotica_app') THEN
    GRANT SELECT, INSERT, UPDATE ON jobs_3d TO provotica_app;
    GRANT SELECT, INSERT ON eventos_job_3d TO provotica_app;
  END IF;
END $$;
