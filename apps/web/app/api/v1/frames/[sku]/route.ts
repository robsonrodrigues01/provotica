import { ErroApi, removerArmacao, rotaApi } from '@/lib/api-publica';

export const dynamic = 'force-dynamic';

export const DELETE = rotaApi<{ sku: string }>(async (conta, _request, { sku }) => {
  if (!(await removerArmacao(conta, sku))) throw new ErroApi(404, 'not_found', 'SKU não encontrado.');
  return new Response(null, { status: 204 });
});
