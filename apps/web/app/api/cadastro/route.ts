import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { auth } from '@/lib/auth/server';
import { validarSlug } from '@provotica/shared';
import { criarLoja, slugStatus, getSqlOwner } from '@provotica/db';
import { PLANOS } from '@provotica/billing/planos';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const nomeDono = String(body.nome || body.nomeDono || '').trim();
    const nomeLoja = String(body.nomeLoja || body.nomeOtica || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const senha = String(body.senha || body.password || '');
    const whatsapp = String(body.whatsapp || '').trim();
    const slug = String(body.slug || '').trim().toLowerCase();
    const plano = String(body.plano || 'vitrine').trim().toLowerCase();

    // 1. Validacao de senha (minimo 8 caracteres)
    if (!senha || senha.length < 8) {
      return NextResponse.json(
        { erro: 'A senha deve conter no mínimo 8 caracteres' },
        { status: 400 }
      );
    }

    // 2. Validacao de nome
    if (!nomeDono || nomeDono.length < 2) {
      return NextResponse.json(
        { erro: 'Nome é obrigatório (mínimo 2 caracteres)' },
        { status: 400 }
      );
    }

    // 3. Validacao de nome da loja
    if (!nomeLoja || nomeLoja.length < 2 || nomeLoja.length > 80) {
      return NextResponse.json(
        { erro: 'Nome da ótica deve ter entre 2 e 80 caracteres' },
        { status: 400 }
      );
    }

    // 4. Validacao de email
    if (!email || !email.includes('@')) {
      return NextResponse.json(
        { erro: 'E-mail inválido' },
        { status: 400 }
      );
    }

    // 5. Validacao de WhatsApp (com mascara e normalizacao para digitos com 55)
    const digitosZap = whatsapp.replace(/\D/g, '');
    let whatsappNormalizado = '';
    if (digitosZap.length === 10 || digitosZap.length === 11) {
      whatsappNormalizado = '55' + digitosZap;
    } else if (digitosZap.startsWith('55') && (digitosZap.length === 12 || digitosZap.length === 13)) {
      whatsappNormalizado = digitosZap;
    } else {
      return NextResponse.json(
        { erro: 'WhatsApp inválido. Informe DDD e número (10 a 11 dígitos)' },
        { status: 400 }
      );
    }

    // 6. Validacao de slug (formato, reservadas e ofensivas)
    const validacaoSlug = validarSlug(slug);
    if (!validacaoSlug.valido) {
      return NextResponse.json(
        { erro: validacaoSlug.erro || 'Endereço inválido' },
        { status: 400 }
      );
    }

    const statusBanco = await slugStatus(slug);
    if (statusBanco !== 'livre') {
      return NextResponse.json(
        { erro: 'Este endereço já está em uso ou temporariamente bloqueado' },
        { status: 400 }
      );
    }

    // 7. Validacao de plano
    const planosPermitidos = Object.keys(PLANOS);
    const planoNormalizado = planosPermitidos.includes(plano) ? plano : 'vitrine';

    // 8. Criar usuario no Neon Auth
    const { data: signUpData, error: signUpError } = await auth.signUp.email({
      email,
      name: nomeDono,
      password: senha,
    });

    if (signUpError) {
      return NextResponse.json(
        { erro: signUpError.message || 'Falha ao criar usuário' },
        { status: signUpError.status || 400 }
      );
    }

    // Obter o ID do usuario recem-criado
    let userId = (signUpData as any)?.user?.id;

    if (!userId) {
      const sqlOwner = getSqlOwner();
      const usuarios = await sqlOwner`SELECT id FROM neon_auth."user" WHERE email = ${email}`;
      if (!usuarios || usuarios.length === 0) {
        return NextResponse.json(
          { erro: 'Falha ao recuperar usuário criado' },
          { status: 500 }
        );
      }
      userId = usuarios[0].id;
    }

    // Garantir sessao ativa se o signUp nao deixar logado
    const { data: sessaoAtual } = await auth.getSession();
    if (!sessaoAtual || !sessaoAtual.session) {
      await auth.signIn.email({
        email,
        password: senha,
      });
    }

    // 9. Criar loja vinculada ao usuario
    try {
      const lojaId = await criarLoja({
        userId,
        nome: nomeLoja,
        whatsapp: whatsappNormalizado,
        slug,
        plano: planoNormalizado,
      });

      // Inserir assinatura inicial aguardando_pagamento
      try {
        const { salvarAssinatura } = await import('@provotica/db');
        await salvarAssinatura({
          lojaId,
          planoId: planoNormalizado,
          formaPagamento: 'pix',
          status: 'aguardando_pagamento',
          cancelarNoFimDoCiclo: false,
          creditosPlanoEntregues: false,
        });
      } catch (errAss: any) {
        console.warn('Aviso ao registrar assinatura inicial:', errAss?.message);
      }

      const res = NextResponse.json(
        {
          sucesso: true,
          lojaId,
          redirecionarPara: '/painel/contratar',
        },
        { status: 201 }
      );

      // Repassar cookies de sessao gerados para a resposta
      try {
        const cookieStore = await cookies();
        for (const cookie of cookieStore.getAll()) {
          res.cookies.set(cookie.name, cookie.value, {
            ...cookie,
            secure: process.env.NODE_ENV === 'production',
          } as any);
        }
      } catch {
        // Ignora erro se cookieStore nao estiver disponivel
      }

      return res;
    } catch (errLoja: any) {
      // Se criarLoja falhar, desfaz o usuario criado no banco para nao deixar usuario sem loja
      const sqlOwner = getSqlOwner();
      try {
        await sqlOwner`DELETE FROM neon_auth.session WHERE "userId" = ${userId}`;
      } catch {}
      try {
        await sqlOwner`DELETE FROM neon_auth.account WHERE "userId" = ${userId}`;
      } catch {}
      try {
        await sqlOwner`DELETE FROM neon_auth."user" WHERE id = ${userId}`;
      } catch {}

      return NextResponse.json(
        { erro: errLoja?.message || 'Falha ao registrar a ótica' },
        { status: 400 }
      );
    }
  } catch (error: any) {
    return NextResponse.json(
      { erro: error?.message || 'Erro interno no servidor' },
      { status: 500 }
    );
  }
}
