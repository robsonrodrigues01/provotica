// Chaves de API, dominios autorizados e limite de chamadas por conta. Tudo por withEmpresa (RLS).

import { createHash, randomBytes } from "node:crypto";
import { normalizarDominio, type AmbienteEmpresa, type TipoChaveApi } from "@provotica/shared";
import { getSqlApp, reintentarConexao, withEmpresa } from "./connection";
import type { StatusEmpresa } from "./empresas";

export interface ChaveApi {
  id: string;
  nome: string;
  tipo: TipoChaveApi;
  ambiente: AmbienteEmpresa;
  mascara: string;
  criadoEm: string;
  ultimoUsoEm: string | null;
  revogadaEm: string | null;
}

export interface DominioEmpresa {
  id: string;
  ambiente: AmbienteEmpresa;
  dominio: string;
  /** Valor do registro TXT que prova a posse do dominio. */
  token: string;
  verificadoEm: string | null;
  criadoEm: string;
}

export interface ChaveApiResolvida {
  id: string;
  empresaId: string;
  tipo: TipoChaveApi;
  ambiente: AmbienteEmpresa;
}

// shortcut: padrao enquanto o produto nao define o limite de cada plano; Int-Contas sobrescreve por conta.
export const LIMITE_REQ_MIN_PADRAO = 60;

const hashChave = (chave: string) => createHash("sha256").update(chave).digest("hex");

interface ChaveRow {
  id: string;
  nome: string;
  tipo: TipoChaveApi;
  ambiente: AmbienteEmpresa;
  mascara: string;
  criado_em: Date;
  ultimo_uso_em: Date | null;
  revogada_em: Date | null;
}

const mapearChave = (r: ChaveRow): ChaveApi => ({
  id: r.id,
  nome: r.nome,
  tipo: r.tipo,
  ambiente: r.ambiente,
  mascara: r.mascara,
  criadoEm: r.criado_em.toISOString(),
  ultimoUsoEm: r.ultimo_uso_em?.toISOString() ?? null,
  revogadaEm: r.revogada_em?.toISOString() ?? null,
});

/** A chave completa so existe no retorno desta funcao: o banco guarda o hash e a mascara. */
export async function criarChaveApi(
  empresaId: string,
  dados: { marcaId?: string; nome: string; tipo: TipoChaveApi; ambiente: AmbienteEmpresa },
): Promise<{ chave: string; registro: ChaveApi }> {
  const nome = dados.nome.trim();
  if (!nome || nome.length > 80) throw new Error("nome_invalido");
  const prefixo = `${dados.tipo === "secreta" ? "sk" : "pk"}_${dados.ambiente}_`;
  const chave = prefixo + randomBytes(24).toString("hex");
  return withEmpresa(empresaId, async (tx) => {
    const [row] = await tx<ChaveRow[]>`
      INSERT INTO empresa_chaves_api (marca_id, empresa_id, nome, tipo, ambiente, hash, mascara)
      VALUES (${dados.marcaId ?? null}, ${empresaId}, ${nome}, ${dados.tipo}, ${dados.ambiente}, ${hashChave(chave)},
              ${`${prefixo}••••${chave.slice(-4)}`})
      RETURNING id, nome, tipo, ambiente, mascara, criado_em, ultimo_uso_em, revogada_em
    `;
    return { chave, registro: mapearChave(row) };
  });
}

export async function listarChavesApi(empresaId: string, ambiente?: AmbienteEmpresa): Promise<ChaveApi[]> {
  return withEmpresa(empresaId, async (tx) => {
    const rows = await tx<ChaveRow[]>`
      SELECT id, nome, tipo, ambiente, mascara, criado_em, ultimo_uso_em, revogada_em
      FROM empresa_chaves_api
      WHERE ${ambiente ?? null}::text IS NULL OR ambiente = ${ambiente ?? null}
      ORDER BY criado_em DESC
    `;
    return rows.map(mapearChave);
  });
}

/** Vale na proxima chamada. Devolve false se a chave nao existe ou ja estava revogada. */
export async function revogarChaveApi(empresaId: string, chaveId: string): Promise<boolean> {
  return withEmpresa(empresaId, async (tx) => {
    const r = await tx`
      UPDATE empresa_chaves_api SET revogada_em = now() WHERE id = ${chaveId} AND revogada_em IS NULL RETURNING id
    `;
    return r.length > 0;
  });
}

/** Busca pelo hash de uma chave de 192 bits: o tempo da consulta nao revela nada sobre a chave. */
export async function resolverChaveApi(chave: string): Promise<ChaveApiResolvida | null> {
  if (!/^[sp]k_(live|test)_[0-9a-f]{48}$/.test(chave)) return null;
  return reintentarConexao(async () => {
    const [r] = await getSqlApp()<ChaveApiResolvida[]>`
      SELECT id, empresa_id AS "empresaId", tipo, ambiente FROM resolver_chave_api(${hashChave(chave)})
    `;
    return r ?? null;
  });
}

/** Conta a chamada na janela de 1 minuto da conta. Uma linha por Empresa, entao vale entre instancias. */
export async function registrarChamadaApi(
  chave: ChaveApiResolvida,
): Promise<{ status: StatusEmpresa; excedeu: boolean; esperarSegundos: number }> {
  return withEmpresa(chave.empresaId, async (tx) => {
    const [uso] = await tx<{ chamadas: number; espera: number }[]>`
      INSERT INTO empresa_api_uso AS u (empresa_id, janela, chamadas)
      VALUES (${chave.empresaId}, date_trunc('minute', now()), 1)
      ON CONFLICT (empresa_id) DO UPDATE SET
        chamadas = CASE WHEN u.janela >= EXCLUDED.janela THEN u.chamadas + 1 ELSE 1 END,
        janela = greatest(u.janela, EXCLUDED.janela)
      RETURNING chamadas, ceil(extract(epoch FROM janela + interval '1 minute' - now()))::int AS espera
    `;
    const [empresa] = await tx<{ status: StatusEmpresa; limite: number | null }[]>`
      SELECT status, limite_req_min AS limite FROM empresas WHERE id = ${chave.empresaId}
    `;
    await tx`
      UPDATE empresa_chaves_api SET ultimo_uso_em = now()
      WHERE id = ${chave.id} AND (ultimo_uso_em IS NULL OR ultimo_uso_em < now() - interval '1 minute')
    `;
    return {
      status: empresa.status,
      excedeu: uso.chamadas > (empresa.limite ?? LIMITE_REQ_MIN_PADRAO),
      esperarSegundos: Math.max(1, uso.espera),
    };
  });
}

interface DominioRow {
  id: string;
  ambiente: AmbienteEmpresa;
  dominio: string;
  token: string;
  verificado_em: Date | null;
  criado_em: Date;
}

const mapearDominio = (r: DominioRow): DominioEmpresa => ({
  id: r.id,
  ambiente: r.ambiente,
  dominio: r.dominio,
  token: r.token,
  verificadoEm: r.verificado_em?.toISOString() ?? null,
  criadoEm: r.criado_em.toISOString(),
});

/** Adicionar o mesmo dominio de novo devolve o registro que ja existe. */
export async function adicionarDominio(
  empresaId: string,
  dados: { marcaId?: string; dominio: string; ambiente: AmbienteEmpresa },
): Promise<DominioEmpresa> {
  const dominio = normalizarDominio(dados.dominio);
  if (!dominio) throw new Error("dominio_invalido");
  return withEmpresa(empresaId, async (tx) => {
    const [row] = await tx<DominioRow[]>`
      INSERT INTO empresa_dominios (marca_id, empresa_id, ambiente, dominio)
      VALUES (${dados.marcaId ?? null}, ${empresaId}, ${dados.ambiente}, ${dominio})
      ON CONFLICT (empresa_id, ambiente, dominio) DO UPDATE SET dominio = EXCLUDED.dominio WHERE empresa_dominios.marca_id IS NOT DISTINCT FROM EXCLUDED.marca_id
      RETURNING id, ambiente, dominio, token, verificado_em, criado_em
    `;
    return mapearDominio(row);
  });
}

export async function listarDominios(empresaId: string, ambiente?: AmbienteEmpresa): Promise<DominioEmpresa[]> {
  return withEmpresa(empresaId, async (tx) => {
    const rows = await tx<DominioRow[]>`
      SELECT id, ambiente, dominio, token, verificado_em, criado_em FROM empresa_dominios
      WHERE ${ambiente ?? null}::text IS NULL OR ambiente = ${ambiente ?? null}
      ORDER BY dominio
    `;
    return rows.map(mapearDominio);
  });
}

export async function marcarDominioVerificado(empresaId: string, dominioId: string): Promise<DominioEmpresa | null> {
  return withEmpresa(empresaId, async (tx) => {
    const [row] = await tx<DominioRow[]>`
      UPDATE empresa_dominios SET verificado_em = coalesce(verificado_em, now()) WHERE id = ${dominioId} RETURNING id, ambiente, dominio, token, verificado_em, criado_em
    `;
    return row ? mapearDominio(row) : null;
  });
}

export async function removerDominio(empresaId: string, dominioId: string): Promise<boolean> {
  return withEmpresa(empresaId, async (tx) => {
    return (await tx`DELETE FROM empresa_dominios WHERE id = ${dominioId} RETURNING id`).length > 0;
  });
}
