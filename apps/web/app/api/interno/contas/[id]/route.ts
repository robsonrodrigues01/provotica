import { NextRequest, NextResponse } from 'next/server';
import {
  alterarStatusEmpresaInterno,
  atualizarEmpresaInterno,
  obterEmpresaInterno,
} from '@provotica/db';
import { operadorInternoDaSessao } from '@/lib/operador-interno';
import {
  ehUuidValido,
  validarPayloadAtualizarEmpresa,
} from '@/lib/interno-contas-validacao';

type ContextoRota = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, contexto: ContextoRota) {
  const guarda = await operadorInternoDaSessao();
  if (!guarda.ok) return guarda.resposta;

  const { id } = await contexto.params;
  if (!ehUuidValido(id)) {
    return NextResponse.json({ erro: 'ID de Empresa inválido' }, { status: 400 });
  }

  const empresa = await obterEmpresaInterno(guarda.operador.id, id);
  if (!empresa) {
    return NextResponse.json({ erro: 'Empresa não encontrada' }, { status: 404 });
  }

  return NextResponse.json({ empresa }, { status: 200 });
}

export async function PATCH(request: NextRequest, contexto: ContextoRota) {
  const guarda = await operadorInternoDaSessao();
  if (!guarda.ok) return guarda.resposta;

  const { id } = await contexto.params;
  if (!ehUuidValido(id)) {
    return NextResponse.json({ erro: 'ID de Empresa inválido' }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ erro: 'JSON inválido' }, { status: 400 });
  }

  if (body && typeof body === 'object' && 'acao' in body) {
    const acao = (body as Record<string, unknown>).acao;
    if (acao === 'suspender') {
      const empresa = await alterarStatusEmpresaInterno(guarda.operador.id, id, 'suspensa');
      if (!empresa) {
        return NextResponse.json({ erro: 'Empresa não encontrada' }, { status: 404 });
      }
      return NextResponse.json({ empresa }, { status: 200 });
    }
    if (acao === 'reativar') {
      const destino = (body as Record<string, unknown>).status === 'em_teste' ? 'em_teste' : 'ativa';
      const empresa = await alterarStatusEmpresaInterno(guarda.operador.id, id, destino);
      if (!empresa) {
        return NextResponse.json({ erro: 'Empresa não encontrada' }, { status: 404 });
      }
      return NextResponse.json({ empresa }, { status: 200 });
    }
    return NextResponse.json({ erro: 'Ação inválida' }, { status: 400 });
  }

  const validacao = validarPayloadAtualizarEmpresa(body);
  if (!validacao.ok) {
    return NextResponse.json({ erro: validacao.erro }, { status: 400 });
  }

  const empresa = await atualizarEmpresaInterno(guarda.operador.id, id, validacao.dados);
  if (!empresa) {
    return NextResponse.json({ erro: 'Empresa não encontrada' }, { status: 404 });
  }

  return NextResponse.json({ empresa }, { status: 200 });
}
