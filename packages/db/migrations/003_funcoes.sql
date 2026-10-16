-- 003_funcoes.sql — Funcao SECURITY DEFINER para resolver loja por slug
-- Usada pelo middleware antes de saber a loja (sem app.loja_id definido).

CREATE OR REPLACE FUNCTION resolver_loja_por_slug(p_slug text)
RETURNS TABLE(id uuid, slug text, nome text)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT l.id, l.slug, l.nome
  FROM lojas l
  WHERE l.slug = p_slug
  LIMIT 1;
$$;
