-- 014_fotos_extras.sql — Fotos extras do cadastro guiado (em uso, na caixa, detalhe, ambiente)
-- Idempotente: roda inteira a cada execucao.

ALTER TABLE produto_fotos ADD COLUMN IF NOT EXISTS tipo text;
ALTER TABLE produto_fotos DROP CONSTRAINT IF EXISTS produto_fotos_tipo_check;
ALTER TABLE produto_fotos ADD CONSTRAINT produto_fotos_tipo_check
  CHECK (tipo IS NULL OR tipo IN ('em_uso', 'na_caixa', 'detalhe', 'ambiente'));
