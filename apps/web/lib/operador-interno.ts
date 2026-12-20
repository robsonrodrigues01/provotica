import { NextResponse } from 'next/server';
import { headers } from 'next/headers';
import { forbidden, redirect } from 'next/navigation';
import { obterSessao, type SessaoResultado } from '@/lib/sessao';
import { obterOperadorInternoPorUsuario, type OperadorInterno } from '@provotica/db';

export type ResultadoOperadorInternoSessao =
  | { ok: true; operador: OperadorInterno; sessao: SessaoResultado; resposta: null }
  | { ok: false; operador: null; sessao: SessaoResultado | null; resposta: NextResponse };

/**
 * Guarda de API para rotas /api/interno/*.
 * Sem sessao: 401.
 * Sessao valida, mas nao e Operador interno ativo (ex.: Lojista ou Membro da Empresa): 403 sem vazar dados.
 */
export async function operadorInternoDaSessao(): Promise<ResultadoOperadorInternoSessao> {
  const sessao = await obterSessao();
  if (!sessao || !sessao.usuario) {
    return {
      ok: false,
      operador: null,
      sessao: null,
      resposta: NextResponse.json({ erro: 'Não autenticado' }, { status: 401 }),
    };
  }

  const operador = await obterOperadorInternoPorUsuario(sessao.usuario.id);
  if (!operador || !operador.ativo) {
    return {
      ok: false,
      operador: null,
      sessao,
      resposta: NextResponse.json(
        { erro: 'Acesso restrito a operadores internos' },
        { status: 403 },
      ),
    };
  }

  return {
    ok: true,
    operador,
    sessao,
    resposta: null,
  };
}

/**
 * Guarda de pagina (Server Components) para /interno/*.
 * Sem sessao: redireciona para /entrar preservando destino interno.
 * Autenticado sem papel de Operador interno ativo: HTTP 403 via forbidden(), sem vazar dados.
 */
export async function exigirOperadorInternoPagina(): Promise<{
  operador: OperadorInterno;
  sessao: SessaoResultado;
}> {
  const sessao = await obterSessao();
  if (!sessao || !sessao.usuario) {
    const cabecalhos = await headers();
    const pathname = cabecalhos.get('x-pathname') || '/interno/contas';
    const destinoSeguro = pathname.startsWith('/interno') ? pathname : '/interno/contas';
    redirect(`/entrar?proximo=${encodeURIComponent(destinoSeguro)}`);
  }

  const operador = await obterOperadorInternoPorUsuario(sessao.usuario.id);
  if (!operador || !operador.ativo) {
    forbidden();
  }

  return { operador, sessao };
}
