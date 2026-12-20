import { exigirConsole } from '@/lib/console-empresa';
import {
  papelEmpresaTemPermissao,
  type RecursoConsoleEmpresa,
} from '@provotica/db';
import { cookies } from 'next/headers';
import { redirect, forbidden } from 'next/navigation';
import './console.css';
const grupos = {
  Geral: {
    visao_geral: 'Visão geral',
    jobs: 'Jobs 3D',
    biblioteca: 'Biblioteca',
  },
  Embed: { embed: 'Provador', uso: 'Uso' },
  Desenvolvedor: {
    chaves: 'Chaves de API',
    dominios: 'Domínios',
    webhooks: 'Webhooks',
    sandbox: 'Sandbox',
  },
  Conta: { equipe: 'Equipe', marcas: 'Lojas', faturamento: 'Faturamento' },
};
async function trocar(form: FormData) {
  'use server';
  const { membros } = await exigirConsole('visao_geral');
  const empresa = membros.find((m) => m.empresaId === form.get('empresa'));
  if (!empresa) forbidden();
  const jar = await cookies();
  const opts = { path: '/', httpOnly: true, sameSite: 'lax' } as const;
  jar.set('console_empresa', empresa.empresaId, opts);
  jar.set(
    'console_ambiente',
    form.get('ambiente') === 'live' ? 'live' : 'test',
    opts,
  );
  redirect('/console');
}
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const a = await exigirConsole('visao_geral');
  return (
    <div className="ce">
      <aside>
        <a href="/console">
          <strong>Provótica</strong> / Console
        </a>
        <form action={trocar}>
          <select
            name="empresa"
            aria-label="Empresa"
            defaultValue={a.empresaId}
          >
            {a.membros.map((m) => (
              <option key={m.empresaId} value={m.empresaId}>
                {m.nome}
              </option>
            ))}
          </select>
          <select
            aria-label="Ambiente"
            name="ambiente"
            defaultValue={a.ambiente}
          >
            <option value="test">Teste</option>
            <option value="live">Produção</option>
          </select>
          <button>Aplicar</button>
        </form>
        {Object.entries(grupos).map(([grupo, itens]) => {
          const links = Object.entries(itens).filter(([r]) =>
            papelEmpresaTemPermissao(a.papel, r as RecursoConsoleEmpresa),
          );
          return (
            links.length > 0 && (
              <nav key={grupo} aria-label={grupo}>
                <small>{grupo}</small>
                {links.map(([r, label]) => (
                  <a
                    key={r}
                    href={
                      '/console/' +
                      (r === 'marcas' ? 'lojas' : r === 'visao_geral' ? '' : r)
                    }
                  >
                    {label}
                  </a>
                ))}
              </nav>
            )
          );
        })}
      </aside>
      <main key={a.empresaId + a.ambiente}>
        <small>
          {a.nome} · {a.ambiente === 'live' ? 'Produção' : 'Teste'}
        </small>
        {children}
      </main>
    </div>
  );
}
