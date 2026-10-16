-- 001_tabelas.sql — Estrutura principal do banco Provótica
-- Idempotente: usa IF NOT EXISTS em tudo.

CREATE TABLE IF NOT EXISTS lojas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  nome text NOT NULL,
  whatsapp text NOT NULL,
  dono_user_id text,
  criada_em timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS slugs_bloqueados (
  slug text PRIMARY KEY,
  loja_id uuid REFERENCES lojas(id),
  liberado_em timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS produtos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loja_id uuid NOT NULL REFERENCES lojas(id),
  nome text NOT NULL,
  descricao text,
  preco_centavos int,
  glb_url text,
  criado_em timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS produto_fotos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loja_id uuid NOT NULL REFERENCES lojas(id),
  produto_id uuid NOT NULL REFERENCES produtos(id),
  url text NOT NULL
);

CREATE TABLE IF NOT EXISTS configuracoes_loja (
  loja_id uuid PRIMARY KEY REFERENCES lojas(id),
  cor_principal text,
  layout text,
  logo_url text,
  frete_texto text,
  mensagem_quero_este text
);
