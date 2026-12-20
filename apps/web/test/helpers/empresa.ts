import { expect } from 'vitest';
import { getSqlOwner } from '@provotica/db';
const PORT = Number(process.env.TEST_SERVER_PORT);
const HOST = `app.localhost:${PORT}`;

function requisitar(caminho: string, cookies = '', body?: unknown) {
  return fetch(`http://127.0.0.1:${PORT}${caminho}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      Host: HOST,
      'x-forwarded-host': HOST,
      Origin: 'http://app.localhost:3000',
      'content-type': 'application/json',
      cookie: cookies,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'manual',
  });
}
export async function criarEmpresaTeste() {
  const sql = getSqlOwner();
  const [{ id: empresaId }] =
    await sql`INSERT INTO empresas(nome,status,limite_provas_mes) VALUES ('Console teste','ativa',1000) RETURNING id`;
  const sufixo = crypto.randomUUID().slice(0, 10);
  const usuarios: { email: string; slug: string; id: string }[] = [];

  async function cadastrar(rotulo: string) {
    const email = `${rotulo}-${sufixo}@example.com`;
    const slug = `${rotulo}-${sufixo}`;
    let res!: Response;
    for (let i = 0; i < 4; i++) {
      res = await requisitar('/api/cadastro', '', {
        nome: rotulo,
        nomeLoja: `Loja ${rotulo}`,
        email,
        senha: 'SenhaSegura123!',
        whatsapp: '11988887777',
        slug,
        plano: 'vitrine',
      });
      if (res.status !== 429) break;
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    }
    expect([200, 201]).toContain(res.status);
    const [u] =
      await getSqlOwner()`SELECT id FROM neon_auth."user" WHERE email = ${email}`;
    usuarios.push({ email, slug, id: u.id });
    return {
      id: u.id as string,
      email,
      cookies: res.headers
        .getSetCookie()
        .map((c) => c.split(';')[0])
        .join('; '),
    };
  }
  async function limpar() {
    await sql`DELETE FROM empresas WHERE id = ${empresaId}`;
    for (const u of usuarios) {
      const [loja] =
        await sql`SELECT id FROM lojas WHERE dono_user_id = ${u.id}`;
      if (loja) {
        await sql`DELETE FROM slugs_bloqueados WHERE loja_id = ${loja.id}`;
        await sql`DELETE FROM configuracoes_loja WHERE loja_id = ${loja.id}`;
        await sql`DELETE FROM lojas WHERE id = ${loja.id}`.catch((e) =>
          console.warn('loja de teste ficou:', e.message),
        );
      }
      await sql`DELETE FROM neon_auth."user" WHERE id = ${u.id}`.catch((e) =>
        console.warn('usuario ficou:', e.message),
      );
    }
  }
  const cookies = { admin: '', dev: '', marketing: '', financeiro: '' };
  try {
    for (const papel of ['admin', 'dev', 'marketing', 'financeiro'] as const) {
      const u = await cadastrar('con' + papel);
      await sql`INSERT INTO empresa_membros(empresa_id,user_id,email,papel) VALUES (${empresaId},${u.id},${u.email},${papel})`;
      cookies[papel] = u.cookies;
    }
    return { empresaId: empresaId as string, ...cookies, limpar };
  } catch (e) {
    await limpar();
    throw e;
  }
}
