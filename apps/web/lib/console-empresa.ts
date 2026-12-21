import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { forbidden, redirect } from 'next/navigation';
import { NextResponse } from 'next/server';
import {
  getSqlOwner,
  papelEmpresaTemPermissao,
  type PapelEmpresa,
  type RecursoConsoleEmpresa,
} from '@provotica/db';
import { caminhoSeguroAposLogin, type AmbienteEmpresa } from '@provotica/shared';
import { obterSessao } from './sessao';

const acesso = cache(async () => {
  const usuarioId = (await obterSessao())?.usuario.id;
  if (!usuarioId)
    return NextResponse.json({ erro: 'Entre na sua conta.' }, { status: 401 });
  const jar = await cookies();
  const ambiente: AmbienteEmpresa =
    jar.get('console_ambiente')?.value === 'live' ? 'live' : 'test';
  const membros = await getSqlOwner()<
    { empresaId: string; nome: string; papel: PapelEmpresa }[]
  >`
 SELECT e.id AS "empresaId",e.nome,m.papel FROM empresa_membros m JOIN empresas e ON e.id=m.empresa_id
 WHERE m.user_id=${usuarioId} AND m.status='ativo' ORDER BY m.criado_em,m.id`;
  const membro =
    membros.find((m) => m.empresaId === jar.get('console_empresa')?.value) ??
    membros[0];
  if (!membro) return negado();
  return { ...membro, usuarioId, ambiente, membros };
});
const negado = () =>
  NextResponse.json({ erro: 'Acesso negado.' }, { status: 403 });
export async function autorizarConsole(recurso: RecursoConsoleEmpresa) {
  const a = await acesso();
  return a instanceof NextResponse || papelEmpresaTemPermissao(a.papel, recurso)
    ? a
    : negado();
}
export async function exigirConsole(recurso: RecursoConsoleEmpresa) {
  const a = await autorizarConsole(recurso);
  if (a instanceof NextResponse) {
    if (a.status === 401) {
      const voltar = caminhoSeguroAposLogin((await headers()).get('x-pathname'), '/console');
      redirect(`/entrar?proximo=${encodeURIComponent(voltar.startsWith('/console') ? voltar : '/console')}`);
    }
    forbidden();
  }
  return a;
}
