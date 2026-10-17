import { NextRequest, NextResponse } from 'next/server';
import { lojaDaSessao } from '@/lib/loja-da-sessao';
import { validarProduto } from '@provotica/shared';
import {
  listarProdutos,
  criarProduto,
  obterProduto,
  ErroLoja,
} from '@provotica/db';
import {
  obterArmazenamento,
  formatarProdutoResumo,
  formatarProdutoDetalhes,
  validarEInspecionarChave,
} from '@/lib/produtos-api';

export async function GET() {
  const auth = await lojaDaSessao();
  if (!auth.ok) {
    return auth.resposta;
  }
  const { loja } = auth;

  const armazenamento = obterArmazenamento();
  const produtos = await listarProdutos(loja.id);
  const formatados = produtos.map((p) => formatarProdutoResumo(p, armazenamento));

  return NextResponse.json(formatados, { status: 200 });
}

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
      { erros: { geral: 'Corpo da requisição inválido' } },
      { status: 422 }
    );
  }

  // 1. Validacao com @provotica/shared
  const validacao = validarProduto(body);
  if (!validacao.ok) {
    return NextResponse.json({ erros: validacao.erros }, { status: 422 });
  }

  const armazenamento = obterArmazenamento();
  const errosArquivos: Record<string, string> = {};
  const chavesValidasParaRemoverEmFalha: string[] = [];

  // 2. Inspeciona foto de frente
  const resFrente = await validarEInspecionarChave(
    validacao.dados.fotoFrenteChave,
    loja.id,
    'foto_frente',
    armazenamento
  );
  if (!resFrente.valido) {
    errosArquivos.fotoFrenteChave = resFrente.erro!;
  } else {
    chavesValidasParaRemoverEmFalha.push(validacao.dados.fotoFrenteChave);
  }

  // 3. Inspeciona foto de lado
  const resLado = await validarEInspecionarChave(
    validacao.dados.fotoLadoChave,
    loja.id,
    'foto_lado',
    armazenamento
  );
  if (!resLado.valido) {
    errosArquivos.fotoLadoChave = resLado.erro!;
  } else {
    chavesValidasParaRemoverEmFalha.push(validacao.dados.fotoLadoChave);
  }

  // 4. Inspeciona GLB se enviado
  let glbTamanhoReal: number | null = null;
  if (validacao.dados.glbChave) {
    const resGlb = await validarEInspecionarChave(
      validacao.dados.glbChave,
      loja.id,
      'glb',
      armazenamento
    );
    if (!resGlb.valido) {
      errosArquivos.glbChave = resGlb.erro!;
    } else {
      glbTamanhoReal = resGlb.tamanho ?? null;
      chavesValidasParaRemoverEmFalha.push(validacao.dados.glbChave);
    }
  }

  // 5. Inspeciona fotos extras
  if (validacao.dados.fotosExtras && validacao.dados.fotosExtras.length > 0) {
    for (let i = 0; i < validacao.dados.fotosExtras.length; i++) {
      const extra = validacao.dados.fotosExtras[i];
      const resExtra = await validarEInspecionarChave(
        extra.chave,
        loja.id,
        'foto_extra',
        armazenamento
      );
      if (!resExtra.valido) {
        errosArquivos[`fotosExtras[${i}]`] = resExtra.erro!;
      } else {
        chavesValidasParaRemoverEmFalha.push(extra.chave);
      }
    }
  }

  // Se houve qualquer erro em arquivos, apaga os validos enviados e devolve 422
  if (Object.keys(errosArquivos).length > 0) {
    if (chavesValidasParaRemoverEmFalha.length > 0) {
      await armazenamento.remover(chavesValidasParaRemoverEmFalha).catch(() => {});
    }
    return NextResponse.json({ erros: errosArquivos }, { status: 422 });
  }

  // 6. Cria produto no banco
  try {
    const id = await criarProduto(loja.id, {
      ...validacao.dados,
      glbTamanhoBytes: glbTamanhoReal ?? validacao.dados.glbTamanhoBytes,
    });

    const produtoCriado = await obterProduto(loja.id, id);
    const respostaFormatada = produtoCriado
      ? formatarProdutoDetalhes(produtoCriado, armazenamento)
      : { id };

    return NextResponse.json(
      {
        ...respostaFormatada,
      },
      { status: 201 }
    );
  } catch (err: any) {
    // Apaga os arquivos enviados em caso de erro no banco
    if (chavesValidasParaRemoverEmFalha.length > 0) {
      await armazenamento.remover(chavesValidasParaRemoverEmFalha).catch(() => {});
    }

    if (err instanceof ErroLoja && err.codigo === 'limite_do_plano') {
      return NextResponse.json(
        {
          codigo: 'limite_do_plano',
          mensagem: 'Limite do plano atingido',
        },
        { status: 409 }
      );
    }

    if (err instanceof ErroLoja) {
      return NextResponse.json(
        { erros: { geral: err.message || err.codigo } },
        { status: 422 }
      );
    }

    return NextResponse.json(
      { erros: { geral: err?.message || 'Falha ao cadastrar produto' } },
      { status: 400 }
    );
  }
}
