import { NextRequest, NextResponse } from 'next/server';
import { validarSlug } from '@provotica/shared';
import { slugStatus } from '@provotica/db';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const valor = searchParams.get('valor');

  if (!valor || typeof valor !== 'string') {
    return NextResponse.json(
      {
        status: 'invalido',
        mensagem: 'Endereço não informado',
      },
      { status: 200 }
    );
  }

  const slugBruto = valor.trim();

  // Validacao de formato estrito (apenas letras minusculas, numeros e hifens)
  const formatoValido = /^[a-z0-9]([a-z0-9-]{1,48}[a-z0-9])$/.test(slugBruto);
  if (!formatoValido) {
    return NextResponse.json(
      {
        status: 'invalido',
        mensagem: 'Endereço inválido (apenas letras minúsculas, números e hífens)',
      },
      { status: 200 }
    );
  }

  // Validacao no servidor via @provotica/shared antes de consultar o banco
  const validacao = validarSlug(slugBruto);
  if (!validacao.valido) {
    if (validacao.motivo === 'reservado') {
      return NextResponse.json(
        {
          status: 'reservado',
          mensagem: 'Endereço reservado pelo sistema',
        },
        { status: 200 }
      );
    }
    if (validacao.motivo === 'ofensivo') {
      return NextResponse.json(
        {
          status: 'ofensivo',
          mensagem: 'Endereço contém termos não permitidos',
        },
        { status: 200 }
      );
    }
    return NextResponse.json(
      {
        status: 'invalido',
        mensagem: validacao.erro || 'Endereço inválido (mínimo 3 caracteres, letras minúsculas, números e hífens)',
      },
      { status: 200 }
    );
  }

  const slugNormalizado = slugBruto.toLowerCase();

  // Verificacao no banco via @provotica/db
  try {
    const statusBanco = await slugStatus(slugNormalizado);
    if (statusBanco === 'ocupado') {
      return NextResponse.json(
        {
          status: 'ocupado',
          mensagem: 'Este endereço já está em uso por outra loja',
        },
        { status: 200 }
      );
    }
    if (statusBanco === 'bloqueado') {
      return NextResponse.json(
        {
          status: 'bloqueado',
          mensagem: 'Este endereço está temporariamente reservado (30 dias)',
        },
        { status: 200 }
      );
    }
    if (statusBanco === 'invalido') {
      return NextResponse.json(
        {
          status: 'invalido',
          mensagem: 'Endereço inválido no banco de dados',
        },
        { status: 200 }
      );
    }

    return NextResponse.json(
      {
        status: 'livre',
        mensagem: 'Endereço disponível para sua ótica',
      },
      { status: 200 }
    );
  } catch (error: any) {
    return NextResponse.json(
      {
        status: 'invalido',
        mensagem: error?.message || 'Falha ao verificar disponibilidade do endereço',
      },
      { status: 200 }
    );
  }
}
