// Jobs 3D: fila de producao. Empresa e pipeline usam withEmpresa (RLS); a revisao usa withOperadorInterno.

import type { Sql } from "postgres";
import { validarRevisaoJob3d, type AmbienteEmpresa, type RevisaoJob3d, type StatusJob3d } from "@provotica/shared";
import { getSqlOwner, withEmpresa, withOperadorInterno } from "./connection";
import type { StatusEmpresa } from "./empresas";
import { registrarAuditoriaTx } from "./interno";

/** null = a Empresa nao informou (na API publica so SKU e fotos sao obrigatorios). */
export interface FichaJob3d {
  marca: string | null;
  modelo: string;
  material: string | null;
  frenteMm: number | null;
  ponteMm: number | null;
  hasteMm: number | null;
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
  ambiente: AmbienteEmpresa;
  marcaDagua: boolean;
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
  ambiente: AmbienteEmpresa;
  marca_dagua: boolean;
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
    ambiente: r.ambiente,
    marcaDagua: r.marca_dagua,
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

export interface NovoJob3d {
  sku: string;
  nome: string;
  ficha: FichaJob3d;
  fotos: FotoJob3d[];
  ambiente?: AmbienteEmpresa;
}

async function inserirJobTx(tx: Sql, empresaId: string, dados: NovoJob3d, consomeFranquia: boolean): Promise<Job3d> {
  const [row] = await tx<JobRow[]>`
    INSERT INTO jobs_3d (empresa_id, sku, nome, ficha, fotos, ambiente, consome_franquia)
    VALUES (${empresaId}, ${dados.sku}, ${dados.nome},
            ${tx.json({ ...dados.ficha })}, ${tx.json(dados.fotos.map((f) => ({ ...f })))},
            ${dados.ambiente ?? "live"}, ${consomeFranquia})
    RETURNING *
  `;
  return mapear(row);
}

export async function criarJob3d(empresaId: string, dados: NovoJob3d): Promise<Job3d> {
  return withEmpresa(empresaId, (tx) => inserirJobTx(tx, empresaId, dados, false));
}

/** Motivo da recusa antes de gastar franquia; null se a conta pode enviar neste ambiente. */
export function recusaDaConta(
  status: StatusEmpresa,
  ambiente: AmbienteEmpresa,
): "conta_suspensa" | "contrato_inativo" | null {
  if (status === "suspensa") return "conta_suspensa";
  return ambiente === "live" && status === "em_teste" ? "contrato_inativo" : null;
}

/**
 * Cria o job e, em producao, consome 1 armacao da franquia do mes na mesma transacao.
 * O sandbox nao consome. Se o job falhar, o gatilho jobs_3d_franquia devolve.
 */
export async function criarJob3dComFranquia(
  empresaId: string,
  dados: NovoJob3d & { ambiente: AmbienteEmpresa },
): Promise<
  { ok: true; job: Job3d } | { ok: false; erro: "conta_suspensa" | "contrato_inativo" | "franquia_esgotada" }
> {
  return withEmpresa(empresaId, async (tx) => {
    // O lock serializa envios simultaneos da conta: o limite nao e ultrapassado.
    const [conta] = await tx<{ status: StatusEmpresa; limite: number; usadas: number }[]>`
      SELECT status, limite_armacoes_mes AS limite,
             CASE WHEN uso_competencia < competencia_atual() THEN 0 ELSE armacoes_usadas_mes END AS usadas
      FROM empresas WHERE id = ${empresaId} FOR UPDATE
    `;
    const recusa = recusaDaConta(conta.status, dados.ambiente);
    if (recusa) return { ok: false, erro: recusa } as const;

    const live = dados.ambiente === "live";
    if (live) {
      if (conta.usadas >= conta.limite) return { ok: false, erro: "franquia_esgotada" } as const;
      const usadas = conta.usadas + 1;
      await tx`
        UPDATE empresas
        SET armacoes_usadas_mes = ${usadas},
            provas_usadas_mes = CASE WHEN uso_competencia < competencia_atual() THEN 0 ELSE provas_usadas_mes END,
            uso_competencia = competencia_atual(),
            status = ${usadas >= conta.limite ? "limite_atingido" : "ativa"}
        WHERE id = ${empresaId}
      `;
    }
    return { ok: true, job: await inserirJobTx(tx, empresaId, dados, live) } as const;
  });
}

/** Virada de mes das contas que nao enviaram nada: zera o uso exibido e libera quem estava no limite. */
export async function renovarUsoMensalEmpresas(): Promise<number> {
  const r = await getSqlOwner()`
    UPDATE empresas
    SET armacoes_usadas_mes = 0, provas_usadas_mes = 0, uso_competencia = competencia_atual(),
        status = CASE WHEN status = 'limite_atingido' THEN 'ativa' ELSE status END
    WHERE uso_competencia < competencia_atual()
    RETURNING id
  `;
  return r.length;
}

export async function obterJob3d(empresaId: string, jobId: string): Promise<Job3d | null> {
  return withEmpresa(empresaId, async (tx) => {
    const [row] = await tx<JobRow[]>`SELECT id, empresa_id, sku, nome, status, ambiente, marca_dagua, ficha, fotos, glb_chave, motivo_falha, revisado_em, prazo_em, criado_em FROM jobs_3d WHERE id = ${jobId}`;
    return row ? mapear(row) : null;
  });
}

/** Armacoes da conta: o job mais recente de cada SKU no ambiente. */
export async function listarArmacoesEmpresa(
  empresaId: string,
  filtros: { ambiente: AmbienteEmpresa; sku?: string; status?: StatusJob3d; limite: number; inicio?: number },
): Promise<Job3d[]> {
  return withEmpresa(empresaId, async (tx) => {
    const rows = await tx<JobRow[]>`
      SELECT * FROM (
        SELECT DISTINCT ON (sku) * FROM jobs_3d
        WHERE ambiente = ${filtros.ambiente} AND (${filtros.sku ?? null}::text IS NULL OR sku = ${filtros.sku ?? null})
        ORDER BY sku, criado_em DESC, id
      ) j
      WHERE ${filtros.status ?? null}::text IS NULL OR status = ${filtros.status ?? null}
      ORDER BY criado_em DESC, id
      LIMIT ${filtros.limite} OFFSET ${filtros.inicio ?? 0}
    `;
    return rows.map(mapear);
  });
}

/** O 3D aprovado mais recente do SKU. `existe` separa SKU desconhecido de 3D ainda nao pronto. */
export async function obterModeloArmacao(
  empresaId: string,
  ambiente: AmbienteEmpresa,
  sku: string,
): Promise<{ existe: boolean; glbChave: string | null }> {
  return withEmpresa(empresaId, async (tx) => {
    const rows = await tx<{ status: StatusJob3d; glb_chave: string | null }[]>`
      SELECT status, glb_chave FROM jobs_3d WHERE ambiente = ${ambiente} AND sku = ${sku}
      ORDER BY (status = 'done') DESC, criado_em DESC LIMIT 1
    `;
    return { existe: rows.length > 0, glbChave: rows[0]?.status === "done" ? rows[0].glb_chave : null };
  });
}

/** Apaga todos os jobs do SKU no ambiente. Devolve as chaves dos arquivos que ficaram sem dono, ou null. */
export async function removerArmacaoEmpresa(
  empresaId: string,
  ambiente: AmbienteEmpresa,
  sku: string,
): Promise<string[] | null> {
  return withEmpresa(empresaId, async (tx) => {
    const rows = await tx<{ fotos: FotoJob3d[]; glb_chave: string | null }[]>`
      DELETE FROM jobs_3d WHERE ambiente = ${ambiente} AND sku = ${sku} RETURNING fotos, glb_chave
    `;
    if (rows.length === 0) return null;
    return rows.flatMap((r) => [...r.fotos.map((f) => f.chave), ...(r.glb_chave ? [r.glb_chave] : [])]);
  });
}

/** Jobs que ninguem esta processando: na fila sem dono, ou parados por queda do processo. */
export async function listarJobs3dParados(empresaId: string): Promise<string[]> {
  return withEmpresa(empresaId, async (tx) => {
    const rows = await tx<{ id: string }[]>`
      SELECT id FROM jobs_3d
      WHERE (status = 'queued' AND criado_em < now() - interval '2 minutes')
         OR (status = 'processing' AND atualizado_em < now() - interval '10 minutes')
      ORDER BY criado_em LIMIT 20
    `;
    return rows.map((r) => r.id);
  });
}

/**
 * queued -> processing, ou retomada de um job parado em processing ha mais de 10 min (o processo caiu).
 * Devolve null se outro processo esta com o job. Na terceira queda seguida o job vai para failed.
 */
export async function iniciarJob3d(empresaId: string, jobId: string): Promise<Job3d | null> {
  return withEmpresa(empresaId, async (tx) => {
    await tx`
      UPDATE jobs_3d
      SET status = 'failed', motivo_falha = 'O gerador de 3D está indisponível.', atualizado_em = now()
      WHERE id = ${jobId} AND status = 'processing' AND tentativas >= 3
        AND atualizado_em < now() - interval '10 minutes'
    `;
    const [row] = await tx<JobRow[]>`
      UPDATE jobs_3d SET status = 'processing', tentativas = tentativas + 1, atualizado_em = now()
      WHERE id = ${jobId}
        AND (status = 'queued' OR (status = 'processing' AND atualizado_em < now() - interval '10 minutes'))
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
export async function listarBibliotecaEmpresa(empresaId: string, ambiente?: AmbienteEmpresa): Promise<Job3d[]> {
  return withEmpresa(empresaId, async (tx) => {
    const rows = await tx<JobRow[]>`
      SELECT * FROM jobs_3d
      WHERE status = 'done' AND (${ambiente ?? null}::text IS NULL OR ambiente = ${ambiente ?? null})
      ORDER BY revisado_em DESC
    `;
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
