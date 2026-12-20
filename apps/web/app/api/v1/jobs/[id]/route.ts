import { NextResponse } from 'next/server';
import { obterJob3d } from '@provotica/db';
import { idInternoJob3d } from '@provotica/shared';
import { ErroApi, jobPublico, rotaApi } from '@/lib/api-publica';

export const dynamic = 'force-dynamic';

export const GET = rotaApi<{ id: string }>(async ({ empresaId, ambiente }, _request, { id }) => {
  const interno = idInternoJob3d(id);
  const job = interno ? await obterJob3d(empresaId, interno) : null;
  if (!job || job.ambiente !== ambiente) throw new ErroApi(404, 'not_found', 'Job não encontrado.');
  return NextResponse.json(jobPublico(job));
});
