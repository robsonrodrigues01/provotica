// packages/db/src/eventos.ts
// Modulo de metricas agregadas e eventos anonimos do Provotica (Fase 6)
// Leitura com withLoja (papel provotica_app sob RLS)
// Escrita pela funcao SECURITY DEFINER registrar_evento

import { withLoja, getSqlApp, reintentarConexao } from "./connection";
import { saldoDaLoja } from "./billing";

export type TipoEvento =
  | "visita"
  | "produto_visto"
  | "prova_camera"
  | "prova_foto"
  | "quero_este"
  | "favorito"
  | "compartilhamento"
  | "busca_sem_resultado";

export const TIPOS_EVENTO: readonly TipoEvento[] = [
  "visita",
  "produto_visto",
  "prova_camera",
  "prova_foto",
  "quero_este",
  "favorito",
  "compartilhamento",
  "busca_sem_resultado",
] as const;

export type DiasIndicadores = 7 | 30 | 90;

export interface Indicadores {
  dias: DiasIndicadores;
  de: string;
  ate: string; // AAAA-MM-DD
  totais: {
    visitas: number;
    modelosVistos: number;
    provasCamera: number;
    provasFoto: number;
    cliquesQueroEste: number;
    favoritos: number;
    compartilhamentos: number;
    conversao: number; // cliques/visitas, 0 se visitas=0, entre 0 e 1
  };
  serie: { dia: string; visitas: number; cliques: number }[]; // um item por dia do periodo, com zeros
  ranking: {
    produtoId: string;
    nome: string;
    vistas: number;
    provas: number;
    cliques: number;
  }[]; // ordenado por cliques, provas, vistas; so produtos com algum evento
  semVisita: { produtoId: string; nome: string }[]; // produtos da loja sem nenhuma vista no periodo
  buscasSemResultado: { termo: string; quantidade: number }[]; // top 20
  uso: { produtos: number; saldoCreditos: number };
}

/**
 * Registra evento anonimo no banco via funcao SECURITY DEFINER registrar_evento.
 * Seguro para ser chamado sem sessao ativa (usa conexao app com permissao de execucao).
 */
export async function registrarEvento(
  lojaId: string,
  e: { tipo: TipoEvento; produtoId?: string | null; termo?: string | null },
): Promise<void> {
  return reintentarConexao(async () => {
    const sql = getSqlApp();
    await sql`
      SELECT registrar_evento(
        ${lojaId}::uuid,
        ${e.tipo},
        ${e.produtoId ?? null}::uuid,
        ${e.termo ?? null}
      )
    `;
  });
}

/**
 * Limpa eventos com mais de 400 dias via funcao SECURITY DEFINER eventos_limpar_antigos.
 * Retorna o numero de linhas deletadas.
 */
export async function limparEventosAntigos(): Promise<number> {
  return reintentarConexao(async () => {
    const sql = getSqlApp();
    const [res] = await sql<Array<{ eventos_limpar_antigos: number }>>`
      SELECT eventos_limpar_antigos()
    `;
    return Number(res?.eventos_limpar_antigos ?? 0);
  });
}

/**
 * Gera lista de datas no formato YYYY-MM-DD para o periodo especificado no fuso America/Sao_Paulo.
 */
function obterPeriodo(dias: DiasIndicadores): { de: string; ate: string; diasLista: string[] } {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const ate = f.format(new Date()); // YYYY-MM-DD
  const [ano, mes, dia] = ate.split("-").map(Number);
  // Meio-dia UTC para evitar alteracoes de dia em diferencas de horario de verao
  const baseUtc = new Date(Date.UTC(ano, mes - 1, dia, 12, 0, 0));

  const diasLista: string[] = [];
  for (let i = dias - 1; i >= 0; i--) {
    const d = new Date(baseUtc.getTime() - i * 86400000);
    const anoD = d.getUTCFullYear();
    const mesD = String(d.getUTCMonth() + 1).padStart(2, "0");
    const diaD = String(d.getUTCDate()).padStart(2, "0");
    diasLista.push(`${anoD}-${mesD}-${diaD}`);
  }
  const de = diasLista[0];
  return { de, ate, diasLista };
}

/**
 * Consulta indicadores consolidados da loja para 7, 30 ou 90 dias.
 * Executa leituras com withLoja (papel provotica_app sujeito a RLS).
 */
export async function indicadoresDaLoja(
  lojaId: string,
  dias: DiasIndicadores = 7,
): Promise<Indicadores> {
  const { de, ate, diasLista } = obterPeriodo(dias);

  // Consulta de saldo via billing existente (fora da transacao withLoja para evitar concorrencia)
  const saldo = await saldoDaLoja(lojaId);

  return withLoja(lojaId, async (sql) => {
    // 1. Totais por tipo no periodo
    const totaisRows = await sql<Array<{ tipo: string; total: string | number }>>`
      SELECT tipo, COALESCE(SUM(quantidade), 0) AS total
      FROM eventos_dia
      WHERE dia >= ${de}::date AND dia <= ${ate}::date
      GROUP BY tipo
    `;

    const mapTotais: Record<string, number> = {};
    for (const r of totaisRows) {
      mapTotais[r.tipo] = Number(r.total);
    }

    const visitas = mapTotais["visita"] ?? 0;
    const modelosVistos = mapTotais["produto_visto"] ?? 0;
    const provasCamera = mapTotais["prova_camera"] ?? 0;
    const provasFoto = mapTotais["prova_foto"] ?? 0;
    const cliquesQueroEste = mapTotais["quero_este"] ?? 0;
    const favoritos = mapTotais["favorito"] ?? 0;
    const compartilhamentos = mapTotais["compartilhamento"] ?? 0;

    let conversao = 0;
    if (visitas > 0) {
      conversao = Math.min(1, Math.max(0, cliquesQueroEste / visitas));
    }

    // 2. Serie temporal dia a dia (visitas e cliques quero_este)
    const serieRows = await sql<Array<{ dia: string; tipo: string; total: string | number }>>`
      SELECT to_char(dia, 'YYYY-MM-DD') AS dia, tipo, COALESCE(SUM(quantidade), 0) AS total
      FROM eventos_dia
      WHERE dia >= ${de}::date AND dia <= ${ate}::date
        AND tipo IN ('visita', 'quero_este')
      GROUP BY dia, tipo
    `;

    const mapaSerie: Record<string, { visitas: number; cliques: number }> = {};
    for (const r of serieRows) {
      const dStr = String(r.dia);
      if (!mapaSerie[dStr]) {
        mapaSerie[dStr] = { visitas: 0, cliques: 0 };
      }
      if (r.tipo === "visita") {
        mapaSerie[dStr].visitas = Number(r.total);
      } else if (r.tipo === "quero_este") {
        mapaSerie[dStr].cliques = Number(r.total);
      }
    }

    const serie = diasLista.map((dStr) => ({
      dia: dStr,
      visitas: mapaSerie[dStr]?.visitas ?? 0,
      cliques: mapaSerie[dStr]?.cliques ?? 0,
    }));

    // 3. Ranking de produtos com algum evento
    const rankingRows = await sql<
      Array<{
        produto_id: string;
        nome: string;
        vistas: string | number;
        provas: string | number;
        cliques: string | number;
      }>
    >`
      SELECT
        p.id AS produto_id,
        p.nome,
        COALESCE(SUM(CASE WHEN e.tipo = 'produto_visto' THEN e.quantidade ELSE 0 END), 0)::int AS vistas,
        COALESCE(SUM(CASE WHEN e.tipo IN ('prova_camera', 'prova_foto') THEN e.quantidade ELSE 0 END), 0)::int AS provas,
        COALESCE(SUM(CASE WHEN e.tipo = 'quero_este' THEN e.quantidade ELSE 0 END), 0)::int AS cliques
      FROM produtos p
      JOIN eventos_dia e ON e.produto_id = p.id
      WHERE e.dia >= ${de}::date AND e.dia <= ${ate}::date
      GROUP BY p.id, p.nome
      HAVING COALESCE(SUM(e.quantidade), 0) > 0
      ORDER BY cliques DESC, provas DESC, vistas DESC, p.nome ASC
    `;

    const ranking = rankingRows.map((r) => ({
      produtoId: String(r.produto_id),
      nome: String(r.nome),
      vistas: Number(r.vistas),
      provas: Number(r.provas),
      cliques: Number(r.cliques),
    }));

    // 4. Produtos sem nenhuma vista no periodo
    const semVisitaRows = await sql<Array<{ id: string; nome: string }>>`
      SELECT p.id, p.nome
      FROM produtos p
      WHERE NOT EXISTS (
        SELECT 1
        FROM eventos_dia e
        WHERE e.produto_id = p.id
          AND e.tipo = 'produto_visto'
          AND e.dia >= ${de}::date AND e.dia <= ${ate}::date
      )
      ORDER BY p.nome ASC
    `;

    const semVisita = semVisitaRows.map((r) => ({
      produtoId: String(r.id),
      nome: String(r.nome),
    }));

    // 5. Top 20 buscas sem resultado
    const buscasRows = await sql<Array<{ termo: string; quantidade: string | number }>>`
      SELECT termo, COALESCE(SUM(quantidade), 0)::int AS quantidade
      FROM eventos_dia
      WHERE tipo = 'busca_sem_resultado'
        AND dia >= ${de}::date AND dia <= ${ate}::date
        AND termo IS NOT NULL
      GROUP BY termo
      ORDER BY quantidade DESC, termo ASC
      LIMIT 20
    `;

    const buscasSemResultado = buscasRows.map((r) => ({
      termo: String(r.termo),
      quantidade: Number(r.quantidade),
    }));

    // 6. Contagem de produtos da loja
    const [contagemRow] = await sql<Array<{ total: string | number }>>`
      SELECT COUNT(*)::int AS total FROM produtos
    `;
    const produtosTotal = Number(contagemRow?.total ?? 0);

    return {
      dias,
      de,
      ate,
      totais: {
        visitas,
        modelosVistos,
        provasCamera,
        provasFoto,
        cliquesQueroEste,
        favoritos,
        compartilhamentos,
        conversao,
      },
      serie,
      ranking,
      semVisita,
      buscasSemResultado,
      uso: {
        produtos: produtosTotal,
        saldoCreditos: saldo.total,
      },
    };
  });
}
