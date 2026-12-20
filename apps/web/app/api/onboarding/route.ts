import { NextRequest, NextResponse } from 'next/server';
import { lojaDaSessao } from '@/lib/loja-da-sessao';
import { obterAcessoDaLoja } from '@/lib/billing';
import { montarOnboarding } from '@/lib/onboarding';
import {
  LAYOUTS,
  marcarPassoConcluido,
  normalizarEstadoOnboarding,
  normalizarPassoNumero,
  validarSlug,
  validarWhatsappOnboarding,
  type LayoutLoja,
} from '@provotica/shared';
import {
  ErroLoja,
  atualizarWhatsappLoja,
  obterConfiguracoes,
  obterOnboarding,
  salvarConfiguracoes,
  salvarOnboarding,
  slugStatus,
  trocarSlug,
} from '@provotica/db';

const HEX_COR_REGEX = /^#[0-9A-Fa-f]{6}$/;

const erro = (mensagem: string, status: number) => NextResponse.json({ erro: mensagem }, { status });

async function carregar() {
  const auth = await lojaDaSessao();
  if (!auth.ok) return auth;
  const [configuracoes, bruto, { acesso }] = await Promise.all([
    obterConfiguracoes(auth.loja.id),
    obterOnboarding(auth.loja.id),
    obterAcessoDaLoja(auth.loja.id),
  ]);
  return {
    ...auth,
    dados: {
      loja: auth.loja,
      usuario: auth.sessao.usuario,
      configuracoes,
      onboarding: normalizarEstadoOnboarding(bruto, {
        emailVerificado: auth.sessao.usuario.emailVerified,
      }),
      lojaPodeIrAoAr: acesso === 'liberado' || acesso === 'painel_bloqueado',
    },
  };
}

export async function GET() {
  const c = await carregar();
  if (!c.ok) return c.resposta;
  return NextResponse.json(montarOnboarding(c.dados), { status: 200 });
}

export async function PATCH(request: NextRequest) {
  const c = await carregar();
  if (!c.ok) return c.resposta;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object') return erro('Corpo da requisição inválido.', 400);

  const { loja, sessao } = c;
  const dados = c.dados;
  let estado = dados.onboarding;

  try {
    switch (body.acao) {
      case 'confirmar_email':
        // A confirmação vem do provedor de login, nunca do corpo da requisição.
        if (!sessao.usuario.emailVerified) {
          return erro('Seu e-mail ainda não foi confirmado.', 409);
        }
        estado = marcarPassoConcluido(estado, 'email');
        break;

      case 'salvar_endereco': {
        const slug = String(body.slug ?? '').trim().toLowerCase();
        const validacao = validarSlug(slug);
        if (!validacao.valido) {
          return erro(
            validacao.motivo === 'reservado'
              ? 'Este endereço é reservado pelo sistema.'
              : validacao.erro || 'Endereço inválido.',
            400,
          );
        }
        if (slug !== loja.slug) {
          const status = await slugStatus(slug, loja.id);
          if (status !== 'livre') {
            return erro(
              status === 'bloqueado'
                ? 'Este endereço está temporariamente reservado (30 dias).'
                : 'Este endereço já está em uso por outra loja.',
              400,
            );
          }
          const novo = await trocarSlug({ userId: sessao.usuario.id, lojaId: loja.id, novoSlug: slug });
          dados.loja = { ...dados.loja, slug: novo };
        }
        estado = marcarPassoConcluido(estado, 'endereco');
        break;
      }

      case 'salvar_aparencia': {
        const layout = String(body.layout ?? '').trim() as LayoutLoja;
        const corPrincipal = String(body.corPrincipal ?? '').trim();
        const whatsapp = validarWhatsappOnboarding(typeof body.whatsapp === 'string' ? body.whatsapp : '');
        if (!LAYOUTS.includes(layout)) return erro('Escolha um dos 10 layouts disponíveis.', 422);
        if (!HEX_COR_REGEX.test(corPrincipal)) {
          return erro('Informe uma cor principal válida no formato hexadecimal (#RRGGBB).', 422);
        }
        if (!whatsapp.ok) return erro(whatsapp.erro, 422);

        await salvarConfiguracoes(loja.id, { layout, corPrincipal });
        const salvo = await atualizarWhatsappLoja(loja.id, whatsapp.digitos);
        dados.configuracoes = { ...dados.configuracoes, layout, corPrincipal };
        dados.loja = { ...dados.loja, whatsapp: salvo };
        estado = marcarPassoConcluido(estado, 'aparencia');
        break;
      }

      case 'publicar': {
        const faltam = (['email', 'endereco', 'aparencia'] as const).filter((p) => !estado.concluidos.includes(p));
        if (faltam.length) return erro('Conclua os passos anteriores antes de publicar.', 409);
        if (!dados.lojaPodeIrAoAr) return erro('Ative o plano para colocar a loja no ar.', 402);
        estado = {
          ...marcarPassoConcluido(estado, 'publicar'),
          publicadaEm: estado.publicadaEm ?? new Date().toISOString(),
          adiadoEm: null,
        };
        break;
      }

      case 'ir_para_passo':
        estado = { ...estado, passoAtual: normalizarPassoNumero(body.passo) };
        break;

      case 'fazer_depois':
        estado = { ...estado, adiadoEm: new Date().toISOString() };
        break;

      default:
        return erro('Ação de onboarding inválida.', 400);
    }

    await salvarOnboarding(loja.id, estado);
  } catch (err) {
    if (err instanceof ErroLoja) return erro(err.message || err.codigo, 400);
    throw err;
  }

  return NextResponse.json(montarOnboarding({ ...dados, onboarding: estado }), { status: 200 });
}
