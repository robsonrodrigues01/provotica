// Operacoes internas (Operador interno, gestao de contas Empresa e trilha de auditoria)
import type { Sql } from "postgres";
import { getSqlOwner, reintentarConexao, withOperadorInterno } from "./connection";
import type { EmpresaMarca, StatusEmpresa } from "./empresas";

export interface OperadorInterno {
  id: string;
  userId: string;
  email: string;
  nome: string;
  ativo: boolean;
}

export interface EmpresaResumoInterno {
  id: string;
  nome: string;
  razaoSocial: string | null;
  cnpj: string | null;
  plano: string;
  status: StatusEmpresa;
  precoArmacaoCentavos: number | null;
  precoProvaCentavos: number | null;
  formaCobranca: string;
  limiteArmacoesMes: number;
  limiteProvasMes: number;
  limiteReqMin: number | null;
  armacoesUsadasMes: number;
  provasUsadasMes: number;
  maxMarcas: number;
  totalMarcas: number;
  faturaUnica: boolean;
  mostrarSeloProvotica: boolean;
  contratoAssinadoEm: string | null;
  dpaAssinadoEm: string | null;
  criadoEm: string;
  atualizadoEm: string;
}

export interface EmpresaDetalheInterno extends EmpresaResumoInterno {
  marcas: EmpresaMarca[];
}

export interface CriarEmpresaInternoDados {
  nome: string;
  razaoSocial?: string | null;
  cnpj?: string | null;
  plano?: string;
  status?: StatusEmpresa;
  precoArmacaoCentavos?: number | null;
  precoProvaCentavos?: number | null;
  formaCobranca?: string;
  limiteArmacoesMes?: number;
  limiteProvasMes?: number;
  limiteReqMin?: number | null;
  maxMarcas?: number;
  faturaUnica?: boolean;
  mostrarSeloProvotica?: boolean;
  contratoAssinadoEm?: string | null;
  dpaAssinadoEm?: string | null;
  marcas?: Array<{ nome: string; cnpj?: string | null }>;
}

export interface AtualizarEmpresaInternoDados {
  nome?: string;
  razaoSocial?: string | null;
  cnpj?: string | null;
  plano?: string;
  status?: StatusEmpresa;
  precoArmacaoCentavos?: number | null;
  precoProvaCentavos?: number | null;
  formaCobranca?: string;
  limiteArmacoesMes?: number;
  limiteProvasMes?: number;
  limiteReqMin?: number | null;
  maxMarcas?: number;
  faturaUnica?: boolean;
  mostrarSeloProvotica?: boolean;
  contratoAssinadoEm?: string | null;
  dpaAssinadoEm?: string | null;
  marcas?: Array<{ id?: string; nome: string; cnpj?: string | null }>;
}

export interface AuditoriaInternaRegistro {
  id: string;
  operadorId: string;
  acao: string;
  alvoTipo: string;
  alvoId: string;
  detalhes: Record<string, unknown>;
  criadoEm: string;
}

interface EmpresaRow {
  id: string;
  nome: string;
  razao_social: string | null;
  cnpj: string | null;
  plano: string;
  status: StatusEmpresa;
  preco_armacao_centavos: number | null;
  preco_prova_centavos: number | null;
  forma_cobranca: string;
  limite_armacoes_mes: number;
  limite_provas_mes: number;
  limite_req_min: number | null;
  armacoes_usadas_mes: number;
  provas_usadas_mes: number;
  max_marcas: number;
  total_marcas?: string | number;
  fatura_unica: boolean;
  mostrar_selo_provotica: boolean;
  contrato_assinado_em: string | Date | null;
  dpa_assinado_em: string | Date | null;
  criado_em: string | Date;
  atualizado_em: string | Date;
}

interface MarcaRow {
  id: string;
  empresa_id: string;
  nome: string;
  cnpj: string | null;
  status: "ativa" | "configurando" | "inativa";
  criado_em: string | Date;
}

function formatarDataIso(valor: string | Date | null): string | null {
  if (!valor) return null;
  if (valor instanceof Date) return valor.toISOString().slice(0, 10);
  return String(valor).slice(0, 10);
}

function formatarTimestampIso(valor: string | Date): string {
  if (valor instanceof Date) return valor.toISOString();
  return String(valor);
}

function mapearEmpresaResumo(row: EmpresaRow): EmpresaResumoInterno {
  return {
    id: row.id,
    nome: row.nome,
    razaoSocial: row.razao_social,
    cnpj: row.cnpj,
    plano: row.plano,
    status: row.status,
    precoArmacaoCentavos: row.preco_armacao_centavos,
    precoProvaCentavos: row.preco_prova_centavos,
    formaCobranca: row.forma_cobranca,
    limiteArmacoesMes: row.limite_armacoes_mes,
    limiteProvasMes: row.limite_provas_mes,
    limiteReqMin: row.limite_req_min,
    armacoesUsadasMes: row.armacoes_usadas_mes,
    provasUsadasMes: row.provas_usadas_mes,
    maxMarcas: row.max_marcas,
    totalMarcas: Number(row.total_marcas ?? 0),
    faturaUnica: row.fatura_unica,
    mostrarSeloProvotica: row.mostrar_selo_provotica,
    contratoAssinadoEm: formatarDataIso(row.contrato_assinado_em),
    dpaAssinadoEm: formatarDataIso(row.dpa_assinado_em),
    criadoEm: formatarTimestampIso(row.criado_em),
    atualizadoEm: formatarTimestampIso(row.atualizado_em),
  };
}

function mapearMarca(row: MarcaRow): EmpresaMarca {
  return {
    id: row.id,
    empresaId: row.empresa_id,
    nome: row.nome,
    cnpj: row.cnpj,
    status: row.status,
    criadoEm: formatarTimestampIso(row.criado_em),
  };
}

export async function registrarAuditoriaTx(
  tx: Sql,
  operadorId: string,
  acao: string,
  alvoTipo: string,
  alvoId: string,
  detalhes: Record<string, unknown> = {},
): Promise<void> {
  await tx`
    INSERT INTO auditoria_interna (operador_id, acao, alvo_tipo, alvo_id, detalhes)
    VALUES (${operadorId}, ${acao}, ${alvoTipo}, ${alvoId}, ${tx.json(detalhes as never)})
  `;
}

async function buscarDetalheEmpresaTx(
  tx: Sql,
  empresaId: string,
): Promise<EmpresaDetalheInterno | null> {
  const rows = await tx<EmpresaRow[]>`
    SELECT e.*,
      (SELECT COUNT(*)::int FROM empresa_marcas m WHERE m.empresa_id = e.id) AS total_marcas
    FROM empresas e
    WHERE e.id = ${empresaId}
    LIMIT 1
  `;
  if (rows.length === 0) return null;

  const marcasRows = await tx<MarcaRow[]>`
    SELECT id, empresa_id, nome, cnpj, status, criado_em
    FROM empresa_marcas
    WHERE empresa_id = ${empresaId}
    ORDER BY criado_em ASC, nome ASC
  `;

  return {
    ...mapearEmpresaResumo(rows[0]),
    marcas: marcasRows.map(mapearMarca),
  };
}

/**
 * Busca operador interno ativo vinculado ao user_id do Neon Auth.
 * Retorna null se o usuario nao for operador interno ou estiver inativo.
 */
export async function obterOperadorInternoPorUsuario(
  userId: string,
): Promise<OperadorInterno | null> {
  if (!userId) return null;
  return reintentarConexao(async () => {
    const sql = getSqlOwner();
    const rows = await sql<
      Array<{ id: string; user_id: string; email: string; nome: string; ativo: boolean }>
    >`
      SELECT id, user_id, email, nome, ativo
      FROM operadores_internos
      WHERE user_id = ${userId} AND ativo = true
      LIMIT 1
    `;
    if (rows.length === 0) return null;
    const row = rows[0];
    return {
      id: row.id,
      userId: row.user_id,
      email: row.email,
      nome: row.nome,
      ativo: row.ativo,
    };
  });
}

export async function listarEmpresasInterno(
  operadorId: string,
  filtros: { busca?: string; status?: StatusEmpresa | "todas" } = {},
): Promise<EmpresaResumoInterno[]> {
  return withOperadorInterno(operadorId, async (tx) => {
    const busca = filtros.busca?.trim() || "";
    const status = filtros.status && filtros.status !== "todas" ? filtros.status : null;
    const padraoBusca = busca ? `%${busca}%` : null;

    const rows = await tx<EmpresaRow[]>`
      SELECT e.*,
        (SELECT COUNT(*)::int FROM empresa_marcas m WHERE m.empresa_id = e.id) AS total_marcas
      FROM empresas e
      WHERE (${status}::text IS NULL OR e.status = ${status})
        AND (
          ${padraoBusca}::text IS NULL
          OR e.nome ILIKE ${padraoBusca}
          OR COALESCE(e.razao_social, '') ILIKE ${padraoBusca}
          OR COALESCE(e.cnpj, '') ILIKE ${padraoBusca}
          OR e.plano ILIKE ${padraoBusca}
        )
      ORDER BY e.criado_em DESC, e.nome ASC
    `;
    return rows.map(mapearEmpresaResumo);
  });
}

export async function obterEmpresaInterno(
  operadorId: string,
  empresaId: string,
): Promise<EmpresaDetalheInterno | null> {
  return withOperadorInterno(operadorId, (tx) => buscarDetalheEmpresaTx(tx, empresaId));
}

export async function criarEmpresaInterno(
  operadorId: string,
  dados: CriarEmpresaInternoDados,
): Promise<EmpresaDetalheInterno> {
  return withOperadorInterno(operadorId, async (tx) => {
    const nome = dados.nome.trim();
    const plano = (dados.plano ?? "Sandbox").trim() || "Sandbox";
    const status: StatusEmpresa = dados.status ?? "em_teste";
    const formaCobranca = (dados.formaCobranca ?? "Faturado, boleto").trim() || "Faturado, boleto";
    const limiteArmacoesMes = dados.limiteArmacoesMes ?? 20;
    const limiteProvasMes = dados.limiteProvasMes ?? 0;
    const limiteReqMin = dados.limiteReqMin ?? null;
    const maxMarcas = Math.max(1, dados.maxMarcas ?? (dados.marcas?.length || 1));

    const [criada] = await tx<Array<{ id: string }>>`
      INSERT INTO empresas (
        nome,
        razao_social,
        cnpj,
        plano,
        status,
        preco_armacao_centavos,
        preco_prova_centavos,
        forma_cobranca,
        limite_armacoes_mes,
        limite_provas_mes,
        limite_req_min,
        max_marcas,
        fatura_unica,
        mostrar_selo_provotica,
        contrato_assinado_em,
        dpa_assinado_em
      )
      VALUES (
        ${nome},
        ${dados.razaoSocial ?? null},
        ${dados.cnpj ?? null},
        ${plano},
        ${status},
        ${dados.precoArmacaoCentavos ?? null},
        ${dados.precoProvaCentavos ?? null},
        ${formaCobranca},
        ${limiteArmacoesMes},
        ${limiteProvasMes},
        ${limiteReqMin},
        ${maxMarcas},
        ${dados.faturaUnica ?? true},
        ${dados.mostrarSeloProvotica ?? true},
        ${dados.contratoAssinadoEm ?? null},
        ${dados.dpaAssinadoEm ?? null}
      )
      RETURNING id
    `;

    if (dados.marcas && dados.marcas.length > 0) {
      for (const marca of dados.marcas) {
        const nomeMarca = marca.nome.trim();
        if (!nomeMarca) continue;
        await tx`
          INSERT INTO empresa_marcas (empresa_id, nome, cnpj)
          VALUES (${criada.id}, ${nomeMarca}, ${marca.cnpj ?? null})
        `;
      }
    }

    await registrarAuditoriaTx(tx, operadorId, "empresa.criar", "empresa", criada.id, {
      nome,
      plano,
      status,
    });

    const detalhe = await buscarDetalheEmpresaTx(tx, criada.id);
    if (!detalhe) {
      throw new Error("Falha ao carregar empresa recem-criada");
    }
    return detalhe;
  });
}

export async function atualizarEmpresaInterno(
  operadorId: string,
  empresaId: string,
  dados: AtualizarEmpresaInternoDados,
): Promise<EmpresaDetalheInterno | null> {
  return withOperadorInterno(operadorId, async (tx) => {
    const atual = await buscarDetalheEmpresaTx(tx, empresaId);
    if (!atual) return null;

    const nome = dados.nome !== undefined ? dados.nome.trim() : atual.nome;
    const razaoSocial = dados.razaoSocial !== undefined ? dados.razaoSocial : atual.razaoSocial;
    const cnpj = dados.cnpj !== undefined ? dados.cnpj : atual.cnpj;
    const plano = dados.plano !== undefined ? dados.plano.trim() : atual.plano;
    const status = dados.status !== undefined ? dados.status : atual.status;
    const precoArmacaoCentavos =
      dados.precoArmacaoCentavos !== undefined
        ? dados.precoArmacaoCentavos
        : atual.precoArmacaoCentavos;
    const precoProvaCentavos =
      dados.precoProvaCentavos !== undefined
        ? dados.precoProvaCentavos
        : atual.precoProvaCentavos;
    const formaCobranca =
      dados.formaCobranca !== undefined ? dados.formaCobranca.trim() : atual.formaCobranca;
    const limiteArmacoesMes =
      dados.limiteArmacoesMes !== undefined ? dados.limiteArmacoesMes : atual.limiteArmacoesMes;
    const limiteProvasMes =
      dados.limiteProvasMes !== undefined ? dados.limiteProvasMes : atual.limiteProvasMes;
    const limiteReqMin =
      dados.limiteReqMin !== undefined ? dados.limiteReqMin : atual.limiteReqMin;
    const maxMarcas = dados.maxMarcas !== undefined ? Math.max(1, dados.maxMarcas) : atual.maxMarcas;
    const faturaUnica =
      dados.faturaUnica !== undefined ? dados.faturaUnica : atual.faturaUnica;
    const mostrarSeloProvotica =
      dados.mostrarSeloProvotica !== undefined
        ? dados.mostrarSeloProvotica
        : atual.mostrarSeloProvotica;
    const contratoAssinadoEm =
      dados.contratoAssinadoEm !== undefined
        ? dados.contratoAssinadoEm
        : atual.contratoAssinadoEm;
    const dpaAssinadoEm =
      dados.dpaAssinadoEm !== undefined ? dados.dpaAssinadoEm : atual.dpaAssinadoEm;

    await tx`
      UPDATE empresas
      SET
        nome = ${nome},
        razao_social = ${razaoSocial},
        cnpj = ${cnpj},
        plano = ${plano},
        status = ${status},
        preco_armacao_centavos = ${precoArmacaoCentavos},
        preco_prova_centavos = ${precoProvaCentavos},
        forma_cobranca = ${formaCobranca},
        limite_armacoes_mes = ${limiteArmacoesMes},
        limite_provas_mes = ${limiteProvasMes},
        limite_req_min = ${limiteReqMin},
        max_marcas = ${maxMarcas},
        fatura_unica = ${faturaUnica},
        mostrar_selo_provotica = ${mostrarSeloProvotica},
        contrato_assinado_em = ${contratoAssinadoEm},
        dpa_assinado_em = ${dpaAssinadoEm},
        atualizado_em = now()
      WHERE id = ${empresaId}
    `;

    if (dados.marcas !== undefined) {
      await tx`DELETE FROM empresa_marcas WHERE empresa_id = ${empresaId}`;
      for (const marca of dados.marcas) {
        const nomeMarca = marca.nome.trim();
        if (!nomeMarca) continue;
        await tx`
          INSERT INTO empresa_marcas (empresa_id, nome, cnpj)
          VALUES (${empresaId}, ${nomeMarca}, ${marca.cnpj ?? null})
        `;
      }
    }

    await registrarAuditoriaTx(tx, operadorId, "empresa.atualizar", "empresa", empresaId, {
      campos: Object.keys(dados),
    });

    return buscarDetalheEmpresaTx(tx, empresaId);
  });
}

export async function alterarStatusEmpresaInterno(
  operadorId: string,
  empresaId: string,
  novoStatus: "suspensa" | "ativa" | "em_teste",
): Promise<EmpresaDetalheInterno | null> {
  return withOperadorInterno(operadorId, async (tx) => {
    const atual = await buscarDetalheEmpresaTx(tx, empresaId);
    if (!atual) return null;

    await tx`
      UPDATE empresas
      SET status = ${novoStatus}, atualizado_em = now()
      WHERE id = ${empresaId}
    `;

    const acao = novoStatus === "suspensa" ? "empresa.suspender" : "empresa.reativar";
    await registrarAuditoriaTx(tx, operadorId, acao, "empresa", empresaId, {
      statusAnterior: atual.status,
      statusNovo: novoStatus,
    });

    return buscarDetalheEmpresaTx(tx, empresaId);
  });
}

export async function listarAuditoriaInterna(
  operadorId: string,
  filtros: { alvoId?: string; limite?: number } = {},
): Promise<AuditoriaInternaRegistro[]> {
  return withOperadorInterno(operadorId, async (tx) => {
    const alvoId = filtros.alvoId ?? null;
    const limite = Math.min(Math.max(filtros.limite ?? 50, 1), 200);
    const rows = await tx<
      Array<{
        id: string;
        operador_id: string;
        acao: string;
        alvo_tipo: string;
        alvo_id: string;
        detalhes: Record<string, unknown>;
        criado_em: string | Date;
      }>
    >`
      SELECT id, operador_id, acao, alvo_tipo, alvo_id, detalhes, criado_em
      FROM auditoria_interna
      WHERE (${alvoId}::text IS NULL OR alvo_id = ${alvoId})
      ORDER BY criado_em DESC
      LIMIT ${limite}
    `;
    return rows.map((r) => ({
      id: r.id,
      operadorId: r.operador_id,
      acao: r.acao,
      alvoTipo: r.alvo_tipo,
      alvoId: r.alvo_id,
      detalhes: r.detalhes ?? {},
      criadoEm: formatarTimestampIso(r.criado_em),
    }));
  });
}
