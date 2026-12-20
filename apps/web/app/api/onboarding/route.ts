import { NextRequest, NextResponse } from 'next/server';
import { lojaDaSessao } from '@/lib/loja-da-sessao';
import {
  LAYOUTS,
  calcularProgressoOnboarding,
  marcarPassoConcluido,
  normalizarEstadoOnboarding,
  normalizarPassoNumero,
  urlCatalogo,
  validarSlug,
  validarWhatsappOnboarding,
  type LayoutLoja,
} from '@provotica/shared';
import {
  atualizarWhatsappLoja,
  obterConfiguracoes,
  obterOnboarding,
  salvarConfiguracoes,
  salvarOnboarding,
  slugStatus,
  trocarSlug,
} from '@provotica/db';

const HEX_COR_REGEX = /^#[0-9A-Fa-f]{6}$/;

function montarResposta(params: {
  loja: { id: string; nome: string; slug: string; whatsapp: string };
  usuario: { email: string; name: string; emailVerified?: boolean };
  configuracoes: { layout: string; corPrincipal: string };
  onboarding: ReturnType<typeof normalizarEstadoOnboarding>;
}) {
  return {
    ok: true,
    loja: {
      id: params.loja.id,
      nome: params.loja.nome,
      slug: params.loja.slug,
      whatsapp: params.loja.whatsapp,
      endereco: `${params.loja.slug}.provotica.com.br`,
      urlLoja: urlCatalogo(params.loja.slug),
    },
    usuario: {
      email: params.usuario.email,
      nome: params.usuario.name,
      emailVerificado: Boolean(params.usuario.emailVerified),
    },
    configuracoes: {
      layout: params.configuracoes.layout,
      corPrincipal: params.configuracoes.corPrincipal,
    },
    onboarding: params.onboarding,
    progresso: calcularProgressoOnboarding(params.onboarding),
  };
}

export async function GET() {
  const auth = await lojaDaSessao();
  if (!auth.ok) {
    return auth.resposta;
  }

  const { loja, sessao } = auth;
  const [configuracoes, bruto] = await Promise.all([
    obterConfiguracoes(loja.id),
    obterOnboarding(loja.id),
  ]);

  const onboarding = normalizarEstadoOnboarding(bruto, {
    emailVerificado: sessao.usuario.emailVerified,
  });

  return NextResponse.json(
    montarResposta({
      loja,
      usuario: sessao.usuario,
      configuracoes,
      onboarding,
    }),
    { status: 200 },
  );
}

export async function PATCH(request: NextRequest) {
  const auth = await lojaDaSessao();
  if (!auth.ok) {
    return auth.resposta;
  }

  const { loja, sessao } = auth;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { erro: 'Corpo da requisição inválido.' },
      { status: 400 },
    );
  }

  const acao = typeof body.acao === 'string' ? body.acao.trim() : '';

  const [configuracoesAtuais, bruto] = await Promise.all([
    obterConfiguracoes(loja.id),
    obterOnboarding(loja.id),
  ]);

  let estado = normalizarEstadoOnboarding(bruto, {
    emailVerificado: sessao.usuario.emailVerified,
  });
  let lojaAtual = { ...loja };
  let configuracoes = {
    layout: configuracoesAtuais.layout,
    corPrincipal: configuracoesAtuais.corPrincipal,
  };

  if (acao === 'confirmar_email') {
    estado = marcarPassoConcluido(estado, 'email');
    await salvarOnboarding(loja.id, estado);
    return NextResponse.json(
      montarResposta({ loja: lojaAtual, usuario: sessao.usuario, configuracoes, onboarding: estado }),
      { status: 200 },
    );
  }

  if (acao === 'salvar_endereco') {
    const slugLimpo = String(body.slug ?? '').trim().toLowerCase();
    const validacao = validarSlug(slugLimpo);
    if (!validacao.valido) {
      const mensagem =
        validacao.motivo === 'reservado'
          ? 'Este endereço é reservado pelo sistema.'
          : validacao.erro || 'Endereço inválido.';
      return NextResponse.json({ erro: mensagem }, { status: 400 });
    }

    if (slugLimpo !== loja.slug) {
      const statusBanco = await slugStatus(slugLimpo, loja.id);
      if (statusBanco !== 'livre') {
        const mensagem =
          statusBanco === 'bloqueado'
            ? 'Este endereço está temporariamente reservado (30 dias).'
            : 'Este endereço já está em uso por outra loja.';
        return NextResponse.json({ erro: mensagem }, { status: 400 });
      }

      const novoSlug = await trocarSlug({
        userId: sessao.usuario.id,
        lojaId: loja.id,
        novoSlug: slugLimpo,
      });
      lojaAtual = { ...lojaAtual, slug: novoSlug };
    }

    estado = marcarPassoConcluido(estado, 'endereco');
    await salvarOnboarding(loja.id, estado);
    return NextResponse.json(
      montarResposta({ loja: lojaAtual, usuario: sessao.usuario, configuracoes, onboarding: estado }),
      { status: 200 },
    );
  }

  if (acao === 'salvar_aparencia') {
    const layout = String(body.layout ?? '').trim() as LayoutLoja;
    const corPrincipal = String(body.corPrincipal ?? '').trim();
    const whatsappCheck = validarWhatsappOnboarding(
      typeof body.whatsapp === 'string' ? body.whatsapp : '',
    );

    if (!LAYOUTS.includes(layout)) {
      return NextResponse.json(
        { erro: 'Escolha um dos 10 layouts disponíveis.' },
        { status: 422 },
      );
    }

    if (!HEX_COR_REGEX.test(corPrincipal)) {
      return NextResponse.json(
        { erro: 'Informe uma cor principal válida no formato hexadecimal (#RRGGBB).' },
        { status: 422 },
      );
    }

    if (!whatsappCheck.ok) {
      return NextResponse.json(
        { erro: whatsappCheck.erro },
        { status: 422 },
      );
    }

    await salvarConfiguracoes(loja.id, { layout, corPrincipal });
    const whatsappSalvo = await atualizarWhatsappLoja(loja.id, whatsappCheck.digitos);

    configuracoes = { layout, corPrincipal };
    lojaAtual = { ...lojaAtual, whatsapp: whatsappSalvo };
    estado = marcarPassoConcluido(estado, 'aparencia');
    await salvarOnboarding(loja.id, estado);

    return NextResponse.json(
      montarResposta({ loja: lojaAtual, usuario: sessao.usuario, configuracoes, onboarding: estado }),
      { status: 200 },
    );
  }

  if (acao === 'publicar') {
    const publicadaEm = estado.publicadaEm ?? new Date().toISOString();
    estado = {
      ...marcarPassoConcluido(estado, 'publicar'),
      publicadaEm,
      adiadoEm: null,
    };
    await salvarOnboarding(loja.id, estado);
    return NextResponse.json(
      montarResposta({ loja: lojaAtual, usuario: sessao.usuario, configuracoes, onboarding: estado }),
      { status: 200 },
    );
  }

  if (acao === 'ir_para_passo') {
    const passo = normalizarPassoNumero(body.passo);
    estado = {
      ...estado,
      passoAtual: passo,
    };
    await salvarOnboarding(loja.id, estado);
    return NextResponse.json(
      montarResposta({ loja: lojaAtual, usuario: sessao.usuario, configuracoes, onboarding: estado }),
      { status: 200 },
    );
  }

  if (acao === 'fazer_depois') {
    estado = {
      ...estado,
      adiadoEm: new Date().toISOString(),
    };
    await salvarOnboarding(loja.id, estado);
    return NextResponse.json(
      montarResposta({ loja: lojaAtual, usuario: sessao.usuario, configuracoes, onboarding: estado }),
      { status: 200 },
    );
  }

  return NextResponse.json(
    { erro: 'Ação de onboarding inválida.' },
    { status: 400 },
  );
}
