import { NextRequest, NextResponse } from 'next/server';
import { lojaDaSessao } from '@/lib/loja-da-sessao';
import { FINALIDADES_UPLOAD, type FinalidadeUpload } from '@provotica/shared';
import { chaveParaLoja, criarArmazenamento } from '@provotica/storage';

export async function POST(request: NextRequest) {
  const auth = await lojaDaSessao();
  if (!auth.ok) {
    return auth.resposta;
  }
  const { loja } = auth;

  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { erro: 'Corpo da requisição inválido' },
      { status: 422 }
    );
  }

  const finalidadeRaw = body?.finalidade;
  const contentTypeRaw = body?.contentType ?? body?.mime;
  const tamanhoRaw = body?.tamanho;

  if (!finalidadeRaw || typeof finalidadeRaw !== 'string') {
    return NextResponse.json(
      { erro: 'Finalidade é obrigatória' },
      { status: 422 }
    );
  }

  const finalidade = finalidadeRaw as FinalidadeUpload;
  const config = FINALIDADES_UPLOAD[finalidade];
  if (!config) {
    return NextResponse.json(
      { erro: 'Finalidade de upload inválida' },
      { status: 422 }
    );
  }

  if (!contentTypeRaw || typeof contentTypeRaw !== 'string') {
    return NextResponse.json(
      { erro: 'Content-Type é obrigatório' },
      { status: 422 }
    );
  }

  const contentType = contentTypeRaw.trim().toLowerCase();
  if (!config.mimes.includes(contentType)) {
    return NextResponse.json(
      { erro: 'Tipo de arquivo não permitido para esta finalidade' },
      { status: 422 }
    );
  }

  const tamanho = typeof tamanhoRaw === 'number' ? tamanhoRaw : Number(tamanhoRaw);
  if (!Number.isFinite(tamanho) || tamanho <= 0) {
    return NextResponse.json(
      { erro: 'Tamanho do arquivo inválido' },
      { status: 422 }
    );
  }

  if (tamanho > config.limiteBytes) {
    return NextResponse.json(
      { erro: 'Tamanho excede o limite permitido' },
      { status: 422 }
    );
  }

  let extensao = config.extensoes[0];
  if (contentType === 'image/jpeg') extensao = 'jpg';
  else if (contentType === 'image/png') extensao = 'png';
  else if (contentType === 'image/webp') extensao = 'webp';
  else if (contentType === 'model/gltf-binary') extensao = 'glb';

  const chave = chaveParaLoja(loja.id, finalidade, extensao);
  const armazenamento = criarArmazenamento();
  const upload = await armazenamento.gerarUrlUpload({
    chave,
    contentType,
    tamanho,
  });

  return NextResponse.json(
    {
      chave,
      upload,
    },
    { status: 200 }
  );
}
