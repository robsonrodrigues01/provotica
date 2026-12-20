import { NextResponse } from 'next/server';
import { obterModeloArmacao } from '@provotica/db';
import { criarArmazenamento } from '@provotica/storage';
import { ErroApi, rotaApi } from '@/lib/api-publica';

export const dynamic = 'force-dynamic';

export const GET = rotaApi<{ sku: string }>(async ({ empresaId, ambiente }, _request, { sku }) => {
  const { existe, glbChave } = await obterModeloArmacao(empresaId, ambiente, sku);
  if (!existe) throw new ErroApi(404, 'not_found', 'SKU não encontrado.');
  if (!glbChave) throw new ErroApi(404, 'model_not_ready', 'Este SKU ainda não tem um modelo 3D aprovado.');
  return NextResponse.json({ sku, glb_url: criarArmazenamento().urlPublica(glbChave) });
});
