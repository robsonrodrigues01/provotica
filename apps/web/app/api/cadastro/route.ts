import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { validarSlug } from '@provotica/shared';
import { criarLoja, slugStatus, getSqlOwner } from '@provotica/db';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const nomeDono = String(body.nome || body.nomeDono || '').trim();
    const nomeLoja = String(body.nomeLoja || body.nomeOtica || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const senha = String(body.senha || body.password || '');
    const whatsapp = String(body.whatsapp || '').trim();
    const slug = String(body.slug || '').trim().toLowerCase();
    const plano = String(body.plano || 'essencial').trim().toLowerCase();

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
    const planosPermitidos = ['essencial', 'profissional', 'rede', 'ilimitado'];
    const planoNormalizado = planosPermitidos.includes(plano) ? plano : 'essencial';

    // 8. Criar usuario no Better Auth
    const authResponse = await auth.api.signUpEmail({
      body: {
        email,
        password: senha,
        name: nomeDono,
      },
      headers: request.headers,
      asResponse: true,
    });

    if (!authResponse.ok) {
      const errBody = await authResponse.json().catch(() => ({}));
      return NextResponse.json(
        { erro: errBody.message || 'Falha ao criar usuário' },
        { status: authResponse.status || 400 }
      );
    }

    // Obter o ID do usuario recem-criado
    const authData = await authResponse.clone().json().catch(() => ({}));
    let userId = authData?.user?.id;

    if (!userId) {
      const sqlOwner = getSqlOwner();
      const usuarios = await sqlOwner`SELECT id FROM "user" WHERE email = ${email}`;
      if (!usuarios || usuarios.length === 0) {
        return NextResponse.json(
          { erro: 'Falha ao recuperar usuário criado' },
          { status: 500 }
        );
      }
      userId = usuarios[0].id;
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

      const res = NextResponse.json(
        {
          sucesso: true,
          lojaId,
          redirecionarPara: '/painel',
        },
        { status: 201 }
      );

      // Repassar cookies de sessao para o cliente
      const setCookies = (authResponse.headers as any).getSetCookie?.() || [];
      for (const cookie of setCookies) {
        res.headers.append('set-cookie', cookie);
      }
      if (setCookies.length === 0) {
        const sc = authResponse.headers.get('set-cookie');
        if (sc) res.headers.set('set-cookie', sc);
      }

      return res;
    } catch (errLoja: any) {
      // Se criarLoja falhar, desfaz o usuario criado no banco para nao deixar usuario sem loja
      const sqlOwner = getSqlOwner();
      try {
        await sqlOwner`DELETE FROM "session" WHERE "userId" = ${userId}`;
      } catch {}
      try {
        await sqlOwner`DELETE FROM "account" WHERE "userId" = ${userId}`;
      } catch {}
      try {
        await sqlOwner`DELETE FROM "user" WHERE id = ${userId}`;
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
