// Jobs 3D: fila de producao. Empresa e pipeline usam withEmpresa (RLS); a revisao usa withOperadorInterno.

import type { Sql } from "postgres";
import { validarRevisaoJob3d, type RevisaoJob3d, type StatusJob3d } from "@provotica/shared";
import { withEmpresa, withOperadorInterno } from "./connection";
import { registrarAuditoriaTx } from "./interno";

export interface FichaJob3d {
  marca: string;
  modelo: string;
  material: string;
  frenteMm: number;
  ponteMm: number;
  hasteMm: number;
}

export interface FotoJob3d {
  posicao: string;
  chave: string;
}

export interface Job3d {
  id: string;
  empresaId: string;
  sku: string;
  nome: string;
  status: StatusJob3d;
  ficha: FichaJob3d;
  fotos: FotoJob3d[];
  glbChave: string | null;
  motivoFalha: string | null;
  revisadoEm: string | null;
  prazoEm: string;
  criadoEm: string;
}

export interface Job3dFila extends Job3d {
  empresaNome: string;
}

export interface KpisFila3d {
  naFila: number;
  emProducao: number;
  aguardandoRevisao: number;
  reprovadosHoje: number;
}

interface JobRow {
  id: string;
  empresa_id: string;
  empresa_nome?: string;
  sku: string;
  nome: string;
  status: StatusJob3d;
  ficha: FichaJob3d;
  fotos: FotoJob3d[];
  glb_chave: string | null;
  motivo_falha: string | null;
  revisado_em: Date | null;
  prazo_em: Date;
  criado_em: Date;
}

function mapear(r: JobRow): Job3d {
  return {
    id: r.id,
    empresaId: r.empresa_id,
    sku: r.sku,
    nome: r.nome,
    status: r.status,
    ficha: r.ficha,
    fotos: r.fotos,
    glbChave: r.glb_chave,
    motivoFalha: r.motivo_falha,
    revisadoEm: r.revisado_em?.toISOString() ?? null,
    prazoEm: r.prazo_em.toISOString(),
    criadoEm: r.criado_em.toISOString(),
  };
}

const mapearFila = (r: JobRow): Job3dFila => ({ ...mapear(r), empresaNome: r.empresa_nome ?? "" });

export async function criarJob3d(
  empresaId: string,
  dados: { sku: string; nome: string; ficha: FichaJob3d; fotos: FotoJob3d[] },
): Promise<Job3d> {
  return withEmpresa(empresaId, async (tx) => {
    const [row] = await tx<JobRow[]>`
      INSERT INTO jobs_3d (empresa_id, sku, nome, ficha, fotos)
      VALUES (${empresaId}, ${dados.sku}, ${dados.nome},
              ${tx.json({ ...dados.ficha })}, ${tx.json(dados.fotos.map((f) => ({ ...f })))})
      RETURNING *
    `;
    return mapear(row);
  });
}

export async function obterJob3d(empresaId: string, jobId: string): Promise<Job3d | null> {
  return withEmpresa(empresaId, async (tx) => {
    const [row] = await tx<JobRow[]>`SELECT * FROM jobs_3d WHERE id = ${jobId}`;
    return row ? mapear(row) : null;
  });
}

/** queued -> processing. Devolve null se outro processo ja pegou o job. */
export async function iniciarJob3d(empresaId: string, jobId: string): Promise<Job3d | null> {
  return withEmpresa(empresaId, async (tx) => {
    const [row] = await tx<JobRow[]>`
      UPDATE jobs_3d SET status = 'processing', atualizado_em = now()
      WHERE id = ${jobId} AND status = 'queued'
      RETURNING *
    `;
    return row ? mapear(row) : null;
  });
}

/** processing -> review (com o GLB) ou processing -> failed (com o motivo). */
export async function concluirProducaoJob3d(
  empresaId: string,
  jobId: string,
  resultado: { glbChave: string } | { motivo: string },
): Promise<Job3d | null> {
  return withEmpresa(empresaId, async (tx) => {
    const ok = "glbChave" in resultado;
    const [row] = await tx<JobRow[]>`
      UPDATE jobs_3d
      SET status = ${ok ? "review" : "failed"},
          glb_chave = ${ok ? resultado.glbChave : null},
          motivo_falha = ${ok ? null : resultado.motivo},
          atualizado_em = now()
      WHERE id = ${jobId} AND status = 'processing'
      RETURNING *
    `;
    return row ? mapear(row) : null;
  });
}

/** Biblioteca 3D da Empresa: so o que passou pela revisao. */
export async function listarBibliotecaEmpresa(empresaId: string): Promise<Job3d[]> {
  return withEmpresa(empresaId, async (tx) => {
    const rows = await tx<JobRow[]>`SELECT * FROM jobs_3d WHERE status = 'done' ORDER BY revisado_em DESC`;
    return rows.map(mapear);
  });
}

export async function obterFila3dInterno(operadorId: string): Promise<{ kpis: KpisFila3d; jobs: Job3dFila[] }> {
  return withOperadorInterno(operadorId, async (tx) => {
    const [kpis] = await tx<KpisFila3d[]>`
      SELECT
        COUNT(*) FILTER (WHERE status = 'queued')::int AS "naFila",
        COUNT(*) FILTER (WHERE status = 'processing')::int AS "emProducao",
        COUNT(*) FILTER (WHERE status = 'review')::int AS "aguardandoRevisao",
        COUNT(*) FILTER (
          WHERE status = 'failed' AND revisado_por IS NOT NULL
            AND revisado_em >= date_trunc('day', now(), 'America/Sao_Paulo')
        )::int AS "reprovadosHoje"
      FROM jobs_3d
    `;
    // shortcut: sem paginacao; a aba Reprovados mostra so os ultimos 30 dias. Paginar quando a fila crescer.
    const rows = await tx<JobRow[]>`
      SELECT j.*, e.nome AS empresa_nome
      FROM jobs_3d j JOIN empresas e ON e.id = j.empresa_id
      WHERE j.status IN ('queued', 'processing', 'review')
         OR (j.status = 'failed' AND j.revisado_por IS NOT NULL AND j.revisado_em > now() - interval '30 days')
      ORDER BY j.prazo_em, j.criado_em
    `;
    return { kpis, jobs: rows.map(mapearFila) };
  });
}

async function buscarFilaTx(tx: Sql, jobId: string): Promise<Job3dFila | null> {
  const [row] = await tx<JobRow[]>`
    SELECT j.*, e.nome AS empresa_nome
    FROM jobs_3d j JOIN empresas e ON e.id = j.empresa_id
    WHERE j.id = ${jobId}
  `;
  return row ? mapearFila(row) : null;
}

export async function obterJob3dInterno(operadorId: string, jobId: string): Promise<Job3dFila | null> {
  return withOperadorInterno(operadorId, (tx) => buscarFilaTx(tx, jobId));
}

/** review -> done | failed, com auditoria na mesma transacao. O evento de webhook sai pelo gatilho do banco. */
export async function revisarJob3d(
  operadorId: string,
  jobId: string,
  revisao: RevisaoJob3d,
): Promise<{ ok: true; job: Job3dFila } | { ok: false; erro: "nao_encontrado" | "fora_de_revisao" }> {
  const validacao = validarRevisaoJob3d(revisao);
  if (!validacao.ok) throw new Error(validacao.erro);
  const r = validacao.revisao;

  return withOperadorInterno(operadorId, async (tx) => {
    const aprovar = r.decisao === "aprovar";
    const atualizados = await tx`
      UPDATE jobs_3d
      SET status = ${aprovar ? "done" : "failed"},
          checklist = ${r.decisao === "aprovar" ? tx.json(r.checklist) : null},
          motivo_falha = ${r.decisao === "reprovar" ? r.motivo : null},
          revisado_por = ${operadorId},
          revisado_em = now(),
          atualizado_em = now()
      WHERE id = ${jobId} AND status = 'review'
      RETURNING id
    `;
    const job = await buscarFilaTx(tx, jobId);
    if (!job) return { ok: false, erro: "nao_encontrado" } as const;
    if (atualizados.length === 0) return { ok: false, erro: "fora_de_revisao" } as const;

    await registrarAuditoriaTx(
      tx,
      operadorId,
      aprovar ? "job3d.aprovar" : "job3d.reprovar",
      "job_3d",
      jobId,
      { empresaId: job.empresaId, sku: job.sku, ...(r.decisao === "reprovar" ? { motivo: r.motivo } : {}) },
    );
    return { ok: true, job } as const;
  });
}
