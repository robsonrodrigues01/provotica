import { NextRequest, NextResponse } from 'next/server';
import { renovarUsoMensalEmpresas } from '@provotica/db';
import { processarPendenciasDeTodas } from '@/lib/api-publica';
import { cronAutorizado } from '@/lib/cron';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Retoma Jobs 3D parados, reenvia webhooks vencidos e vira o mes do uso. Pode ser chamada a cada minuto. */
export async function GET(request: NextRequest) {
  if (!cronAutorizado(request)) return NextResponse.json({ erro: 'nao_autorizado' }, { status: 401 });
  try {
    const contasRenovadas = await renovarUsoMensalEmpresas();
    return NextResponse.json({ sucesso: true, contasRenovadas, ...(await processarPendenciasDeTodas()) });
  } catch (err) {
    console.error('[CRON EMPRESAS ERROR]:', err);
    return NextResponse.json({ erro: 'erro_cron_empresas' }, { status: 500 });
  }
}
