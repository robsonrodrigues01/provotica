import { NextRequest, NextResponse } from 'next/server';
import { gravarUploadLocal } from '@provotica/storage';

export async function PUT(request: NextRequest) {
  const token = request.nextUrl.searchParams.get('token');
  if (!token) {
    return NextResponse.json(
      { erro: 'Token não informado' },
      { status: 400 }
    );
  }

  const bodyStream = request.body;
  if (!bodyStream) {
    return NextResponse.json(
      { erro: 'Corpo da requisição vazio' },
      { status: 400 }
    );
  }

  try {
    const resultado = await gravarUploadLocal(token, bodyStream);
    return NextResponse.json(
      {
        ok: true,
        chave: resultado.chave,
        tamanho: resultado.tamanho,
      },
      { status: 200 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { erro: err?.message || 'Falha ao processar upload' },
      { status: 400 }
    );
  }
}
