import { NextResponse, type NextRequest } from 'next/server';
import { LIMITE_FOTO_BYTES, detectarTipoArquivo } from '@provotica/shared';
import { chaveParaLoja, criarArmazenamento } from '@provotica/storage';

const EXTENSAO = { jpeg: 'jpg', png: 'png', webp: 'webp' } as const;
const MIME = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' } as const;

/**
 * Le a foto enviada no corpo da requisicao, confere tamanho e tipo pelos primeiros bytes
 * e grava no armazenamento. Devolve a chave, ou a resposta de erro pronta.
 */
export async function guardarFotoDoCorpo(
  request: NextRequest,
  lojaId: string,
  finalidade: string,
): Promise<{ ok: true; chave: string } | { ok: false; resposta: NextResponse }> {
  const conteudo = Buffer.from(await request.arrayBuffer());
  if (conteudo.length === 0) return { ok: false, resposta: NextResponse.json({ erro: 'Foto vazia' }, { status: 422 }) };
  if (conteudo.length > LIMITE_FOTO_BYTES) {
    return { ok: false, resposta: NextResponse.json({ erro: 'A foto passa do tamanho permitido' }, { status: 422 }) };
  }

  const tipo = detectarTipoArquivo(new Uint8Array(conteudo.subarray(0, 16)));
  if (tipo !== 'jpeg' && tipo !== 'png' && tipo !== 'webp') {
    return { ok: false, resposta: NextResponse.json({ erro: 'O arquivo não é uma foto válida' }, { status: 422 }) };
  }

  const chave = chaveParaLoja(lojaId, finalidade, EXTENSAO[tipo]);
  await criarArmazenamento().salvar(chave, conteudo, MIME[tipo]);
  return { ok: true, chave };
}
