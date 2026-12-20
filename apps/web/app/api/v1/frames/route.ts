import { after, NextResponse } from 'next/server';
import { listarArmacoesEmpresa } from '@provotica/db';
import { idPublicoJob3d, STATUS_JOB_3D, type StatusJob3d } from '@provotica/shared';
import { concluirEnvio, enviarArmacao, ErroApi, jobPublico, lerEnvio, rotaApi } from '@/lib/api-publica';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Envia uma armacao. O 3D e gerado depois da resposta. */
export const POST = rotaApi(
  async (conta, request) => {
    const job = await enviarArmacao(conta, await lerEnvio(request));
    after(() => concluirEnvio(job));
    return NextResponse.json({ job_id: idPublicoJob3d(job.id), status: job.status }, { status: 202 });
  },
  { envio: true },
);

function inteiro(valor: string | null, padrao: number, min: number, max: number): number {
  if (valor === null) return padrao;
  const n = Number(valor);
  if (!/^\d+$/.test(valor) || n < min || n > max) {
    throw new ErroApi(400, 'invalid_request', `Use limit de 1 a 100 e offset a partir de 0.`);
  }
  return n;
}

export const GET = rotaApi(async ({ empresaId, ambiente }, request) => {
  const q = new URL(request.url).searchParams;
  const status = q.get('status');
  if (status !== null && !(STATUS_JOB_3D as readonly string[]).includes(status)) {
    throw new ErroApi(400, 'invalid_request', `status deve ser um de: ${STATUS_JOB_3D.join(', ')}.`);
  }
  const limite = inteiro(q.get('limit'), 50, 1, 100);
  const jobs = await listarArmacoesEmpresa(empresaId, {
    ambiente,
    sku: q.get('sku') ?? undefined,
    status: (status as StatusJob3d | null) ?? undefined,
    limite: limite + 1,
    inicio: inteiro(q.get('offset'), 0, 0, 1_000_000),
  });
  return NextResponse.json({
    data: jobs.slice(0, limite).map((job) => {
      const { id, ...resto } = jobPublico(job);
      return { job_id: id, ...resto };
    }),
    has_more: jobs.length > limite,
  });
});
