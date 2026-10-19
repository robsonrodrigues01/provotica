import { withLoja, saldoDaLoja } from '@provotica/db';

export type DiasIndicadores = 7 | 30 | 90;

export interface Indicadores {
  dias: DiasIndicadores;
  de: string;
  ate: string;
  totais: {
    visitas: number;
    modelosVistos: number;
    provasCamera: number;
    provasFoto: number;
    cliquesQueroEste: number;
    favoritos: number;
    compartilhamentos: number;
    conversao: number;
  };
  serie: { dia: string; visitas: number; cliques: number }[];
  ranking: { produtoId: string; nome: string; vistas: number; provas: number; cliques: number }[];
  semVisita: { produtoId: string; nome: string }[];
  buscasSemResultado: { termo: string; quantidade: number }[];
  uso: { produtos: number; saldoCreditos: number };
}

export function obterDatasPeriodo(dias: DiasIndicadores): {
  de: string;
  ate: string;
  listaDias: string[];
} {
  const agoraSP = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
  const listaDias: string[] = [];

  for (let i = dias - 1; i >= 0; i--) {
    const d = new Date(agoraSP);
    d.setDate(d.getDate() - i);
    const ano = d.getFullYear();
    const mes = String(d.getMonth() + 1).padStart(2, '0');
    const dia = String(d.getDate()).padStart(2, '0');
    listaDias.push(`${ano}-${mes}-${dia}`);
  }

  return {
    de: listaDias[0],
    ate: listaDias[listaDias.length - 1],
    listaDias,
  };
}

export async function obterIndicadoresDaLoja(
  lojaId: string,
  dias: DiasIndicadores
): Promise<Indicadores> {
  // Se @provotica/db já exportar indicadoresDaLoja, utiliza a função oficial
  try {
    const db = await import('@provotica/db');
    if (typeof (db as any).indicadoresDaLoja === 'function') {
      return await (db as any).indicadoresDaLoja(lojaId, dias);
    }
  } catch {}

  // Fallback seguro programado rigorosamente contra o contrato da Fase 6
  const { de, ate, listaDias } = obterDatasPeriodo(dias);

  return await withLoja(lojaId, async (sql) => {
    // 1. Consulta eventos no período
    let eventosRows: Array<{
      dia: string;
      tipo: string;
      produto_id: string | null;
      termo: string | null;
      quantidade: number;
    }> = [];

    try {
      const rows = await sql<
        Array<{
          dia: string;
          tipo: string;
          produto_id: string | null;
          termo: string | null;
          quantidade: number;
        }>
      >`
        SELECT dia::text, tipo, produto_id::text, termo, quantidade
        FROM eventos_dia
        WHERE dia >= ${de}::date AND dia <= ${ate}::date
      `;
      eventosRows = rows || [];
    } catch (err: any) {
      // 42P01: tabela eventos_dia ainda não criada
      if (err?.code !== '42P01') {
        throw err;
      }
    }

    // 2. Consulta produtos da loja (respeita RLS)
    const produtos = await sql<Array<{ id: string; nome: string }>>`
      SELECT id::text, nome
      FROM produtos
      ORDER BY criado_em DESC
    `;

    // 3. Consulta saldo de créditos
    let saldoCreditos = 0;
    try {
      const saldo = await saldoDaLoja(lojaId);
      saldoCreditos = saldo?.total ?? 0;
    } catch {}

    // 4. Calcula totais agregados
    let visitas = 0;
    let modelosVistos = 0;
    let provasCamera = 0;
    let provasFoto = 0;
    let cliquesQueroEste = 0;
    let favoritos = 0;
    let compartilhamentos = 0;

    for (const r of eventosRows) {
      const qtd = Number(r.quantidade) || 0;
      switch (r.tipo) {
        case 'visita':
          visitas += qtd;
          break;
        case 'produto_visto':
          modelosVistos += qtd;
          break;
        case 'prova_camera':
          provasCamera += qtd;
          break;
        case 'prova_foto':
          provasFoto += qtd;
          break;
        case 'quero_este':
          cliquesQueroEste += qtd;
          break;
        case 'favorito':
          favoritos += qtd;
          break;
        case 'compartilhamento':
          compartilhamentos += qtd;
          break;
      }
    }

    const conversao = visitas > 0 ? Number((cliquesQueroEste / visitas).toFixed(4)) : 0;

    // 5. Série temporal dia a dia (garante todos os dias com zero se vazios)
    const serie = listaDias.map((dia) => {
      let vDia = 0;
      let cDia = 0;
      for (const r of eventosRows) {
        if (r.dia === dia) {
          const qtd = Number(r.quantidade) || 0;
          if (r.tipo === 'visita') vDia += qtd;
          if (r.tipo === 'quero_este') cDia += qtd;
        }
      }
      return {
        dia,
        visitas: vDia,
        cliques: cDia,
      };
    });

    // 6. Ranking de modelos (apenas produtos com algum evento no período)
    const ranking: Array<{
      produtoId: string;
      nome: string;
      vistas: number;
      provas: number;
      cliques: number;
    }> = [];

    const produtosVistosIds = new Set<string>();

    for (const p of produtos) {
      let vistasP = 0;
      let provasP = 0;
      let cliquesP = 0;

      for (const r of eventosRows) {
        if (r.produto_id === p.id) {
          const qtd = Number(r.quantidade) || 0;
          if (r.tipo === 'produto_visto') {
            vistasP += qtd;
            produtosVistosIds.add(p.id);
          } else if (r.tipo === 'prova_camera' || r.tipo === 'prova_foto') {
            provasP += qtd;
          } else if (r.tipo === 'quero_este') {
            cliquesP += qtd;
          }
        }
      }

      if (vistasP > 0 || provasP > 0 || cliquesP > 0) {
        ranking.push({
          produtoId: p.id,
          nome: p.nome,
          vistas: vistasP,
          provas: provasP,
          cliques: cliquesP,
        });
      }
    }

    ranking.sort((a, b) => {
      if (b.cliques !== a.cliques) return b.cliques - a.cliques;
      if (b.provas !== a.provas) return b.provas - a.provas;
      return b.vistas - a.vistas;
    });

    // 7. Armações sem nenhuma visita no período
    const semVisita = produtos
      .filter((p) => !produtosVistosIds.has(p.id))
      .map((p) => ({
        produtoId: p.id,
        nome: p.nome,
      }));

    // 8. Buscas sem resultado (top 20)
    const mapaBuscas = new Map<string, number>();
    for (const r of eventosRows) {
      if (r.tipo === 'busca_sem_resultado' && r.termo) {
        const qtd = Number(r.quantidade) || 0;
        mapaBuscas.set(r.termo, (mapaBuscas.get(r.termo) || 0) + qtd);
      }
    }

    const buscasSemResultado = Array.from(mapaBuscas.entries())
      .map(([termo, quantidade]) => ({ termo, quantidade }))
      .sort((a, b) => b.quantidade - a.quantidade)
      .slice(0, 20);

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
        produtos: produtos.length,
        saldoCreditos,
      },
    };
  });
}
