-- 010_cobranca.sql: Fase 5 - Cobranca, assinaturas, creditos e webhooks
-- Idempotente: CREATE TABLE IF NOT EXISTS, DROP POLICY IF EXISTS, CREATE OR REPLACE FUNCTION, INSERT ... WHERE NOT EXISTS

-- 1. Tabela assinaturas
CREATE TABLE IF NOT EXISTS assinaturas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loja_id uuid UNIQUE NOT NULL REFERENCES lojas(id) ON DELETE CASCADE,
  plano_id text NOT NULL,
  forma_pagamento text NOT NULL,
  status text NOT NULL,
  gateway_assinatura_id text,
  gateway_cliente_id text,
  periodo_inicio timestamptz,
  periodo_fim timestamptz,
  proxima_cobranca_em timestamptz,
  cancelar_no_fim_do_ciclo boolean NOT NULL DEFAULT false,
  cancelada_em timestamptz,
  plano_pendente_id text,
  atraso_desde timestamptz,
  fora_do_ar_em timestamptz,
  primeira_cobranca_paga_em timestamptz,
  creditos_plano_entregues boolean NOT NULL DEFAULT false,
  criada_em timestamptz NOT NULL DEFAULT now(),
  atualizada_em timestamptz NOT NULL DEFAULT now()
);

-- 2. Tabela cobrancas
CREATE TABLE IF NOT EXISTS cobrancas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loja_id uuid NOT NULL REFERENCES lojas(id) ON DELETE CASCADE,
  tipo text NOT NULL,
  gateway_id text UNIQUE,
  valor_centavos int NOT NULL,
  status text NOT NULL,
  vencimento_em timestamptz,
  expira_em timestamptz,
  paga_em timestamptz,
  pack_qtd int,
  plano_id text,
  br_code text,
  br_code_imagem text,
  externo_id text UNIQUE,
  criada_em timestamptz NOT NULL DEFAULT now()
);

-- 3. Tabela webhook_eventos
CREATE TABLE IF NOT EXISTS webhook_eventos (
  id text PRIMARY KEY,
  tipo text NOT NULL,
  recebido_em timestamptz NOT NULL DEFAULT now(),
  processado_em timestamptz,
  resultado text,
  erro text
);

-- 4. Tabela creditos_movimentos
CREATE TABLE IF NOT EXISTS creditos_movimentos (
  id bigserial PRIMARY KEY,
  loja_id uuid NOT NULL REFERENCES lojas(id) ON DELETE CASCADE,
  origem text NOT NULL,
  tipo text NOT NULL,
  quantidade int NOT NULL,
  referencia text,
  chave text UNIQUE,
  expira_em timestamptz,
  criado_em timestamptz NOT NULL DEFAULT now()
);

-- 5. Tabela reembolso_pedidos
CREATE TABLE IF NOT EXISTS reembolso_pedidos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loja_id uuid NOT NULL REFERENCES lojas(id) ON DELETE CASCADE,
  cobranca_id uuid NOT NULL REFERENCES cobrancas(id) ON DELETE CASCADE,
  motivo text NOT NULL,
  status text NOT NULL DEFAULT 'pendente',
  criado_em timestamptz NOT NULL DEFAULT now()
);

-- 6. Tabela avisos
CREATE TABLE IF NOT EXISTS avisos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loja_id uuid NOT NULL REFERENCES lojas(id) ON DELETE CASCADE,
  tipo text NOT NULL,
  referencia text NOT NULL,
  criado_em timestamptz NOT NULL DEFAULT now()
);

-- 7. Tabela emails_saida
CREATE TABLE IF NOT EXISTS emails_saida (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loja_id uuid REFERENCES lojas(id) ON DELETE SET NULL,
  para text NOT NULL,
  assunto text NOT NULL,
  corpo text NOT NULL,
  enviado_em timestamptz,
  driver text,
  criada_em timestamptz NOT NULL DEFAULT now()
);

-- Checks e constraints adicionais
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'assinaturas_forma_pagamento_check') THEN
    ALTER TABLE assinaturas ADD CONSTRAINT assinaturas_forma_pagamento_check
      CHECK (forma_pagamento IN ('cartao', 'pix', 'cortesia'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'assinaturas_status_check') THEN
    ALTER TABLE assinaturas ADD CONSTRAINT assinaturas_status_check
      CHECK (status IN ('aguardando_pagamento', 'ativa', 'em_atraso', 'cancelamento_agendado', 'cancelada'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cobrancas_tipo_check') THEN
    ALTER TABLE cobrancas ADD CONSTRAINT cobrancas_tipo_check
      CHECK (tipo IN ('assinatura', 'mensalidade_pix', 'pack'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cobrancas_status_check') THEN
    ALTER TABLE cobrancas ADD CONSTRAINT cobrancas_status_check
      CHECK (status IN ('pendente', 'paga', 'expirada', 'falhou', 'reembolsada'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'creditos_movimentos_origem_check') THEN
    ALTER TABLE creditos_movimentos ADD CONSTRAINT creditos_movimentos_origem_check
      CHECK (origem IN ('plano', 'pack'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'creditos_movimentos_tipo_check') THEN
    ALTER TABLE creditos_movimentos ADD CONSTRAINT creditos_movimentos_tipo_check
      CHECK (tipo IN ('inclusao_plano', 'compra_pack', 'consumo', 'devolucao', 'encerramento_plano', 'expiracao_pack'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reembolso_pedidos_status_check') THEN
    ALTER TABLE reembolso_pedidos ADD CONSTRAINT reembolso_pedidos_status_check
      CHECK (status IN ('pendente', 'feito', 'negado'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'avisos_loja_tipo_referencia_key') THEN
    ALTER TABLE avisos ADD CONSTRAINT avisos_loja_tipo_referencia_key
      UNIQUE (loja_id, tipo, referencia);
  END IF;
END $$;

-- Indices uteis
CREATE INDEX IF NOT EXISTS idx_assinaturas_loja_id ON assinaturas(loja_id);
CREATE INDEX IF NOT EXISTS idx_assinaturas_status ON assinaturas(status);
CREATE INDEX IF NOT EXISTS idx_assinaturas_gateway_assinatura_id ON assinaturas(gateway_assinatura_id);

CREATE INDEX IF NOT EXISTS idx_cobrancas_loja_id ON cobrancas(loja_id);
CREATE INDEX IF NOT EXISTS idx_cobrancas_status ON cobrancas(status);
CREATE INDEX IF NOT EXISTS idx_cobrancas_gateway_id ON cobrancas(gateway_id);
CREATE INDEX IF NOT EXISTS idx_cobrancas_externo_id ON cobrancas(externo_id);

CREATE INDEX IF NOT EXISTS idx_webhook_eventos_processado_em ON webhook_eventos(processado_em);

CREATE INDEX IF NOT EXISTS idx_creditos_movimentos_loja_origem ON creditos_movimentos(loja_id, origem);
CREATE INDEX IF NOT EXISTS idx_creditos_movimentos_chave ON creditos_movimentos(chave);
CREATE INDEX IF NOT EXISTS idx_creditos_movimentos_expira_em ON creditos_movimentos(expira_em);

CREATE INDEX IF NOT EXISTS idx_reembolso_pedidos_loja_id ON reembolso_pedidos(loja_id);
CREATE INDEX IF NOT EXISTS idx_reembolso_pedidos_cobranca_id ON reembolso_pedidos(cobranca_id);

CREATE INDEX IF NOT EXISTS idx_avisos_loja_id ON avisos(loja_id);
CREATE INDEX IF NOT EXISTS idx_emails_saida_loja_id ON emails_saida(loja_id);

-- 8. Migracao de legado: cria assinatura cortesia para lojas existentes sem assinatura
INSERT INTO assinaturas (
  loja_id,
  plano_id,
  forma_pagamento,
  status,
  periodo_inicio,
  periodo_fim,
  proxima_cobranca_em,
  cancelar_no_fim_do_ciclo,
  creditos_plano_entregues
)
SELECT
  l.id,
  COALESCE(l.plano, 'essencial'),
  'cortesia',
  'ativa',
  l.criada_em,
  now() + interval '100 years',
  now() + interval '100 years',
  false,
  true
FROM lojas l
WHERE NOT EXISTS (
  SELECT 1 FROM assinaturas a WHERE a.loja_id = l.id
);

-- 9. RLS FORCE e Politicas de Isolamento
ALTER TABLE assinaturas ENABLE ROW LEVEL SECURITY;
ALTER TABLE assinaturas FORCE ROW LEVEL SECURITY;

ALTER TABLE cobrancas ENABLE ROW LEVEL SECURITY;
ALTER TABLE cobrancas FORCE ROW LEVEL SECURITY;

ALTER TABLE creditos_movimentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE creditos_movimentos FORCE ROW LEVEL SECURITY;

ALTER TABLE reembolso_pedidos ENABLE ROW LEVEL SECURITY;
ALTER TABLE reembolso_pedidos FORCE ROW LEVEL SECURITY;

ALTER TABLE avisos ENABLE ROW LEVEL SECURITY;
ALTER TABLE avisos FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS assinatura_isolamento ON assinaturas;
CREATE POLICY assinatura_isolamento ON assinaturas
  FOR SELECT
  USING (loja_id = NULLIF(current_setting('app.loja_id', true), '')::uuid);

DROP POLICY IF EXISTS cobranca_isolamento ON cobrancas;
CREATE POLICY cobranca_isolamento ON cobrancas
  FOR SELECT
  USING (loja_id = NULLIF(current_setting('app.loja_id', true), '')::uuid);

DROP POLICY IF EXISTS credito_movimento_isolamento ON creditos_movimentos;
CREATE POLICY credito_movimento_isolamento ON creditos_movimentos
  FOR SELECT
  USING (loja_id = NULLIF(current_setting('app.loja_id', true), '')::uuid);

DROP POLICY IF EXISTS reembolso_pedido_isolamento ON reembolso_pedidos;
CREATE POLICY reembolso_pedido_isolamento ON reembolso_pedidos
  FOR SELECT
  USING (loja_id = NULLIF(current_setting('app.loja_id', true), '')::uuid);

DROP POLICY IF EXISTS aviso_isolamento ON avisos;
CREATE POLICY aviso_isolamento ON avisos
  FOR SELECT
  USING (loja_id = NULLIF(current_setting('app.loja_id', true), '')::uuid);

-- Permissoes do papel provotica_app
-- Apenas SELECT nas tabelas com RLS; sem INSERT, UPDATE ou DELETE
REVOKE ALL ON assinaturas, cobrancas, creditos_movimentos, reembolso_pedidos, avisos FROM PUBLIC;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON assinaturas, cobrancas, creditos_movimentos, reembolso_pedidos, avisos FROM provotica_app;
GRANT SELECT ON assinaturas, cobrancas, creditos_movimentos, reembolso_pedidos, avisos TO provotica_app;

-- webhook_eventos e emails_saida sem acesso ao provotica_app
REVOKE ALL ON webhook_eventos, emails_saida FROM PUBLIC;
REVOKE ALL ON webhook_eventos, emails_saida FROM provotica_app;

-- 10. Funcoes SQL Atomicas

-- creditos_creditar: false se a chave ja existia (idempotencia)
CREATE OR REPLACE FUNCTION creditos_creditar(
  p_loja uuid,
  p_origem text,
  p_qtd int,
  p_tipo text,
  p_ref text DEFAULT NULL,
  p_chave text DEFAULT NULL,
  p_expira timestamptz DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF p_chave IS NOT NULL AND EXISTS (
    SELECT 1 FROM creditos_movimentos WHERE chave = p_chave
  ) THEN
    RETURN false;
  END IF;

  INSERT INTO creditos_movimentos (
    loja_id,
    origem,
    tipo,
    quantidade,
    referencia,
    chave,
    expira_em,
    criado_em
  )
  VALUES (
    p_loja,
    p_origem,
    p_tipo,
    p_qtd,
    p_ref,
    p_chave,
    p_expira,
    now()
  );

  RETURN true;
EXCEPTION
  WHEN unique_violation THEN
    RETURN false;
END;
$$;

-- creditos_debitar: advisory lock por loja, plano primeiro, erro saldo_insuficiente, idempotente pela chave
CREATE OR REPLACE FUNCTION creditos_debitar(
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
  v_usados_plano int := 0;
  v_usados_pack int := 0;
  v_saldo_plano int := 0;
  v_saldo_pack int := 0;
BEGIN
  IF p_qtd <= 0 THEN
    RAISE EXCEPTION 'quantidade_invalida' USING ERRCODE = 'P0001';
  END IF;

  -- Advisory lock no nivel da transacao para serializar debitos da mesma loja
  PERFORM pg_advisory_xact_lock(hashtext(p_loja::text));

  -- Idempotencia: se a chave ja foi processada para esta loja
  IF p_chave IS NOT NULL AND EXISTS (
    SELECT 1 FROM creditos_movimentos
    WHERE loja_id = p_loja AND (chave = p_chave OR chave LIKE p_chave || ':%')
  ) THEN
    SELECT
      COALESCE(SUM(CASE WHEN origem = 'plano' THEN -quantidade ELSE 0 END), 0)::int,
      COALESCE(SUM(CASE WHEN origem = 'pack' THEN -quantidade ELSE 0 END), 0)::int
    INTO v_usados_plano, v_usados_pack
    FROM creditos_movimentos
    WHERE loja_id = p_loja AND (chave = p_chave OR chave LIKE p_chave || ':%');

    RETURN jsonb_build_object(
      'ok', true,
      'usados_plano', v_usados_plano,
      'usados_pack', v_usados_pack
    );
  END IF;

  -- Calcula saldos atuais
  SELECT GREATEST(0, COALESCE(SUM(quantidade), 0)::int) INTO v_saldo_plano
  FROM creditos_movimentos
  WHERE loja_id = p_loja AND origem = 'plano';

  SELECT GREATEST(0, COALESCE(SUM(quantidade), 0)::int) INTO v_saldo_pack
  FROM creditos_movimentos
  WHERE loja_id = p_loja AND origem = 'pack';

  IF (v_saldo_plano + v_saldo_pack) < p_qtd THEN
    RAISE EXCEPTION 'saldo_insuficiente' USING ERRCODE = 'P0001';
  END IF;

  -- Plano primeiro, depois pack
  v_usados_plano := LEAST(v_saldo_plano, p_qtd);
  v_usados_pack := p_qtd - v_usados_plano;

  IF v_usados_plano > 0 AND v_usados_pack = 0 THEN
    INSERT INTO creditos_movimentos (loja_id, origem, tipo, quantidade, referencia, chave)
    VALUES (p_loja, 'plano', 'consumo', -v_usados_plano, p_ref, p_chave);
  ELSIF v_usados_plano = 0 AND v_usados_pack > 0 THEN
    INSERT INTO creditos_movimentos (loja_id, origem, tipo, quantidade, referencia, chave)
    VALUES (p_loja, 'pack', 'consumo', -v_usados_pack, p_ref, p_chave);
  ELSIF v_usados_plano > 0 AND v_usados_pack > 0 THEN
    INSERT INTO creditos_movimentos (loja_id, origem, tipo, quantidade, referencia, chave)
    VALUES (p_loja, 'plano', 'consumo', -v_usados_plano, p_ref, p_chave || ':plano');
    INSERT INTO creditos_movimentos (loja_id, origem, tipo, quantidade, referencia, chave)
    VALUES (p_loja, 'pack', 'consumo', -v_usados_pack, p_ref, p_chave || ':pack');
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'usados_plano', v_usados_plano,
    'usados_pack', v_usados_pack
  );
END;
$$;

-- creditos_devolver: devolve para as mesmas origens do debito; idempotente; so devolve uma vez
CREATE OR REPLACE FUNCTION creditos_devolver(
  p_loja uuid,
  p_chave_debito text,
  p_chave text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_rec record;
  v_devolvidos int := 0;
  v_total_movs int := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(p_loja::text));

  -- Idempotencia e devolucao unica
  IF EXISTS (
    SELECT 1 FROM creditos_movimentos
    WHERE loja_id = p_loja
      AND tipo = 'devolucao'
      AND (
        chave = p_chave
        OR chave LIKE p_chave || ':%'
        OR referencia = p_chave_debito
      )
  ) THEN
    RETURN false;
  END IF;

  SELECT count(*) INTO v_total_movs
  FROM creditos_movimentos
  WHERE loja_id = p_loja
    AND tipo = 'consumo'
    AND (chave = p_chave_debito OR chave LIKE p_chave_debito || ':%');

  IF v_total_movs = 0 THEN
    RETURN false;
  END IF;

  FOR v_rec IN
    SELECT origem, -quantidade AS qtd
    FROM creditos_movimentos
    WHERE loja_id = p_loja
      AND tipo = 'consumo'
      AND (chave = p_chave_debito OR chave LIKE p_chave_debito || ':%')
  LOOP
    IF v_rec.qtd > 0 THEN
      INSERT INTO creditos_movimentos (
        loja_id,
        origem,
        tipo,
        quantidade,
        referencia,
        chave,
        criado_em
      )
      VALUES (
        p_loja,
        v_rec.origem,
        'devolucao',
        v_rec.qtd,
        p_chave_debito,
        CASE
          WHEN v_total_movs > 1 THEN p_chave || ':' || v_rec.origem
          ELSE p_chave
        END,
        now()
      );
      v_devolvidos := v_devolvidos + 1;
    END IF;
  END LOOP;

  RETURN v_devolvidos > 0;
EXCEPTION
  WHEN unique_violation THEN
    RETURN false;
END;
$$;

-- creditos_encerrar_plano: zera o saldo de plano e define expira_em = now()+12 meses nos packs sem expira_em
CREATE OR REPLACE FUNCTION creditos_encerrar_plano(
  p_loja uuid,
  p_chave text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_saldo_plano int;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(p_loja::text));

  IF p_chave IS NOT NULL AND EXISTS (
    SELECT 1 FROM creditos_movimentos WHERE chave = p_chave
  ) THEN
    RETURN;
  END IF;

  SELECT GREATEST(0, COALESCE(SUM(quantidade), 0)::int) INTO v_saldo_plano
  FROM creditos_movimentos
  WHERE loja_id = p_loja AND origem = 'plano';

  IF v_saldo_plano > 0 THEN
    INSERT INTO creditos_movimentos (
      loja_id,
      origem,
      tipo,
      quantidade,
      referencia,
      chave,
      criado_em
    )
    VALUES (
      p_loja,
      'plano',
      'encerramento_plano',
      -v_saldo_plano,
      'encerramento_plano',
      p_chave,
      now()
    );
  ELSIF p_chave IS NOT NULL THEN
    INSERT INTO creditos_movimentos (
      loja_id,
      origem,
      tipo,
      quantidade,
      referencia,
      chave,
      criado_em
    )
    VALUES (
      p_loja,
      'plano',
      'encerramento_plano',
      0,
      'encerramento_plano',
      p_chave,
      now()
    );
  END IF;

  UPDATE creditos_movimentos
  SET expira_em = now() + interval '12 months'
  WHERE loja_id = p_loja
    AND origem = 'pack'
    AND expira_em IS NULL;
END;
$$;

-- creditos_expirar_packs: zera packs vencidos
CREATE OR REPLACE FUNCTION creditos_expirar_packs(
  p_agora timestamptz DEFAULT now()
)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_loja record;
  v_saldo_pack int;
  v_saldo_nao_expirado int;
  v_expirar int;
  v_total_expirados int := 0;
  v_chave text;
BEGIN
  FOR v_loja IN
    SELECT DISTINCT loja_id
    FROM creditos_movimentos
    WHERE origem = 'pack'
      AND expira_em IS NOT NULL
      AND expira_em <= p_agora
  LOOP
    PERFORM pg_advisory_xact_lock(hashtext(v_loja.loja_id::text));

    SELECT GREATEST(0, COALESCE(SUM(quantidade), 0)::int) INTO v_saldo_pack
    FROM creditos_movimentos
    WHERE loja_id = v_loja.loja_id AND origem = 'pack';

    SELECT GREATEST(0, COALESCE(SUM(quantidade), 0)::int) INTO v_saldo_nao_expirado
    FROM creditos_movimentos
    WHERE loja_id = v_loja.loja_id
      AND origem = 'pack'
      AND (expira_em IS NULL OR expira_em > p_agora)
      AND quantidade > 0;

    v_expirar := GREATEST(0, v_saldo_pack - v_saldo_nao_expirado);

    IF v_expirar > 0 THEN
      v_chave := 'expiracao:pack:' || v_loja.loja_id::text || ':' || extract(epoch from p_agora)::bigint;
      IF NOT EXISTS (SELECT 1 FROM creditos_movimentos WHERE chave = v_chave) THEN
        INSERT INTO creditos_movimentos (
          loja_id,
          origem,
          tipo,
          quantidade,
          referencia,
          chave,
          criado_em
        )
        VALUES (
          v_loja.loja_id,
          'pack',
          'expiracao_pack',
          -v_expirar,
          'expiracao_pack',
          v_chave,
          p_agora
        );
        v_total_expirados := v_total_expirados + v_expirar;
      END IF;
    END IF;
  END LOOP;

  RETURN v_total_expirados;
END;
$$;

-- creditos_saldo: calcula saldo de plano, pack e total
CREATE OR REPLACE FUNCTION creditos_saldo(p_loja uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_plano int;
  v_pack int;
BEGIN
  SELECT GREATEST(0, COALESCE(SUM(quantidade), 0)::int) INTO v_plano
  FROM creditos_movimentos
  WHERE loja_id = p_loja AND origem = 'plano';

  SELECT GREATEST(0, COALESCE(SUM(quantidade), 0)::int) INTO v_pack
  FROM creditos_movimentos
  WHERE loja_id = p_loja AND origem = 'pack';

  RETURN jsonb_build_object(
    'plano', v_plano,
    'pack', v_pack,
    'total', v_plano + v_pack
  );
END;
$$;

-- Permissoes das funcoes atomicas: apenas o dono pode executar
REVOKE ALL ON FUNCTION creditos_creditar(uuid, text, int, text, text, text, timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION creditos_creditar(uuid, text, int, text, text, text, timestamptz) FROM provotica_app;

REVOKE ALL ON FUNCTION creditos_debitar(uuid, int, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION creditos_debitar(uuid, int, text, text) FROM provotica_app;

REVOKE ALL ON FUNCTION creditos_devolver(uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION creditos_devolver(uuid, text, text) FROM provotica_app;

REVOKE ALL ON FUNCTION creditos_encerrar_plano(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION creditos_encerrar_plano(uuid, text) FROM provotica_app;

REVOKE ALL ON FUNCTION creditos_expirar_packs(timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION creditos_expirar_packs(timestamptz) FROM provotica_app;

REVOKE ALL ON FUNCTION creditos_saldo(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION creditos_saldo(uuid) FROM provotica_app;
