-- 013_cadastro_guiado.sql — Cadastro guiado de armacao: rascunho, 5 fotos da camera e geracao do 3D
-- Idempotente: roda inteira a cada execucao.

-- 1. Estado do cadastro no produto. O catalogo publico so mostra 'publicada'; os produtos
--    que ja existiam (cadastro antigo) ficam publicados.
ALTER TABLE produtos ADD COLUMN IF NOT EXISTS cadastro_status text NOT NULL DEFAULT 'publicada';
ALTER TABLE produtos DROP CONSTRAINT IF EXISTS produtos_cadastro_status_check;
ALTER TABLE produtos ADD CONSTRAINT produtos_cadastro_status_check
  CHECK (cadastro_status IN ('rascunho', 'fotos_ok', 'gerando', 'refazer_foto', 'pronta', 'publicada'));

ALTER TABLE produtos ADD COLUMN IF NOT EXISTS geracao_tentativa int NOT NULL DEFAULT 0;
ALTER TABLE produtos ADD COLUMN IF NOT EXISTS geracao_erro text;

-- 2. As 5 fotos da camera guiada: a original do lojista e a tratada pelo motor
CREATE TABLE IF NOT EXISTS produto_capturas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loja_id uuid NOT NULL REFERENCES lojas(id),
  produto_id uuid NOT NULL REFERENCES produtos(id) ON DELETE CASCADE,
  posicao text NOT NULL,
  chave text NOT NULL,
  chave_tratada text,
  criado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (produto_id, posicao)
);

ALTER TABLE produto_capturas DROP CONSTRAINT IF EXISTS produto_capturas_posicao_check;
ALTER TABLE produto_capturas ADD CONSTRAINT produto_capturas_posicao_check
  CHECK (posicao IN ('frente', 'lateral_esquerda', 'lateral_direita', 'tras', 'cima'));

ALTER TABLE produto_capturas ENABLE ROW LEVEL SECURITY;
ALTER TABLE produto_capturas FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS captura_isolamento ON produto_capturas;
CREATE POLICY captura_isolamento ON produto_capturas
  USING (loja_id = NULLIF(current_setting('app.loja_id', true), '')::uuid)
  WITH CHECK (loja_id = NULLIF(current_setting('app.loja_id', true), '')::uuid);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'provotica_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON produto_capturas TO provotica_app;
  END IF;
END $$;
