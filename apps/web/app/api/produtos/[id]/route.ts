import { NextRequest, NextResponse } from 'next/server';
import { lojaDaSessao } from '@/lib/loja-da-sessao';
import { validarProduto } from '@provotica/shared';
import {
  obterProduto,
  atualizarProduto,
  removerProduto,
  ErroLoja,
} from '@provotica/db';
import {
  obterArmazenamento,
  formatarProdutoDetalhes,
  validarEInspecionarChave,
} from '@/lib/produtos-api';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: NextRequest, context: RouteContext) {
  const auth = await lojaDaSessao();
  if (!auth.ok) {
    return auth.resposta;
  }
  const { loja } = auth;

  const { id } = await context.params;
  const produto = await obterProduto(loja.id, id);
  if (!produto) {
    return NextResponse.json(
      { erro: 'Produto não encontrado' },
      { status: 404 }
    );
  }

  const armazenamento = obterArmazenamento();
  return NextResponse.json(
    formatarProdutoDetalhes(produto, armazenamento),
    { status: 200 }
  );
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const auth = await lojaDaSessao();
  if (!auth.ok) {
    return auth.resposta;
  }
  const { loja } = auth;

  const { id } = await context.params;
  const produto = await obterProduto(loja.id, id);
  if (!produto) {
    return NextResponse.json(
      { erro: 'Produto não encontrado' },
      { status: 404 }
    );
  }

  const { chavesRemovidas } = await removerProduto(loja.id, id);
  const armazenamento = obterArmazenamento();
  if (chavesRemovidas && chavesRemovidas.length > 0) {
    await armazenamento.remover(chavesRemovidas).catch(() => {});
  }

  return NextResponse.json(
    { sucesso: true, mensagem: 'Produto removido com sucesso' },
    { status: 200 }
  );
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const auth = await lojaDaSessao();
  if (!auth.ok) {
    return auth.resposta;
  }
  const { loja } = auth;

  const { id } = await context.params;
  const produtoAtual = await obterProduto(loja.id, id);
  if (!produtoAtual) {
    return NextResponse.json(
      { erro: 'Produto não encontrado' },
      { status: 404 }
    );
  }

  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { erros: { geral: 'Corpo da requisição inválido' } },
      { status: 422 }
    );
  }

  // Mescla para validacao completa de integridade
  const entradaParaValidar = {
    marca: body.marca !== undefined ? body.marca : produtoAtual.marca,
    nome: body.nome !== undefined ? body.nome : produtoAtual.nome,
    descricao: body.descricao !== undefined ? body.descricao : produtoAtual.descricao,
    tipo: body.tipo !== undefined ? body.tipo : produtoAtual.tipo,
    publico: body.publico !== undefined ? body.publico : produtoAtual.publico,
    precoCentavos:
      body.precoCentavos !== undefined
        ? body.precoCentavos
        : body.preco !== undefined
          ? body.preco
          : produtoAtual.precoCentavos,
    descontoPercentual:
      body.descontoPercentual !== undefined
        ? body.descontoPercentual
        : produtoAtual.descontoPercentual,
    corArmacao: body.corArmacao !== undefined ? body.corArmacao : produtoAtual.corArmacao,
    corLente: body.corLente !== undefined ? body.corLente : produtoAtual.corLente,
    material: body.material !== undefined ? body.material : produtoAtual.material,
    medidaFrenteMm:
      body.medidaFrenteMm !== undefined ? body.medidaFrenteMm : produtoAtual.medidaFrenteMm,
    medidaHasteMm:
      body.medidaHasteMm !== undefined ? body.medidaHasteMm : produtoAtual.medidaHasteMm,
    medidaPonteMm:
      body.medidaPonteMm !== undefined ? body.medidaPonteMm : produtoAtual.medidaPonteMm,
    fotoFrenteChave:
      body.fotoFrenteChave !== undefined ? body.fotoFrenteChave : produtoAtual.fotoFrenteChave,
    fotoLadoChave:
      body.fotoLadoChave !== undefined ? body.fotoLadoChave : produtoAtual.fotoLadoChave,
    glbChave: body.glbChave !== undefined ? body.glbChave : produtoAtual.glbChave,
    glbTamanhoBytes:
      body.glbTamanhoBytes !== undefined ? body.glbTamanhoBytes : produtoAtual.glbTamanhoBytes,
    fotosExtras:
      body.fotosExtras !== undefined ? body.fotosExtras : produtoAtual.fotosExtras,
  };

  const validacao = validarProduto(entradaParaValidar);
  if (!validacao.ok) {
    return NextResponse.json({ erros: validacao.erros }, { status: 422 });
  }

  const armazenamento = obterArmazenamento();
  const errosArquivos: Record<string, string> = {};
  const novasChavesInspecionadas: string[] = [];

  // Se alterou fotoFrenteChave
  if (
    body.fotoFrenteChave !== undefined &&
    body.fotoFrenteChave !== produtoAtual.fotoFrenteChave
  ) {
    const res = await validarEInspecionarChave(
      validacao.dados.fotoFrenteChave,
      loja.id,
      'foto_frente',
      armazenamento
    );
    if (!res.valido) {
      errosArquivos.fotoFrenteChave = res.erro!;
    } else {
      novasChavesInspecionadas.push(validacao.dados.fotoFrenteChave);
    }
  }

  // Se alterou fotoLadoChave
  if (
    body.fotoLadoChave !== undefined &&
    body.fotoLadoChave !== produtoAtual.fotoLadoChave
  ) {
    const res = await validarEInspecionarChave(
      validacao.dados.fotoLadoChave,
      loja.id,
      'foto_lado',
      armazenamento
    );
    if (!res.valido) {
      errosArquivos.fotoLadoChave = res.erro!;
    } else {
      novasChavesInspecionadas.push(validacao.dados.fotoLadoChave);
    }
  }

  // Se alterou glbChave
  let novoGlbTamanho: number | null = null;
  if (body.glbChave !== undefined && body.glbChave !== produtoAtual.glbChave) {
    if (validacao.dados.glbChave) {
      const res = await validarEInspecionarChave(
        validacao.dados.glbChave,
        loja.id,
        'glb',
        armazenamento
      );
      if (!res.valido) {
        errosArquivos.glbChave = res.erro!;
      } else {
        novoGlbTamanho = res.tamanho ?? null;
        novasChavesInspecionadas.push(validacao.dados.glbChave);
      }
    }
  }

  // Se alterou fotosExtras
  if (body.fotosExtras !== undefined) {
    const chavesAntigas = new Set((produtoAtual.fotosExtras || []).map((f) => f.chave));
    for (let i = 0; i < validacao.dados.fotosExtras.length; i++) {
      const extra = validacao.dados.fotosExtras[i];
      if (!chavesAntigas.has(extra.chave)) {
        const res = await validarEInspecionarChave(
          extra.chave,
          loja.id,
          'foto_extra',
          armazenamento
        );
        if (!res.valido) {
          errosArquivos[`fotosExtras[${i}]`] = res.erro!;
        } else {
          novasChavesInspecionadas.push(extra.chave);
        }
      }
    }
  }

  if (Object.keys(errosArquivos).length > 0) {
    if (novasChavesInspecionadas.length > 0) {
      await armazenamento.remover(novasChavesInspecionadas).catch(() => {});
    }
    return NextResponse.json({ erros: errosArquivos }, { status: 422 });
  }

  try {
    const dadosAtualizar: any = {};
    if (body.marca !== undefined) dadosAtualizar.marca = validacao.dados.marca;
    if (body.nome !== undefined) dadosAtualizar.nome = validacao.dados.nome;
    if (body.descricao !== undefined) dadosAtualizar.descricao = validacao.dados.descricao;
    if (body.tipo !== undefined) dadosAtualizar.tipo = validacao.dados.tipo;
    if (body.publico !== undefined) dadosAtualizar.publico = validacao.dados.publico;
    if (body.precoCentavos !== undefined || body.preco !== undefined) {
      dadosAtualizar.precoCentavos = validacao.dados.precoCentavos;
    }
    if (body.descontoPercentual !== undefined) {
      dadosAtualizar.descontoPercentual = validacao.dados.descontoPercentual;
    }
    if (body.corArmacao !== undefined) dadosAtualizar.corArmacao = validacao.dados.corArmacao;
    if (body.corLente !== undefined) dadosAtualizar.corLente = validacao.dados.corLente;
    if (body.material !== undefined) dadosAtualizar.material = validacao.dados.material;
    if (body.medidaFrenteMm !== undefined) {
      dadosAtualizar.medidaFrenteMm = validacao.dados.medidaFrenteMm;
    }
    if (body.medidaHasteMm !== undefined) {
      dadosAtualizar.medidaHasteMm = validacao.dados.medidaHasteMm;
    }
    if (body.medidaPonteMm !== undefined) {
      dadosAtualizar.medidaPonteMm = validacao.dados.medidaPonteMm;
    }
    if (body.fotoFrenteChave !== undefined) {
      dadosAtualizar.fotoFrenteChave = validacao.dados.fotoFrenteChave;
    }
    if (body.fotoLadoChave !== undefined) {
      dadosAtualizar.fotoLadoChave = validacao.dados.fotoLadoChave;
    }
    if (body.glbChave !== undefined) {
      dadosAtualizar.glbChave = validacao.dados.glbChave;
      dadosAtualizar.glbTamanhoBytes = novoGlbTamanho ?? validacao.dados.glbTamanhoBytes;
    }
    if (body.fotosExtras !== undefined) {
      dadosAtualizar.fotosExtras = validacao.dados.fotosExtras;
    }

    const { chavesRemovidas } = await atualizarProduto(loja.id, id, dadosAtualizar);
    if (chavesRemovidas && chavesRemovidas.length > 0) {
      await armazenamento.remover(chavesRemovidas).catch(() => {});
    }

    const produtoAtualizado = await obterProduto(loja.id, id);
    if (!produtoAtualizado) {
      return NextResponse.json({ erro: 'Produto não encontrado' }, { status: 404 });
    }

    return NextResponse.json(
      formatarProdutoDetalhes(produtoAtualizado, armazenamento),
      { status: 200 }
    );
  } catch (err: any) {
    if (novasChavesInspecionadas.length > 0) {
      await armazenamento.remover(novasChavesInspecionadas).catch(() => {});
    }

    if (err instanceof ErroLoja) {
      return NextResponse.json(
        { erros: { geral: err.message || err.codigo } },
        { status: 422 }
      );
    }

    return NextResponse.json(
      { erros: { geral: err?.message || 'Falha ao atualizar produto' } },
      { status: 400 }
    );
  }
}
