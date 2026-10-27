-- 012_plano_vitrine.sql — Planos e creditos do modelo de docs/decisoes/planos.md
-- Plano Vitrine (mensal e anual) sem limite de armacoes; creditos de 3D so por boas-vindas e compra.
-- Idempotente: roda depois de 006, 008 e 010 a cada execucao e prevalece sobre elas.

-- 1. Planos: vitrine e vitrine_anual
ALTER TABLE lojas DROP CONSTRAINT IF EXISTS lojas_plano_check;
UPDATE lojas SET plano = 'vitrine' WHERE plano NOT IN ('vitrine', 'vitrine_anual');
ALTER TABLE lojas ALTER COLUMN plano SET DEFAULT 'vitrine';
ALTER TABLE lojas ADD CONSTRAINT lojas_plano_check CHECK (plano IN ('vitrine', 'vitrine_anual'));

UPDATE assinaturas SET plano_id = 'vitrine' WHERE plano_id NOT IN ('vitrine', 'vitrine_anual');
UPDATE assinaturas SET plano_pendente_id = NULL
  WHERE plano_pendente_id IS NOT NULL AND plano_pendente_id NOT IN ('vitrine', 'vitrine_anual');
UPDATE cobrancas SET plano_id = 'vitrine'
  WHERE plano_id IS NOT NULL AND plano_id NOT IN ('vitrine', 'vitrine_anual');

-- criar_loja valida o plano informado (redefine a versao da 006 trocando so a lista de planos)
DO $$
DECLARE
  v_def text;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO v_def
  FROM pg_proc p
  WHERE p.proname = 'criar_loja' AND p.pronamespace = 'public'::regnamespace
  LIMIT 1;

  IF v_def IS NOT NULL AND position('''essencial''' in v_def) > 0 THEN
    v_def := replace(
      v_def,
      'p_plano NOT IN (''essencial'', ''profissional'', ''rede'', ''ilimitado'')',
      'p_plano NOT IN (''vitrine'', ''vitrine_anual'')'
    );
    v_def := replace(v_def, '''essencial''', '''vitrine''');
    EXECUTE v_def;
  END IF;
END $$;

-- 2. Armacoes ilimitadas: o trigger da 008 deixa de existir
DROP TRIGGER IF EXISTS trigger_limite_produtos ON produtos;
DROP FUNCTION IF EXISTS verificar_limite_produtos();

-- 3. Creditos: origem boas_vindas ou pack; tipos boas_vindas, compra_pack, consumo, devolucao, expiracao
ALTER TABLE creditos_movimentos DROP CONSTRAINT IF EXISTS creditos_movimentos_origem_check;
ALTER TABLE creditos_movimentos DROP CONSTRAINT IF EXISTS creditos_movimentos_tipo_check;

UPDATE creditos_movimentos SET origem = 'boas_vindas' WHERE origem = 'plano';
UPDATE creditos_movimentos SET tipo = 'boas_vindas' WHERE tipo = 'inclusao_plano';
UPDATE creditos_movimentos SET tipo = 'expiracao' WHERE tipo IN ('encerramento_plano', 'expiracao_pack');

ALTER TABLE creditos_movimentos ADD CONSTRAINT creditos_movimentos_origem_check
  CHECK (origem IN ('boas_vindas', 'pack'));
ALTER TABLE creditos_movimentos ADD CONSTRAINT creditos_movimentos_tipo_check
  CHECK (tipo IN ('boas_vindas', 'compra_pack', 'consumo', 'devolucao', 'expiracao'));

-- 4. Debito: boas-vindas primeiro (vencem antes), depois os comprados
DROP FUNCTION IF EXISTS creditos_debitar(uuid, int, text, text);
CREATE FUNCTION creditos_debitar(
  p_loja uuid,
  p_qtd int,
  p_ref text,
  p_chave text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_usados_boas_vindas int := 0;
  v_usados_pack int := 0;
  v_saldo_boas_vindas int := 0;
  v_saldo_pack int := 0;
BEGIN
  IF p_qtd <= 0 THEN
    RAISE EXCEPTION 'quantidade_invalida' USING ERRCODE = 'P0001';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(p_loja::text));

  IF p_chave IS NOT NULL AND EXISTS (
    SELECT 1 FROM creditos_movimentos
    WHERE loja_id = p_loja AND (chave = p_chave OR chave LIKE p_chave || ':%')
  ) THEN
    SELECT
      COALESCE(SUM(CASE WHEN origem = 'boas_vindas' THEN -quantidade ELSE 0 END), 0)::int,
      COALESCE(SUM(CASE WHEN origem = 'pack' THEN -quantidade ELSE 0 END), 0)::int
    INTO v_usados_boas_vindas, v_usados_pack
    FROM creditos_movimentos
    WHERE loja_id = p_loja AND (chave = p_chave OR chave LIKE p_chave || ':%');

    RETURN jsonb_build_object(
      'ok', true,
      'usados_boas_vindas', v_usados_boas_vindas,
      'usados_pack', v_usados_pack
    );
  END IF;

  SELECT GREATEST(0, COALESCE(SUM(quantidade), 0)::int) INTO v_saldo_boas_vindas
  FROM creditos_movimentos
  WHERE loja_id = p_loja AND origem = 'boas_vindas';

  SELECT GREATEST(0, COALESCE(SUM(quantidade), 0)::int) INTO v_saldo_pack
  FROM creditos_movimentos
  WHERE loja_id = p_loja AND origem = 'pack';

  IF (v_saldo_boas_vindas + v_saldo_pack) < p_qtd THEN
    RAISE EXCEPTION 'saldo_insuficiente' USING ERRCODE = 'P0001';
  END IF;

  v_usados_boas_vindas := LEAST(v_saldo_boas_vindas, p_qtd);
  v_usados_pack := p_qtd - v_usados_boas_vindas;

  IF v_usados_boas_vindas > 0 AND v_usados_pack = 0 THEN
    INSERT INTO creditos_movimentos (loja_id, origem, tipo, quantidade, referencia, chave)
    VALUES (p_loja, 'boas_vindas', 'consumo', -v_usados_boas_vindas, p_ref, p_chave);
  ELSIF v_usados_boas_vindas = 0 AND v_usados_pack > 0 THEN
    INSERT INTO creditos_movimentos (loja_id, origem, tipo, quantidade, referencia, chave)
    VALUES (p_loja, 'pack', 'consumo', -v_usados_pack, p_ref, p_chave);
  ELSIF v_usados_boas_vindas > 0 AND v_usados_pack > 0 THEN
    INSERT INTO creditos_movimentos (loja_id, origem, tipo, quantidade, referencia, chave)
    VALUES (p_loja, 'boas_vindas', 'consumo', -v_usados_boas_vindas, p_ref, p_chave || ':boas_vindas');
    INSERT INTO creditos_movimentos (loja_id, origem, tipo, quantidade, referencia, chave)
    VALUES (p_loja, 'pack', 'consumo', -v_usados_pack, p_ref, p_chave || ':pack');
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'usados_boas_vindas', v_usados_boas_vindas,
    'usados_pack', v_usados_pack
  );
END;
$$;

-- 5. Cancelar nao mexe mais nos creditos: cada lote vence pela propria validade
DROP FUNCTION IF EXISTS creditos_encerrar_plano(uuid, text);

-- 6. Expiracao por lote, nas duas origens. Os mais antigos sao gastos primeiro, entao o que
--    sobra de um lote vencido e o saldo da origem menos o que ainda pertence aos lotes validos.
DROP FUNCTION IF EXISTS creditos_expirar_packs(timestamptz);
CREATE OR REPLACE FUNCTION creditos_expirar(
  p_agora timestamptz DEFAULT now()
)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_alvo record;
  v_saldo int;
  v_validos int;
  v_expirar int;
  v_total int := 0;
BEGIN
  FOR v_alvo IN
    SELECT DISTINCT loja_id, origem
    FROM creditos_movimentos
    WHERE quantidade > 0
      AND expira_em IS NOT NULL
      AND expira_em <= p_agora
  LOOP
    PERFORM pg_advisory_xact_lock(hashtext(v_alvo.loja_id::text));

    SELECT GREATEST(0, COALESCE(SUM(quantidade), 0)::int) INTO v_saldo
    FROM creditos_movimentos
    WHERE loja_id = v_alvo.loja_id AND origem = v_alvo.origem;

    SELECT COALESCE(SUM(quantidade), 0)::int INTO v_validos
    FROM creditos_movimentos
    WHERE loja_id = v_alvo.loja_id
      AND origem = v_alvo.origem
      AND tipo IN ('boas_vindas', 'compra_pack')
      AND (expira_em IS NULL OR expira_em > p_agora);

    v_expirar := GREATEST(0, v_saldo - v_validos);

    IF v_expirar > 0 THEN
      INSERT INTO creditos_movimentos (loja_id, origem, tipo, quantidade, referencia, criado_em)
      VALUES (v_alvo.loja_id, v_alvo.origem, 'expiracao', -v_expirar, 'expiracao', p_agora);
      v_total := v_total + v_expirar;
    END IF;
  END LOOP;

  RETURN v_total;
END;
$$;

-- 7. Funcoes atomicas continuam fora do alcance do papel do app
REVOKE ALL ON FUNCTION creditos_debitar(uuid, int, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION creditos_expirar(timestamptz) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'provotica_app') THEN
    REVOKE ALL ON FUNCTION creditos_debitar(uuid, int, text, text) FROM provotica_app;
    REVOKE ALL ON FUNCTION creditos_expirar(timestamptz) FROM provotica_app;
  END IF;
END $$;
