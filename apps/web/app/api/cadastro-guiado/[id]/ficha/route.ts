import { NextRequest, NextResponse } from 'next/server';
import { lojaDaSessao } from '@/lib/loja-da-sessao';
import { validarFichaGuiada, validarFichaParcial } from '@provotica/shared';
import { ErroLoja, salvarFichaGuiada, salvarFichaParcial } from '@provotica/db';
import { cadastroParaApi, recalcularStatus } from '@/lib/cadastro-guiado';

export const dynamic = 'force-dynamic';

const numero = (v: unknown) => (v === '' || v === null || v === undefined ? undefined : Number(v));

export async function PUT(request: NextRequest, contexto: { params: Promise<{ id: string }> }) {
  const auth = await lojaDaSessao();
  if (!auth.ok) return auth.resposta;
  const { loja } = auth;
  const { id } = await contexto.params;

  let corpo: Record<string, unknown>;
  try {
    corpo = await request.json();
  } catch {
    return NextResponse.json({ erros: { geral: 'Corpo da requisição inválido' } }, { status: 422 });
  }

  const ficha = {
    marca: typeof corpo.marca === 'string' ? corpo.marca.trim() : undefined,
    modelo: typeof corpo.modelo === 'string' ? corpo.modelo.trim() : undefined,
    material: typeof corpo.material === 'string' ? corpo.material : undefined,
    frenteMm: numero(corpo.frenteMm),
    ponteMm: numero(corpo.ponteMm),
    hasteMm: numero(corpo.hasteMm),
    precoCentavos: numero(corpo.precoCentavos),
  };

  // "Salvar e sair" no meio da ficha: grava so o que ja foi preenchido.
  if (corpo.parcial === true) {
    const parcial = validarFichaParcial(ficha);
    if (!parcial.ok) return NextResponse.json({ erros: parcial.erros }, { status: 422 });
    try {
      await salvarFichaParcial(loja.id, id, {
        marca: ficha.marca || undefined,
        modelo: ficha.modelo || undefined,
        material: ficha.material || undefined,
        frenteMm: ficha.frenteMm,
        ponteMm: ficha.ponteMm,
        hasteMm: ficha.hasteMm,
        precoCentavos: ficha.precoCentavos,
      });
    } catch (err) {
      if (err instanceof ErroLoja && err.codigo === 'produto_nao_encontrado') {
        return NextResponse.json({ erro: 'Armação não encontrada' }, { status: 404 });
      }
      throw err;
    }
    const cadastro = await recalcularStatus(loja.id, id, { aoTrocarFoto: false });
    return NextResponse.json(cadastroParaApi(cadastro!));
  }

  const validacao = validarFichaGuiada(ficha);
  if (!validacao.ok) return NextResponse.json({ erros: validacao.erros }, { status: 422 });

  try {
    await salvarFichaGuiada(loja.id, id, {
      marca: ficha.marca!,
      modelo: ficha.modelo!,
      material: ficha.material!,
      frenteMm: ficha.frenteMm!,
      ponteMm: ficha.ponteMm!,
      hasteMm: ficha.hasteMm!,
      precoCentavos: ficha.precoCentavos ?? null,
    });
  } catch (err) {
    if (err instanceof ErroLoja && err.codigo === 'produto_nao_encontrado') {
      return NextResponse.json({ erro: 'Armação não encontrada' }, { status: 404 });
    }
    throw err;
  }

  const cadastro = await recalcularStatus(loja.id, id, { aoTrocarFoto: false });
  return NextResponse.json(cadastroParaApi(cadastro!));
}
