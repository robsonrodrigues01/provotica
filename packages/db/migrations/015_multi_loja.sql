-- 015_multi_loja.sql — Permite multiplas Lojas por Lojista com selecao explicita de Loja ativa
-- Idempotente: CREATE OR REPLACE FUNCTION + GRANT/REVOKE seguros.

-- 1. criar_loja: remove a restricao de 1 loja por usuario (multi-loja) e mantem planos Vitrine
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
  IF p_plano IS NULL OR p_plano NOT IN ('vitrine', 'vitrine_anual') THEN
    RAISE EXCEPTION 'plano_invalido' USING ERRCODE = 'P0001';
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

-- 2. loja_do_usuario: ordem deterministica (primeira loja criada pelo Lojista)
CREATE OR REPLACE FUNCTION loja_do_usuario(p_user_id text)
RETURNS TABLE(id uuid, slug text, nome text, plano text, whatsapp text)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT l.id, l.slug, l.nome, l.plano, l.whatsapp
  FROM lojas l
  WHERE l.dono_user_id = p_user_id
  ORDER BY l.criada_em ASC, l.id ASC
  LIMIT 1;
$$;

-- 3. lojas_do_usuario: lista todas as Lojas do Lojista em ordem de criacao
CREATE OR REPLACE FUNCTION lojas_do_usuario(p_user_id text)
RETURNS TABLE(id uuid, slug text, nome text, plano text, whatsapp text)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT l.id, l.slug, l.nome, l.plano, l.whatsapp
  FROM lojas l
  WHERE l.dono_user_id = p_user_id
  ORDER BY l.criada_em ASC, l.id ASC;
$$;

-- 4. loja_do_usuario_por_id: retorna a Loja somente se pertencer ao Lojista informado
CREATE OR REPLACE FUNCTION loja_do_usuario_por_id(p_user_id text, p_loja_id uuid)
RETURNS TABLE(id uuid, slug text, nome text, plano text, whatsapp text)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT l.id, l.slug, l.nome, l.plano, l.whatsapp
  FROM lojas l
  WHERE l.dono_user_id = p_user_id
    AND l.id = p_loja_id
  LIMIT 1;
$$;

-- 5. Permissoes: REVOKE de PUBLIC e GRANT EXECUTE para provotica_app
REVOKE ALL ON FUNCTION criar_loja(text, text, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION loja_do_usuario(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION lojas_do_usuario(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION loja_do_usuario_por_id(text, uuid) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'provotica_app') THEN
    GRANT EXECUTE ON FUNCTION criar_loja(text, text, text, text, text) TO provotica_app;
    GRANT EXECUTE ON FUNCTION loja_do_usuario(text) TO provotica_app;
    GRANT EXECUTE ON FUNCTION lojas_do_usuario(text) TO provotica_app;
    GRANT EXECUTE ON FUNCTION loja_do_usuario_por_id(text, uuid) TO provotica_app;
  END IF;
END $$;
