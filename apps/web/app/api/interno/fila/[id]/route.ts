import { after, NextRequest, NextResponse } from 'next/server';
import { obterJob3dInterno, revisarJob3d } from '@provotica/db';
import { validarRevisaoJob3d } from '@provotica/shared';
import { operadorInternoDaSessao } from '@/lib/operador-interno';
import { ehUuidValido } from '@/lib/interno-contas-validacao';
import { jobParaRevisao } from '@/lib/jobs-3d';
import { despacharWebhooks } from '@/lib/webhooks-empresa';

export const dynamic = 'force-dynamic';

type ContextoRota = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, contexto: ContextoRota) {
  const guarda = await operadorInternoDaSessao();
  if (!guarda.ok) return guarda.resposta;

  const { id } = await contexto.params;
  if (!ehUuidValido(id)) return NextResponse.json({ erro: 'ID de job inválido' }, { status: 400 });

  const job = await obterJob3dInterno(guarda.operador.id, id);
  if (!job) return NextResponse.json({ erro: 'Job 3D não encontrado' }, { status: 404 });
  return NextResponse.json({ job: jobParaRevisao(job) });
}

/** Aprova (checklist completo) ou reprova (com motivo). So Operador interno. */
export async function POST(request: NextRequest, contexto: ContextoRota) {
  const guarda = await operadorInternoDaSessao();
  if (!guarda.ok) return guarda.resposta;

  const { id } = await contexto.params;
  if (!ehUuidValido(id)) return NextResponse.json({ erro: 'ID de job inválido' }, { status: 400 });

  let corpo: unknown;
  try {
    corpo = await request.json();
  } catch {
    return NextResponse.json({ erro: 'JSON inválido' }, { status: 400 });
  }
  const validacao = validarRevisaoJob3d(corpo);
  if (!validacao.ok) return NextResponse.json({ erro: validacao.erro }, { status: 400 });

  const resultado = await revisarJob3d(guarda.operador.id, id, validacao.revisao);
  if (!resultado.ok) {
    return resultado.erro === 'nao_encontrado'
      ? NextResponse.json({ erro: 'Job 3D não encontrado' }, { status: 404 })
      : NextResponse.json({ erro: 'Este job não está aguardando revisão' }, { status: 409 });
  }
  after(() => despacharWebhooks(resultado.job.empresaId));
  return NextResponse.json({ job: jobParaRevisao(resultado.job) });
}
