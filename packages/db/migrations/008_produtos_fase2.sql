-- 008_produtos_fase2.sql: Fase 2 - Produtos, fotos, configuracoes e limites
-- Idempotente: ADD COLUMN IF NOT EXISTS, DROP IF EXISTS, CREATE OR REPLACE FUNCTION

-- 1. Alteracoes na tabela produtos
ALTER TABLE produtos ADD COLUMN IF NOT EXISTS marca text NOT NULL DEFAULT '';
ALTER TABLE produtos ADD COLUMN IF NOT EXISTS tipo text;
ALTER TABLE produtos ADD COLUMN IF NOT EXISTS publico text;
ALTER TABLE produtos ADD COLUMN IF NOT EXISTS desconto_percentual smallint;
ALTER TABLE produtos ADD COLUMN IF NOT EXISTS cor_armacao text;
ALTER TABLE produtos ADD COLUMN IF NOT EXISTS cor_lente text;
ALTER TABLE produtos ADD COLUMN IF NOT EXISTS material text;
ALTER TABLE produtos ADD COLUMN IF NOT EXISTS medida_frente_mm numeric(5,1);
ALTER TABLE produtos ADD COLUMN IF NOT EXISTS medida_haste_mm numeric(5,1);
ALTER TABLE produtos ADD COLUMN IF NOT EXISTS medida_ponte_mm numeric(5,1);
ALTER TABLE produtos ADD COLUMN IF NOT EXISTS foto_frente_chave text;
ALTER TABLE produtos ADD COLUMN IF NOT EXISTS foto_lado_chave text;
ALTER TABLE produtos ADD COLUMN IF NOT EXISTS glb_chave text;
ALTER TABLE produtos ADD COLUMN IF NOT EXISTS glb_tamanho_bytes bigint;
ALTER TABLE produtos ADD COLUMN IF NOT EXISTS atualizado_em timestamptz NOT NULL DEFAULT now();

ALTER TABLE produtos DROP COLUMN IF EXISTS glb_url;

-- Checks na tabela produtos
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'produtos_preco_centavos_check'
  ) THEN
    ALTER TABLE produtos ADD CONSTRAINT produtos_preco_centavos_check
      CHECK (preco_centavos IS NULL OR preco_centavos >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'produtos_publico_check'
  ) THEN
    ALTER TABLE produtos ADD CONSTRAINT produtos_publico_check
      CHECK (publico IS NULL OR publico IN ('masculino', 'feminino', 'unissex'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'produtos_desconto_percentual_check'
  ) THEN
    ALTER TABLE produtos ADD CONSTRAINT produtos_desconto_percentual_check
      CHECK (desconto_percentual IS NULL OR (desconto_percentual >= 0 AND desconto_percentual <= 100));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'produtos_medida_frente_check'
  ) THEN
    ALTER TABLE produtos ADD CONSTRAINT produtos_medida_frente_check
      CHECK (medida_frente_mm IS NULL OR (medida_frente_mm > 0 AND medida_frente_mm <= 300));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'produtos_medida_haste_check'
  ) THEN
    ALTER TABLE produtos ADD CONSTRAINT produtos_medida_haste_check
      CHECK (medida_haste_mm IS NULL OR (medida_haste_mm > 0 AND medida_haste_mm <= 300));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'produtos_medida_ponte_check'
  ) THEN
    ALTER TABLE produtos ADD CONSTRAINT produtos_medida_ponte_check
      CHECK (medida_ponte_mm IS NULL OR (medida_ponte_mm > 0 AND medida_ponte_mm <= 300));
  END IF;
END $$;

-- 2. Alteracoes na tabela produto_fotos
ALTER TABLE produto_fotos DROP COLUMN IF EXISTS url;
ALTER TABLE produto_fotos ADD COLUMN IF NOT EXISTS chave text;
ALTER TABLE produto_fotos ADD COLUMN IF NOT EXISTS ordem smallint NOT NULL DEFAULT 0;

-- 3. Alteracoes na tabela configuracoes_loja
ALTER TABLE configuracoes_loja ADD COLUMN IF NOT EXISTS mostrar_preco boolean NOT NULL DEFAULT true;
ALTER TABLE configuracoes_loja ADD COLUMN IF NOT EXISTS mostrar_desconto boolean NOT NULL DEFAULT true;
ALTER TABLE configuracoes_loja ADD COLUMN IF NOT EXISTS frete_ativo boolean NOT NULL DEFAULT false;
ALTER TABLE configuracoes_loja ADD COLUMN IF NOT EXISTS frete_regiao text;
ALTER TABLE configuracoes_loja ADD COLUMN IF NOT EXISTS logo_chave text;

ALTER TABLE configuracoes_loja DROP COLUMN IF EXISTS logo_url;

ALTER TABLE configuracoes_loja ALTER COLUMN cor_principal SET DEFAULT '#002BFD';
ALTER TABLE configuracoes_loja ALTER COLUMN layout SET DEFAULT 'classico';
ALTER TABLE configuracoes_loja ALTER COLUMN mensagem_quero_este SET DEFAULT 'Olá! Tenho interesse neste modelo.';

UPDATE configuracoes_loja SET cor_principal = '#002BFD' WHERE cor_principal IS NULL;
UPDATE configuracoes_loja SET layout = 'classico' WHERE layout IS NULL;
UPDATE configuracoes_loja SET mensagem_quero_este = 'Olá! Tenho interesse neste modelo.' WHERE mensagem_quero_este IS NULL;

-- 4. Trigger de limite de produtos por plano
CREATE OR REPLACE FUNCTION verificar_limite_produtos()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_plano text;
  v_limite int;
  v_total int;
BEGIN
  SELECT plano INTO v_plano
  FROM lojas
  WHERE id = NEW.loja_id;

  v_limite := CASE v_plano
    WHEN 'essencial' THEN 20
    WHEN 'profissional' THEN 60
    WHEN 'rede' THEN 150
    ELSE NULL
  END;

  IF v_limite IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtext(NEW.loja_id::text));

    SELECT count(*) INTO v_total
    FROM produtos
    WHERE loja_id = NEW.loja_id;

    IF v_total >= v_limite THEN
      RAISE EXCEPTION 'limite_do_plano' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_limite_produtos ON produtos;
CREATE TRIGGER trigger_limite_produtos
  BEFORE INSERT ON produtos
  FOR EACH ROW
  EXECUTE FUNCTION verificar_limite_produtos();

-- 5. Trigger de limite de fotos por produto (maximo 8) e verificacao de posse do produto
CREATE OR REPLACE FUNCTION verificar_limite_fotos_produto()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_total int;
BEGIN
  -- Confere se o produto pertence a mesma loja
  IF NOT EXISTS (
    SELECT 1 FROM produtos
    WHERE id = NEW.produto_id AND loja_id = NEW.loja_id
  ) THEN
    RAISE EXCEPTION 'produto_nao_encontrado' USING ERRCODE = 'P0001';
  END IF;

  SELECT count(*) INTO v_total
  FROM produto_fotos
  WHERE produto_id = NEW.produto_id;

  IF v_total >= 8 THEN
    RAISE EXCEPTION 'limite_fotos' USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_limite_fotos_produto ON produto_fotos;
CREATE TRIGGER trigger_limite_fotos_produto
  BEFORE INSERT ON produto_fotos
  FOR EACH ROW
  EXECUTE FUNCTION verificar_limite_fotos_produto();

-- 6. Permissoes para o papel provotica_app
REVOKE ALL ON FUNCTION verificar_limite_produtos() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION verificar_limite_produtos() TO provotica_app;

REVOKE ALL ON FUNCTION verificar_limite_fotos_produto() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION verificar_limite_fotos_produto() TO provotica_app;
