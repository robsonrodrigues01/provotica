import { NextRequest, NextResponse } from 'next/server';
import { lerArquivoLocal } from '@provotica/storage';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ chave: string[] | string }> }
) {
  const { chave: chaveParam } = await context.params;
  const chave = Array.isArray(chaveParam) ? chaveParam.join('/') : chaveParam;

  if (!chave || typeof chave !== 'string') {
    return NextResponse.json(
      { erro: 'Chave não informada' },
      { status: 400 }
    );
  }

  // 1. Bloqueia sequencias '..' ou barras invertidas
  if (chave.includes('..') || chave.includes('\\')) {
    return NextResponse.json(
      { erro: 'Caminho inválido' },
      { status: 400 }
    );
  }

  // 2. Bloqueia chaves fora do padrao lojas/<uuid>/... ou empresas/<uuid>/...
  const padraoValido = /^(?:lojas|empresas)\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\/.+$/;
  if (!padraoValido.test(chave)) {
    return NextResponse.json(
      { erro: 'Chave fora do padrão permitido' },
      { status: 400 }
    );
  }

  // 3. Le o arquivo do driver local
  const arquivo = await lerArquivoLocal(chave);
  if (!arquivo) {
    return NextResponse.json(
      { erro: 'Arquivo não encontrado' },
      { status: 404 }
    );
  }

  // 4. Content-type pela extensao
  const ext = chave.split('.').pop()?.toLowerCase();
  let contentType = 'application/octet-stream';
  if (ext === 'jpg' || ext === 'jpeg') {
    contentType = 'image/jpeg';
  } else if (ext === 'png') {
    contentType = 'image/png';
  } else if (ext === 'webp') {
    contentType = 'image/webp';
  } else if (ext === 'glb') {
    contentType = 'model/gltf-binary';
  }

  return new NextResponse(new Uint8Array(arquivo), {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Content-Length': String(arquivo.length),
      'Access-Control-Allow-Origin': '*',
    },
  });
}
