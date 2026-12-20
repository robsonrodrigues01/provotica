// Gestao de lojas no banco: funcoes da Fase 1 (Better Auth + lojas)
// Todas as funcoes chamam getSqlApp() e traduzem erros P0001 para ErroLoja.

import { getSqlApp, reintentarConexao } from "./connection";

export type CodigoErroLoja =
  | "sem_permissao"
  | "slug_invalido"
  | "slug_ocupado"
  | "slug_bloqueado"
  | "slug_igual"
  | "usuario_ja_tem_loja"
  | "whatsapp_invalido"
  | "nome_invalido"
  | "plano_invalido"
  | "limite_do_plano"
  | "limite_fotos"
  | "produto_nao_encontrado"
  | "cadastro_nao_pronto"
  | "cadastro_fechado"
  | (string & {});

export class ErroLoja extends Error {
  readonly codigo: CodigoErroLoja;

  constructor(codigo: CodigoErroLoja, message?: string) {
    super(message ?? codigo);
    this.name = "ErroLoja";
    this.codigo = codigo;
  }
}

export type StatusSlug = "livre" | "ocupado" | "bloqueado" | "invalido";

export interface CriarLojaParams {
  userId: string;
  nome: string;
  whatsapp: string;
  slug: string;
  plano?: string;
}

export interface TrocarSlugParams {
  userId: string;
  lojaId: string;
  novoSlug: string;
}

export interface LojaUsuario {
  id: string;
  slug: string;
  nome: string;
  plano: string;
  whatsapp: string;
}

export function tratarErroPostgres(err: unknown): never {
  if (err instanceof ErroLoja) {
    throw err;
  }
  if (err && typeof err === "object" && "code" in err) {
    const code = (err as { code: unknown }).code;
    if (code === "P0001") {
      const msg = String((err as { message?: unknown }).message ?? "").trim();
      throw new ErroLoja(msg as CodigoErroLoja);
    }
    if (code === "23505") {
      throw new ErroLoja("slug_ocupado");
    }
    if (code === "23514") {
      const msg = String((err as { message?: unknown }).message ?? "").trim();
      throw new ErroLoja(msg as CodigoErroLoja);
    }
  }
  throw err;
}

/**
 * Consulta a disponibilidade de um slug.
 * Retorna 'livre', 'ocupado', 'bloqueado' ou 'invalido'.
 */
export async function slugStatus(
  slug: string,
  lojaId?: string | null,
): Promise<StatusSlug> {
  return reintentarConexao(async () => {
    const sql = getSqlApp();
    try {
      const rows = await sql<Array<{ status: StatusSlug }>>`
        SELECT slug_status(${slug}, ${lojaId ?? null}) AS status
      `;
      return rows[0].status;
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

/**
 * Cria uma nova loja e sua linha inicial em configuracoes_loja.
 * Lanca ErroLoja com codigo estavel se falhar.
 */
export async function criarLoja(
  params: CriarLojaParams,
): Promise<string>;
export async function criarLoja(
  userId: string,
  nome: string,
  whatsapp: string,
  slug: string,
  plano?: string,
): Promise<string>;
export async function criarLoja(
  paramsOrUserId: CriarLojaParams | string,
  nome?: string,
  whatsapp?: string,
  slug?: string,
  plano?: string,
): Promise<string> {
  const sql = getSqlApp();
  let pUserId: string;
  let pNome: string;
  let pWhatsapp: string;
  let pSlug: string;
  let pPlano: string;

  if (typeof paramsOrUserId === "object") {
    pUserId = paramsOrUserId.userId;
    pNome = paramsOrUserId.nome;
    pWhatsapp = paramsOrUserId.whatsapp;
    pSlug = paramsOrUserId.slug;
    pPlano = paramsOrUserId.plano ?? "vitrine";
  } else {
    pUserId = paramsOrUserId;
    pNome = nome!;
    pWhatsapp = whatsapp!;
    pSlug = slug!;
    pPlano = plano ?? "vitrine";
  }

  return reintentarConexao(async () => {
    try {
      const rows = await sql<Array<{ id: string }>>`
        SELECT criar_loja(
          ${pUserId},
          ${pNome},
          ${pWhatsapp},
          ${pSlug},
          ${pPlano}
        ) AS id
      `;
      return rows[0].id;
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

/**
 * Altera o slug da loja, guardando o antigo bloqueado por 30 dias.
 * Lanca ErroLoja com codigo estavel se falhar.
 */
export async function trocarSlug(
  params: TrocarSlugParams,
): Promise<string>;
export async function trocarSlug(
  userId: string,
  lojaId: string,
  novoSlug: string,
): Promise<string>;
export async function trocarSlug(
  paramsOrUserId: TrocarSlugParams | string,
  lojaId?: string,
  novoSlug?: string,
): Promise<string> {
  const sql = getSqlApp();
  let pUserId: string;
  let pLojaId: string;
  let pNovoSlug: string;

  if (typeof paramsOrUserId === "object") {
    pUserId = paramsOrUserId.userId;
    pLojaId = paramsOrUserId.lojaId;
    pNovoSlug = paramsOrUserId.novoSlug;
  } else {
    pUserId = paramsOrUserId;
    pLojaId = lojaId!;
    pNovoSlug = novoSlug!;
  }

  return reintentarConexao(async () => {
    try {
      const rows = await sql<Array<{ slug: string }>>`
        SELECT trocar_slug(
          ${pUserId},
          ${pLojaId},
          ${pNovoSlug}
        ) AS slug
      `;
      return rows[0].slug;
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

/**
 * Retorna os dados da primeira loja pertencente ao Lojista informado.
 * Retorna null se o Lojista ainda nao possui loja.
 */
export async function lojaDoUsuario(userId: string): Promise<LojaUsuario | null> {
  return reintentarConexao(async () => {
    const sql = getSqlApp();
    try {
      const rows = await sql<LojaUsuario[]>`
        SELECT id, slug, nome, plano, whatsapp
        FROM loja_do_usuario(${userId})
      `;
      if (rows.length === 0) return null;
      return rows[0];
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

/**
 * Retorna todas as Lojas pertencentes ao Lojista informado em ordem de criacao.
 */
export async function lojasDoUsuario(userId: string): Promise<LojaUsuario[]> {
  return reintentarConexao(async () => {
    const sql = getSqlApp();
    try {
      const rows = await sql<LojaUsuario[]>`
        SELECT id, slug, nome, plano, whatsapp
        FROM lojas_do_usuario(${userId})
      `;
      return rows;
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

/**
 * Retorna uma Loja especifica somente se ela pertencer ao Lojista informado.
 * Retorna null se a Loja nao existir ou pertencer a outro Lojista.
 */
export async function lojaDoUsuarioPorId(
  userId: string,
  lojaId: string,
): Promise<LojaUsuario | null> {
  return reintentarConexao(async () => {
    const sql = getSqlApp();
    try {
      const rows = await sql<LojaUsuario[]>`
        SELECT id, slug, nome, plano, whatsapp
        FROM loja_do_usuario_por_id(${userId}, ${lojaId}::uuid)
      `;
      if (rows.length === 0) return null;
      return rows[0];
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}
