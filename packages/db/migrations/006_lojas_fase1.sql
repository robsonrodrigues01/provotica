-- 006_lojas_fase1.sql — Fase 1: coluna plano e funcoes de gestao de lojas
-- Idempotente: alter table if not exists, create or replace function.

-- 1. Coluna plano na tabela lojas (com check nos 4 valores permitidos)
ALTER TABLE lojas ADD COLUMN IF NOT EXISTS plano text NOT NULL DEFAULT 'essencial';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'lojas_plano_check'
  ) THEN
    ALTER TABLE lojas ADD CONSTRAINT lojas_plano_check
      CHECK (plano IN ('essencial', 'profissional', 'rede', 'ilimitado'));
  END IF;
END $$;

-- 2. slug_status: verifica disponibilidade do slug
CREATE OR REPLACE FUNCTION slug_status(p_slug text, p_loja_id uuid DEFAULT NULL)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  -- Validacao de formato: 3 a 40 caracteres, apenas [a-z0-9] e hifens intermediarios
  IF p_slug IS NULL OR p_slug !~ '^[a-z0-9]([a-z0-9-]{1,38}[a-z0-9])$' THEN
    RETURN 'invalido';
  END IF;

  -- Slug ocupado por outra loja
  IF EXISTS (
    SELECT 1 FROM lojas
    WHERE slug = p_slug
      AND (p_loja_id IS NULL OR id <> p_loja_id)
  ) THEN
    RETURN 'ocupado';
  END IF;

  -- Slug bloqueado por outra loja com liberado_em no futuro
  IF EXISTS (
    SELECT 1 FROM slugs_bloqueados
    WHERE slug = p_slug
      AND liberado_em > now()
      AND (p_loja_id IS NULL OR loja_id <> p_loja_id)
  ) THEN
    RETURN 'bloqueado';
  END IF;

  RETURN 'livre';
END;
$$;

-- 3. criar_loja: cria uma nova loja e sua configuracao inicial
CREATE OR REPLACE FUNCTION criar_loja(
  p_user_id text,
  p_nome text,
  p_whatsapp text,
  p_slug text,
  p_plano text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_status text;
  v_loja_id uuid;
BEGIN
  -- Validacao de usuario autenticado
  IF p_user_id IS NULL OR trim(p_user_id) = '' THEN
    RAISE EXCEPTION 'sem_permissao' USING ERRCODE = 'P0001';
  END IF;

  -- Validacao do nome: 2 a 80 caracteres
  IF p_nome IS NULL OR length(p_nome) < 2 OR length(p_nome) > 80 THEN
    RAISE EXCEPTION 'nome_invalido' USING ERRCODE = 'P0001';
  END IF;

  -- Validacao do whatsapp: apenas digitos 10 a 13
  IF p_whatsapp IS NULL OR p_whatsapp !~ '^[0-9]{10,13}$' THEN
    RAISE EXCEPTION 'whatsapp_invalido' USING ERRCODE = 'P0001';
  END IF;

  -- Validacao do plano
  IF p_plano IS NULL OR p_plano NOT IN ('essencial', 'profissional', 'rede', 'ilimitado') THEN
    RAISE EXCEPTION 'plano_invalido' USING ERRCODE = 'P0001';
  END IF;

  -- Validacao se usuario ja tem loja
  IF EXISTS (
    SELECT 1 FROM lojas WHERE dono_user_id = p_user_id
  ) THEN
    RAISE EXCEPTION 'usuario_ja_tem_loja' USING ERRCODE = 'P0001';
  END IF;

  -- Validacao do status do slug
  v_status := slug_status(p_slug, NULL);
  IF v_status = 'invalido' THEN
    RAISE EXCEPTION 'slug_invalido' USING ERRCODE = 'P0001';
  ELSIF v_status = 'ocupado' THEN
    RAISE EXCEPTION 'slug_ocupado' USING ERRCODE = 'P0001';
  ELSIF v_status = 'bloqueado' THEN
    RAISE EXCEPTION 'slug_bloqueado' USING ERRCODE = 'P0001';
  ELSIF v_status <> 'livre' THEN
    RAISE EXCEPTION 'slug_invalido' USING ERRCODE = 'P0001';
  END IF;

  -- Se o slug estava em slugs_bloqueados mas ja venceu (liberado_em <= now()), remover
  DELETE FROM slugs_bloqueados WHERE slug = p_slug;

  -- Inserir loja
  INSERT INTO lojas (slug, nome, whatsapp, dono_user_id, plano)
  VALUES (p_slug, p_nome, p_whatsapp, p_user_id, p_plano)
  RETURNING id INTO v_loja_id;

  -- Inserir configuracoes padrao da loja
  INSERT INTO configuracoes_loja (loja_id)
  VALUES (v_loja_id);

  RETURN v_loja_id;
END;
$$;

-- 4. trocar_slug: altera o slug da loja e bloqueia o antigo por 30 dias
CREATE OR REPLACE FUNCTION trocar_slug(
  p_user_id text,
  p_loja_id uuid,
  p_novo_slug text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_slug_antigo text;
  v_dono_user_id text;
  v_status text;
BEGIN
  -- Confere existencia da loja e se o usuario e o dono
  SELECT slug, dono_user_id
  INTO v_slug_antigo, v_dono_user_id
  FROM lojas
  WHERE id = p_loja_id;

  IF NOT FOUND OR v_dono_user_id IS NULL OR v_dono_user_id <> p_user_id THEN
    RAISE EXCEPTION 'sem_permissao' USING ERRCODE = 'P0001';
  END IF;

  -- Troca para o mesmo slug atual: erro slug_igual
  IF v_slug_antigo = p_novo_slug THEN
    RAISE EXCEPTION 'slug_igual' USING ERRCODE = 'P0001';
  END IF;

  -- Valida slug_status do novo (considerando p_loja_id)
  v_status := slug_status(p_novo_slug, p_loja_id);
  IF v_status = 'invalido' THEN
    RAISE EXCEPTION 'slug_invalido' USING ERRCODE = 'P0001';
  ELSIF v_status = 'ocupado' THEN
    RAISE EXCEPTION 'slug_ocupado' USING ERRCODE = 'P0001';
  ELSIF v_status = 'bloqueado' THEN
    RAISE EXCEPTION 'slug_bloqueado' USING ERRCODE = 'P0001';
  ELSIF v_status <> 'livre' THEN
    RAISE EXCEPTION 'slug_invalido' USING ERRCODE = 'P0001';
  END IF;

  -- Grava o slug antigo em slugs_bloqueados por 30 dias
  INSERT INTO slugs_bloqueados (slug, loja_id, liberado_em)
  VALUES (v_slug_antigo, p_loja_id, now() + interval '30 days')
  ON CONFLICT (slug) DO UPDATE
    SET loja_id = EXCLUDED.loja_id,
        liberado_em = EXCLUDED.liberado_em;

  -- Atualiza o slug na loja
  UPDATE lojas
  SET slug = p_novo_slug
  WHERE id = p_loja_id;

  -- Se o novo slug estava bloqueado para a propria loja ou vencido, remove
  DELETE FROM slugs_bloqueados
  WHERE slug = p_novo_slug;

  RETURN p_novo_slug;
END;
$$;

-- 5. loja_do_usuario: busca a loja do dono autenticado
CREATE OR REPLACE FUNCTION loja_do_usuario(p_user_id text)
RETURNS TABLE(id uuid, slug text, nome text, plano text, whatsapp text)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT l.id, l.slug, l.nome, l.plano, l.whatsapp
  FROM lojas l
  WHERE l.dono_user_id = p_user_id
  LIMIT 1;
$$;

-- 6. Permissoes: REVOKE de PUBLIC e GRANT EXECUTE para provotica_app
REVOKE ALL ON FUNCTION slug_status(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION slug_status(text, uuid) TO provotica_app;

REVOKE ALL ON FUNCTION criar_loja(text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION criar_loja(text, text, text, text, text) TO provotica_app;

REVOKE ALL ON FUNCTION trocar_slug(text, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trocar_slug(text, uuid, text) TO provotica_app;

REVOKE ALL ON FUNCTION loja_do_usuario(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION loja_do_usuario(text) TO provotica_app;
