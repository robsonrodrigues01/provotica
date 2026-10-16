export interface Loja {
  id: string;
  slug: string;
  nome: string;
  whatsapp: string;
  dono_user_id?: string | null;
  criada_em?: string | Date;
}

export interface LojaResumo {
  id: string;
  slug: string;
  nome: string;
}

export interface SlugBloqueado {
  slug: string;
  loja_id: string;
  liberado_em: string | Date;
}

export interface Produto {
  id: string;
  loja_id: string;
  nome: string;
  descricao?: string | null;
  preco_centavos?: number | null;
  glb_url?: string | null;
  criado_em?: string | Date;
}

export interface ProdutoFoto {
  id: string;
  loja_id: string;
  produto_id: string;
  url: string;
}

export interface ConfiguracoesLoja {
  loja_id: string;
  cor_principal?: string | null;
  layout?: string | null;
  logo_url?: string | null;
  frete_texto?: string | null;
  mensagem_quero_este?: string | null;
}

export type TipoRotaHost =
  | { tipo: 'loja'; slug: string }
  | { tipo: 'app' }
  | { tipo: 'desconhecido' };
