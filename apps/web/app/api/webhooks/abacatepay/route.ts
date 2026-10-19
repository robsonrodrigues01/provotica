import { NextRequest, NextResponse } from 'next/server';
import { processarWebhook } from '@provotica/billing';
import { obterDependenciasBilling } from '@/lib/billing';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const corpoCru = await request.text();

    const headersObj: Record<string, string> = {};
    request.headers.forEach((valor, chave) => {
      headersObj[chave.toLowerCase()] = valor;
    });

    const deps = obterDependenciasBilling();
    const resultado = await processarWebhook(deps, {
      corpoCru,
      headers: headersObj,
      query: request.nextUrl.searchParams,
    });

    return NextResponse.json(resultado.corpo, { status: resultado.status });
  } catch (err: any) {
    console.error('[WEBHOOK ROUTE ERROR]:', err);
    return NextResponse.json(
      { erro: 'erro_interno_webhook', mensagem: err?.message || String(err) },
      { status: 500 }
    );
  }
}
