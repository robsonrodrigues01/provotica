import { NextRequest, NextResponse } from 'next/server';
import { lojaDaSessao } from '@/lib/loja-da-sessao';
import { validarConfiguracoes } from '@provotica/shared';
import {
  obterConfiguracoes,
  salvarConfiguracoes,
  ErroLoja,
} from '@provotica/db';
import {
  obterArmazenamento,
  formatarConfiguracoes,
  validarEInspecionarChave,
} from '@/lib/produtos-api';

export async function GET() {
  const auth = await lojaDaSessao();
  if (!auth.ok) {
    return auth.resposta;
  }
  const { loja } = auth;

  const armazenamento = obterArmazenamento();
  const config = await obterConfiguracoes(loja.id);
  const formatado = formatarConfiguracoes(config, armazenamento);

  return NextResponse.json(formatado, { status: 200 });
}

export async function PUT(request: NextRequest) {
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
      { erros: { geral: 'Corpo da requisição inválido' } },
      { status: 422 }
    );
  }

  // 1. Validacao com @provotica/shared
  const validacao = validarConfiguracoes(body);
  if (!validacao.ok) {
    return NextResponse.json({ erros: validacao.erros }, { status: 422 });
  }

  const armazenamento = obterArmazenamento();
  const configAtual = await obterConfiguracoes(loja.id);

  // 2. Se informou logoChave nova
  if (
    validacao.dados.logoChave &&
    validacao.dados.logoChave !== configAtual.logoChave
  ) {
    const resLogo = await validarEInspecionarChave(
      validacao.dados.logoChave,
      loja.id,
      'logo',
      armazenamento
    );
    if (!resLogo.valido) {
      return NextResponse.json(
        { erros: { logoChave: resLogo.erro! } },
        { status: 422 }
      );
    }
  }

  try {
    const resultado = await salvarConfiguracoes(loja.id, validacao.dados);

    // Apaga a logo anterior substituida se houver
    if (resultado.chavesRemovidas && resultado.chavesRemovidas.length > 0) {
      await armazenamento.remover(resultado.chavesRemovidas).catch(() => {});
    }

    const formatado = formatarConfiguracoes(resultado, armazenamento);
    return NextResponse.json(formatado, { status: 200 });
  } catch (err: any) {
    if (err instanceof ErroLoja) {
      return NextResponse.json(
        { erros: { geral: err.message || err.codigo } },
        { status: 422 }
      );
    }
    return NextResponse.json(
      { erros: { geral: err?.message || 'Falha ao salvar configurações' } },
      { status: 400 }
    );
  }
}
