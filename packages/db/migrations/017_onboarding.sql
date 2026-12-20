-- 017_onboarding.sql — Progresso do onboarding guiado por Loja (protegido pelo RLS de configuracoes_loja)
-- Idempotente: ADD COLUMN IF NOT EXISTS.

ALTER TABLE configuracoes_loja
  ADD COLUMN IF NOT EXISTS onboarding_estado jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS onboarding_concluido_em timestamptz;
