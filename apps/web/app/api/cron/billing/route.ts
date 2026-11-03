import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import {
  gerarPixMensal,
  rotinaAtraso,
  aplicarCancelamentosVencidos,
  expirarCreditos,
} from '@provotica/billing';
import { limparEventosAntigos } from '@provotica/db';
import { obterDependenciasBilling } from '@/lib/billing';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization') || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    const token = match ? match[1] : '';
    const segredoEsperado = process.env.CRON_SECRET || '';

    if (!segredoEsperado || !token) {
      return NextResponse.json({ erro: 'nao_autorizado' }, { status: 401 });
    }

    const bufRecebido = Buffer.from(token, 'utf-8');
    const bufEsperado = Buffer.from(segredoEsperado, 'utf-8');

    if (
      bufRecebido.length !== bufEsperado.length ||
      !crypto.timingSafeEqual(bufRecebido, bufEsperado)
    ) {
      return NextResponse.json({ erro: 'nao_autorizado' }, { status: 401 });
    }

    const deps = obterDependenciasBilling();
    const agora = deps.agora();

    const [resPix, resAtraso, resCancelamentos, expCreditos] = await Promise.all([
      gerarPixMensal(deps, agora),
      rotinaAtraso(deps, agora),
      aplicarCancelamentosVencidos(deps, agora),
      expirarCreditos(deps, agora),
    ]);

    // Retencao dos indicadores anonimos (400 dias). Falha aqui nao derruba a cobranca.
    let eventosApagados = 0;
    try {
      eventosApagados = await limparEventosAntigos();
    } catch {
      eventosApagados = -1;
    }

    return NextResponse.json(
      {
        sucesso: true,
        eventosApagados,
        executadoEm: agora.toISOString(),
        pixGerados: resPix.geradas,
        marcadasEmAtraso: resAtraso.marcadasEmAtraso,
        canceladas: resCancelamentos.canceladas,
        creditosExpirados: expCreditos,
      },
      { status: 200 }
    );
  } catch (err: any) {
    // O detalhe fica no log do servidor; a resposta nao expoe o erro interno.
    console.error('[CRON BILLING ERROR]:', err);
    return NextResponse.json(
      { erro: 'erro_cron_billing' },
      { status: 500 }
    );
  }
}
