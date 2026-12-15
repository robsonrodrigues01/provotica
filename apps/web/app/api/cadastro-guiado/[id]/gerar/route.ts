import { NextRequest, NextResponse } from 'next/server';
import { lojaDaSessao } from '@/lib/loja-da-sessao';
import { gerarArmacao } from '@provotica/motor';
import { obterCadastro } from '@provotica/db';
import { cadastroParaApi, obterMotor, portasDoCadastro } from '@/lib/cadastro-guiado';
import { gerar3dHabilitado, RECUSA_GERAR_3D } from '@/lib/gerar-3d';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const STATUS_HTTP = {
  nao_encontrado: 404,
  estado_invalido: 409,
  saldo_insuficiente: 402,
  motor_indisponivel: 503,
} as const;

/** Cobra 1 credito e gera o 3D. O motor real sera assincrono; o falso responde na hora. */
export async function POST(_request: NextRequest, contexto: { params: Promise<{ id: string }> }) {
  if (!gerar3dHabilitado()) return NextResponse.json(RECUSA_GERAR_3D, { status: 503 });
  const auth = await lojaDaSessao();
  if (!auth.ok) return auth.resposta;
  const { loja } = auth;
  const { id } = await contexto.params;

  const resultado = await gerarArmacao(portasDoCadastro(loja.id, id), obterMotor(), id);
  const cadastro = await obterCadastro(loja.id, id);

  if (!resultado.ok) {
    const status = STATUS_HTTP[resultado.erro as keyof typeof STATUS_HTTP] ?? 422;
    return NextResponse.json({ ...resultado, cadastro: cadastro ? cadastroParaApi(cadastro) : null }, { status });
  }
  return NextResponse.json({ ok: true, cadastro: cadastroParaApi(cadastro!) });
}
