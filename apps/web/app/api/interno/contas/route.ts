import { NextRequest, NextResponse } from 'next/server';
import {
  criarEmpresaInterno,
  ehStatusEmpresaValido,
  listarEmpresasInterno,
  type StatusEmpresa,
} from '@provotica/db';
import { operadorInternoDaSessao } from '@/lib/operador-interno';
import { validarPayloadCriarEmpresa } from '@/lib/interno-contas-validacao';

export async function GET(request: NextRequest) {
  const guarda = await operadorInternoDaSessao();
  if (!guarda.ok) return guarda.resposta;

  const { searchParams } = request.nextUrl;
  const busca = searchParams.get('busca')?.trim() || undefined;
  const statusParam = searchParams.get('status')?.trim() || 'todas';

  let status: StatusEmpresa | 'todas' = 'todas';
  if (statusParam !== 'todas') {
    if (!ehStatusEmpresaValido(statusParam)) {
      return NextResponse.json({ erro: 'Filtro de status inválido' }, { status: 400 });
    }
    status = statusParam;
  }

  const empresas = await listarEmpresasInterno(guarda.operador.id, { busca, status });
  return NextResponse.json({ empresas }, { status: 200 });
}

export async function POST(request: NextRequest) {
  const guarda = await operadorInternoDaSessao();
  if (!guarda.ok) return guarda.resposta;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ erro: 'JSON inválido' }, { status: 400 });
  }

  const validacao = validarPayloadCriarEmpresa(body);
  if (!validacao.ok) {
    return NextResponse.json({ erro: validacao.erro }, { status: 400 });
  }

  const empresa = await criarEmpresaInterno(guarda.operador.id, validacao.dados);
  return NextResponse.json({ empresa }, { status: 201 });
}
