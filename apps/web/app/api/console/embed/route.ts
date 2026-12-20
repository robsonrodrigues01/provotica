import { NextResponse } from 'next/server';
import { withEmpresa } from '@provotica/db';
import { autorizarConsole } from '@/lib/console-empresa';
import { validarEstilo } from '@/lib/embed-config';

export async function PUT(req: Request) {
  const ctx = await autorizarConsole('embed');
  if (ctx instanceof NextResponse) return ctx;
  if (!req.headers.get('content-type')?.startsWith('application/json'))
    return new Response(null, { status: 415 });
  const estilo = validarEstilo(await req.json().catch(() => null));
  if (!estilo) return new Response(null, { status: 400 });
  await withEmpresa(
    ctx.empresaId,
    (tx) =>
      tx`UPDATE empresas SET mostrar_selo_provotica=${estilo.selo}, embed_config=${tx.json(estilo)} WHERE id=${ctx.empresaId}`,
  );
  return Response.json(estilo);
}
