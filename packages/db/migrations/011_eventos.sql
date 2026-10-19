-- 011_eventos.sql: Fase 6 - Eventos anonimos e metricas agregadas por dia
-- Idempotente: CREATE TABLE IF NOT EXISTS, DROP POLICY IF EXISTS, CREATE OR REPLACE FUNCTION

-- 1. Tabela agregada por dia (sem IP, sem user agent, sem sessao, sem imagem, sem hora exata)
CREATE TABLE IF NOT EXISTS eventos_dia (
  loja_id uuid NOT NULL REFERENCES lojas(id) ON DELETE CASCADE,
  dia date NOT NULL,
  tipo text NOT NULL,
  produto_id uuid REFERENCES produtos(id) ON DELETE CASCADE,
  termo text,
  quantidade int NOT NULL DEFAULT 1
);

-- Constraint de tipos permitidos
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'eventos_dia_tipo_check') THEN
    ALTER TABLE eventos_dia ADD CONSTRAINT eventos_dia_tipo_check
      CHECK (tipo IN (
        'visita',
        'produto_visto',
        'prova_camera',
        'prova_foto',
        'quero_este',
        'favorito',
        'compartilhamento',
        'busca_sem_resultado'
      ));
  END IF;
END $$;

-- 2. Indices
-- Unico por (loja_id, dia, tipo, coalesce(produto_id), coalesce(termo))
CREATE UNIQUE INDEX IF NOT EXISTS idx_eventos_dia_unico
ON eventos_dia (
  loja_id,
  dia,
  tipo,
  (COALESCE(produto_id, '00000000-0000-0000-0000-000000000000'::uuid)),
  (COALESCE(termo, ''))
);

-- Indice para consultas por periodo da loja
CREATE INDEX IF NOT EXISTS idx_eventos_dia_loja_dia
ON eventos_dia (loja_id, dia);

-- 3. RLS FORCE e politicas de isolamento
ALTER TABLE eventos_dia ENABLE ROW LEVEL SECURITY;
ALTER TABLE eventos_dia FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS eventos_dia_isolamento ON eventos_dia;
CREATE POLICY eventos_dia_isolamento ON eventos_dia
  FOR SELECT
  USING (loja_id = NULLIF(current_setting('app.loja_id', true), '')::uuid);

-- Permissoes do papel provotica_app
-- Apenas SELECT sob RLS. Escrita direta negada.
REVOKE ALL ON eventos_dia FROM PUBLIC;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON eventos_dia FROM provotica_app;
GRANT SELECT ON eventos_dia TO provotica_app;

-- 4. Funcao atomica SECURITY DEFINER: registrar_evento
-- Valida tipo; produto precisa pertencer a loja senao ignora; termo apenas em busca_sem_resultado
-- Upsert somando 1 na quantidade
CREATE OR REPLACE FUNCTION registrar_evento(
  p_loja uuid,
  p_tipo text,
  p_produto uuid DEFAULT NULL,
  p_termo text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_dia date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_termo text := NULL;
  v_produto uuid := p_produto;
BEGIN
  -- Valida tipo obrigatorio
  IF p_tipo IS NULL OR p_tipo NOT IN (
    'visita',
    'produto_visto',
    'prova_camera',
    'prova_foto',
    'quero_este',
    'favorito',
    'compartilhamento',
    'busca_sem_resultado'
  ) THEN
    RAISE EXCEPTION 'tipo_invalido: %', p_tipo;
  END IF;

  -- Valida se a loja existe
  IF p_loja IS NULL OR NOT EXISTS (SELECT 1 FROM lojas WHERE id = p_loja) THEN
    RETURN;
  END IF;

  -- Produto precisa pertencer a loja, senao ignora
  IF v_produto IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM produtos WHERE id = v_produto AND loja_id = p_loja) THEN
      RETURN;
    END IF;
  END IF;

  -- Regras para o termo (apenas em busca_sem_resultado)
  IF p_tipo = 'busca_sem_resultado' THEN
    IF p_termo IS NULL THEN
      RAISE EXCEPTION 'termo_obrigatorio';
    END IF;
    v_termo := lower(trim(p_termo));
    IF length(v_termo) < 3 OR length(v_termo) > 60 THEN
      RAISE EXCEPTION 'termo_invalido: tamanho deve ser entre 3 e 60 caracteres';
    END IF;
    IF v_termo LIKE '%@%' THEN
      RAISE EXCEPTION 'termo_invalido: contem arroba';
    END IF;
    IF length(regexp_replace(v_termo, '[^0-9]', '', 'g')) >= 6 THEN
      RAISE EXCEPTION 'termo_invalido: contem 6 ou mais digitos';
    END IF;
    v_produto := NULL;
  ELSE
    v_termo := NULL;
  END IF;

  -- Upsert somando 1
  INSERT INTO eventos_dia (
    loja_id,
    dia,
    tipo,
    produto_id,
    termo,
    quantidade
  )
  VALUES (
    p_loja,
    v_dia,
    p_tipo,
    v_produto,
    v_termo,
    1
  )
  ON CONFLICT (
    loja_id,
    dia,
    tipo,
    (COALESCE(produto_id, '00000000-0000-0000-0000-000000000000'::uuid)),
    (COALESCE(termo, ''))
  )
  DO UPDATE SET quantidade = eventos_dia.quantidade + 1;
END;
$$;

-- 5. Funcao atomica SECURITY DEFINER: eventos_limpar_antigos
-- Apaga registros com mais de 400 dias
CREATE OR REPLACE FUNCTION eventos_limpar_antigos()
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_deletados int;
BEGIN
  DELETE FROM eventos_dia
  WHERE dia < ((now() AT TIME ZONE 'America/Sao_Paulo')::date - 400);

  GET DIAGNOSTICS v_deletados = ROW_COUNT;
  RETURN v_deletados;
END;
$$;

-- 6. Permissoes das funcoes para provotica_app
REVOKE ALL ON FUNCTION registrar_evento(uuid, text, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION registrar_evento(uuid, text, uuid, text) TO provotica_app;

REVOKE ALL ON FUNCTION eventos_limpar_antigos() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION eventos_limpar_antigos() TO provotica_app;
