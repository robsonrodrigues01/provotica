import { NextResponse } from 'next/server';
import { obterSessao, SessaoResultado } from '@/lib/sessao';
import { lojaDoUsuario, LojaUsuario } from '@provotica/db';

export type ResultadoLojaSessao =
  | { ok: true; loja: LojaUsuario; sessao: SessaoResultado; resposta: null }
  | { ok: false; loja: null; sessao: SessaoResultado | null; resposta: NextResponse };

/**
 * Obtem a loja associada a sessao do usuario autenticado.
 * Sem sessao: devolve 401 { erro: 'Não autenticado' }.
 * Sem loja: devolve 404 { erro: 'Loja não encontrada' }.
 */
export async function lojaDaSessao(): Promise<ResultadoLojaSessao> {
  const sessao = await obterSessao();
  if (!sessao || !sessao.usuario) {
    return {
      ok: false,
      loja: null,
      sessao: null,
      resposta: NextResponse.json(
        { erro: 'Não autenticado' },
        { status: 401 }
      ),
    };
  }

  const loja = await lojaDoUsuario(sessao.usuario.id);
  if (!loja) {
    return {
      ok: false,
      loja: null,
      sessao,
      resposta: NextResponse.json(
        { erro: 'Loja não encontrada' },
        { status: 404 }
      ),
    };
  }

  return {
    ok: true,
    loja,
    sessao,
    resposta: null,
  };
}
