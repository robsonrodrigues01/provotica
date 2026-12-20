import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { obterSessao, SessaoResultado } from '@/lib/sessao';
import { lojaDoUsuario, lojaDoUsuarioPorId, LojaUsuario } from '@provotica/db';

export const COOKIE_LOJA_ATIVA = 'provotica_loja_ativa';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ResultadoLojaSessao =
  | { ok: true; loja: LojaUsuario; sessao: SessaoResultado; resposta: null }
  | { ok: false; loja: null; sessao: SessaoResultado | null; resposta: NextResponse };

export function ehUuidValido(valor: string | null | undefined): valor is string {
  return typeof valor === 'string' && UUID_REGEX.test(valor.trim());
}

/**
 * Le o identificador da Loja ativa a partir do cookie da sessao.
 * Retorna null se ausente, invalido ou fora do contexto de requisicao.
 */
export async function lerLojaAtivaCookie(): Promise<string | null> {
  try {
    const cookieStore = await cookies();
    const valor = cookieStore.get(COOKIE_LOJA_ATIVA)?.value?.trim();
    return ehUuidValido(valor) ? valor : null;
  } catch {
    return null;
  }
}

/**
 * Resolve a Loja ativa do Lojista autenticado.
 * Se o cookie apontar para uma Loja que pertence ao Lojista, usa essa Loja.
 * Caso contrario (ausente, invalido ou pertencente a outro Lojista), volta para a primeira Loja do Lojista.
 */
export async function resolverLojaAtivaDoUsuario(
  userId: string,
): Promise<LojaUsuario | null> {
  const lojaAtivaId = await lerLojaAtivaCookie();
  if (lojaAtivaId) {
    const selecionada = await lojaDoUsuarioPorId(userId, lojaAtivaId);
    if (selecionada) {
      return selecionada;
    }
  }
  return lojaDoUsuario(userId);
}

/**
 * Obtem a Loja ativa associada a sessao do Lojista autenticado.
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

  const loja = await resolverLojaAtivaDoUsuario(sessao.usuario.id);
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
