import { NextRequest, NextResponse } from 'next/server';
import { obterSessao } from '@/lib/sessao';
import { resolverLojaAtivaDoUsuario } from '@/lib/loja-da-sessao';
import { validarSlug } from '@provotica/shared';
import { trocarSlug, slugStatus } from '@provotica/db';

export async function POST(request: NextRequest) {
  try {
    // 1. Exige sessao autenticada
    const sessao = await obterSessao();
    if (!sessao || !sessao.usuario) {
      return NextResponse.json(
        { erro: 'Não autorizado. Faça login para continuar.' },
        { status: 401 }
      );
    }

    // 2. Busca a loja ativa do lojista autenticado (nunca confia no corpo da requisicao)
    const loja = await resolverLojaAtivaDoUsuario(sessao.usuario.id);
    if (!loja) {
      return NextResponse.json(
        { erro: 'Usuário não possui ótica cadastrada' },
        { status: 400 }
      );
    }

    // 3. Obtem o novo slug
    const body = await request.json().catch(() => ({}));
    const novoSlug = String(body.slug || body.novoSlug || '').trim().toLowerCase();

    if (!novoSlug) {
      return NextResponse.json(
        { erro: 'Informe o novo endereço desejado' },
        { status: 400 }
      );
    }

    if (novoSlug === loja.slug) {
      return NextResponse.json(
        { erro: 'O novo endereço não pode ser igual ao endereço atual' },
        { status: 400 }
      );
    }

    // 4. Valida o novo slug com @provotica/shared
    const validacao = validarSlug(novoSlug);
    if (!validacao.valido) {
      return NextResponse.json(
        { erro: validacao.erro || 'Endereço inválido' },
        { status: 400 }
      );
    }

    // 5. Verifica disponibilidade no banco, passando loja.id (para permitir reverter slug da propria loja)
    const statusBanco = await slugStatus(novoSlug, loja.id);
    if (statusBanco !== 'livre') {
      return NextResponse.json(
        { erro: 'Endereço não disponível para troca' },
        { status: 400 }
      );
    }

    // 6. Efetua a troca no banco
    const slugAtualizado = await trocarSlug({
      userId: sessao.usuario.id,
      lojaId: loja.id,
      novoSlug,
    });

    return NextResponse.json(
      {
        sucesso: true,
        novoSlug: slugAtualizado,
        mensagem: 'Endereço atualizado com sucesso',
      },
      { status: 200 }
    );
  } catch (error: any) {
    return NextResponse.json(
      { erro: error?.message || 'Falha ao atualizar o endereço' },
      { status: 400 }
    );
  }
}
