import { NextRequest, NextResponse } from 'next/server';
import { obterSessao } from '@/lib/sessao';
import { resolverLojaAtivaDoUsuario } from '@/lib/loja-da-sessao';
import { obterAcessoDaLoja, obterDependenciasBilling } from '@/lib/billing';
import {
  CREDITOS_BOAS_VINDAS,
  PLANOS,
  resumoCobrancaConsolidada,
  vencimentoBoasVindas,
  type PlanoId,
} from '@provotica/billing';
import {
  contarProdutos,
  creditarLoja,
  criarLoja,
  lojasDoUsuario,
  saldoDaLoja,
  salvarAssinatura,
  slugStatus,
} from '@provotica/db';
import { validarSlug } from '@provotica/shared';

function normalizarWhatsapp(whatsapp: string): string | null {
  const digitos = whatsapp.replace(/\D/g, '');
  if (digitos.length === 10 || digitos.length === 11) {
    return '55' + digitos;
  }
  if (digitos.startsWith('55') && (digitos.length === 12 || digitos.length === 13)) {
    return digitos;
  }
  return null;
}

export async function GET() {
  try {
    const sessao = await obterSessao();
    if (!sessao || !sessao.usuario) {
      return NextResponse.json({ erro: 'Não autenticado' }, { status: 401 });
    }

    const [lojas, lojaAtiva] = await Promise.all([
      lojasDoUsuario(sessao.usuario.id),
      resolverLojaAtivaDoUsuario(sessao.usuario.id),
    ]);

    const lojaAtivaId = lojaAtiva?.id ?? lojas[0]?.id ?? null;

    const lojasDetalhadas = await Promise.all(
      lojas.map(async (loja) => {
        const [totalArmacoes, saldo, { acesso, assinatura }] = await Promise.all([
          contarProdutos(loja.id),
          saldoDaLoja(loja.id),
          obterAcessoDaLoja(loja.id),
        ]);
        return {
          id: loja.id,
          nome: loja.nome,
          slug: loja.slug,
          plano: loja.plano,
          whatsapp: loja.whatsapp,
          atual: loja.id === lojaAtivaId,
          totalArmacoes,
          saldoCreditos: saldo.total,
          acesso,
          noAr: acesso === 'liberado',
          statusAssinatura: assinatura?.status ?? 'aguardando_pagamento',
        };
      }),
    );

    const planoBase: PlanoId =
      lojaAtiva?.plano === 'vitrine_anual' ? 'vitrine_anual' : 'vitrine';
    const quantidadeParaCobranca = Math.max(1, lojasDetalhadas.length);
    const cobranca = resumoCobrancaConsolidada({
      planoId: planoBase,
      lojasAtivas: quantidadeParaCobranca,
    });

    return NextResponse.json({
      lojaAtivaId,
      lojas: lojasDetalhadas,
      cobranca,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Erro interno ao listar Lojas';
    return NextResponse.json({ erro: msg }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const sessao = await obterSessao();
    if (!sessao || !sessao.usuario) {
      return NextResponse.json({ erro: 'Não autenticado' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const nome = String(body.nome || body.nomeLoja || '').trim();
    const slug = String(body.slug || '').trim().toLowerCase();
    const whatsappInformado = String(body.whatsapp || '').trim();

    if (!nome || nome.length < 2 || nome.length > 80) {
      return NextResponse.json(
        { erro: 'Nome da Loja deve ter entre 2 e 80 caracteres' },
        { status: 400 },
      );
    }

    const validacaoSlug = validarSlug(slug);
    if (!validacaoSlug.valido) {
      return NextResponse.json(
        { erro: validacaoSlug.erro || 'Endereço inválido' },
        { status: 400 },
      );
    }

    const statusBanco = await slugStatus(slug);
    if (statusBanco !== 'livre') {
      return NextResponse.json(
        { erro: 'Este endereço já está em uso ou temporariamente bloqueado' },
        { status: 400 },
      );
    }

    const lojasExistentes = await lojasDoUsuario(sessao.usuario.id);
    const lojaBase = lojasExistentes[0] ?? null;

    let whatsappNormalizado: string;
    if (whatsappInformado) {
      const normalizado = normalizarWhatsapp(whatsappInformado);
      if (!normalizado) {
        return NextResponse.json(
          { erro: 'WhatsApp inválido. Informe DDD e número (10 a 11 dígitos)' },
          { status: 400 },
        );
      }
      whatsappNormalizado = normalizado;
    } else if (lojaBase?.whatsapp) {
      whatsappNormalizado = lojaBase.whatsapp;
    } else {
      return NextResponse.json(
        { erro: 'WhatsApp inválido. Informe DDD e número (10 a 11 dígitos)' },
        { status: 400 },
      );
    }

    const planoSolicitado = String(body.plano || lojaBase?.plano || 'vitrine')
      .trim()
      .toLowerCase();
    const plano: PlanoId = Object.keys(PLANOS).includes(planoSolicitado)
      ? (planoSolicitado as PlanoId)
      : 'vitrine';

    const lojaId = await criarLoja({
      userId: sessao.usuario.id,
      nome,
      whatsapp: whatsappNormalizado,
      slug,
      plano,
    });

    const agora = obterDependenciasBilling().agora();

    // Herda o status da cobranca consolidada se o Lojista ja possui alguma Loja ativa
    let assinaturaAtiva = null;
    for (const existente of lojasExistentes) {
      const { acesso, assinatura } = await obterAcessoDaLoja(existente.id);
      if (acesso === 'liberado' && assinatura) {
        assinaturaAtiva = assinatura;
        break;
      }
    }

    await salvarAssinatura({
      lojaId,
      planoId: assinaturaAtiva?.planoId ?? plano,
      formaPagamento: assinaturaAtiva?.formaPagamento ?? 'pix',
      status: assinaturaAtiva ? 'ativa' : 'aguardando_pagamento',
      periodoInicio: assinaturaAtiva?.periodoInicio
        ? new Date(assinaturaAtiva.periodoInicio)
        : null,
      periodoFim: assinaturaAtiva?.periodoFim
        ? new Date(assinaturaAtiva.periodoFim)
        : null,
      proximaCobrancaEm: assinaturaAtiva?.proximaCobrancaEm
        ? new Date(assinaturaAtiva.proximaCobrancaEm)
        : null,
      cancelarNoFimDoCiclo: false,
      creditosPlanoEntregues: true,
    });

    await creditarLoja({
      lojaId,
      origem: 'boas_vindas',
      quantidade: CREDITOS_BOAS_VINDAS,
      tipo: 'boas_vindas',
      referencia: 'boas_vindas_nova_loja',
      chave: `boas_vindas:loja:${lojaId}`,
      expiraEm: vencimentoBoasVindas(agora),
    });

    return NextResponse.json(
      {
        sucesso: true,
        loja: {
          id: lojaId,
          nome,
          slug,
          plano,
          whatsapp: whatsappNormalizado,
        },
        creditosBoasVindas: CREDITOS_BOAS_VINDAS,
      },
      { status: 201 },
    );
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Falha ao criar a Loja';
    return NextResponse.json({ erro: msg }, { status: 400 });
  }
}
