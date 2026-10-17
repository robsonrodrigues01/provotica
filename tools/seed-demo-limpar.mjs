// tools/seed-demo-limpar.mjs
// Remove a loja de demonstracao 'otica-demo', seus produtos e arquivos do armazenamento.
// Remove primeiro via API para acionar remocao de arquivos, depois limpa registros via SQL do dono.

import dns from 'node:dns';

if (typeof dns.setDefaultResultOrder === 'function') {
  dns.setDefaultResultOrder('ipv4first');
}

const BASE_URL = 'http://localhost:3000';
const HOST_HEADER = 'app.localhost:3000';
const ORIGIN_HEADER = 'http://app.localhost:3000';

const EMAIL = 'demo-otica@example.com';
const SENHA = 'demo12345';
const SLUG = 'otica-demo';

const cookies = new Map();

function extrairCookies(res) {
  let setCookies = [];
  if (typeof res.headers.getSetCookie === 'function') {
    setCookies = res.headers.getSetCookie();
  } else {
    const raw = res.headers.get('set-cookie');
    if (raw) setCookies = [raw];
  }
  for (const str of setCookies) {
    const [par] = str.split(';');
    const idx = par.indexOf('=');
    if (idx !== -1) {
      const nome = par.substring(0, idx).trim();
      const valor = par.substring(idx + 1).trim();
      cookies.set(nome, valor);
      if (nome.startsWith('neon-auth.')) {
        cookies.set('__Secure-' + nome, valor);
      }
      if (nome.startsWith('__Secure-neon-auth.')) {
        cookies.set(nome.replace('__Secure-', ''), valor);
      }
    }
  }
}

function obterHeaderCookie() {
  if (cookies.size === 0) return '';
  return Array.from(cookies.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

async function apiRequest(caminho, options = {}) {
  const url = caminho.startsWith('http') ? caminho : `${BASE_URL}${caminho}`;
  const headers = {
    Host: HOST_HEADER,
    Origin: ORIGIN_HEADER,
    ...(options.headers || {}),
  };
  const cookieHeader = obterHeaderCookie();
  if (cookieHeader) {
    headers.Cookie = cookieHeader;
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });
  extrairCookies(res);
  return res;
}

async function limparViaApi() {
  console.log('Tentando autenticar via API para remocao de produtos...');
  const resLogin = await apiRequest('/api/auth/sign-in/email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: SENHA }),
  });

  if (!resLogin.ok) {
    console.log('Nao foi possivel autenticar via API (usuario pode nao existir no momento).');
    return;
  }

  const resProdutos = await apiRequest('/api/produtos', { method: 'GET' });
  if (resProdutos.ok) {
    const produtos = await resProdutos.json();
    console.log(`Removendo ${produtos.length} produtos via API para limpeza do armazenamento...`);
    for (const prod of produtos) {
      const resDel = await apiRequest(`/api/produtos/${prod.id}`, { method: 'DELETE' });
      if (resDel.ok) {
        console.log(`Produto ${prod.nome} (${prod.id}) removido com sucesso.`);
      } else {
        console.warn(`Aviso ao remover produto ${prod.id}: status ${resDel.status}`);
      }
    }
  }
}

async function limparViaSqlDono() {
  console.log('Conectando como dono do banco para limpeza estrutural...');
  let getSqlOwner;
  try {
    const mod = await import('../packages/db/src/connection.ts');
    getSqlOwner = mod.getSqlOwner;
  } catch {
    const mod = await import('@provotica/db');
    getSqlOwner = mod.getSqlOwner;
  }

  const sqlOwner = getSqlOwner();

  try {
    // 1. Localizar usuario
    const usuarios = await sqlOwner`
      SELECT id FROM neon_auth."user" WHERE email = ${EMAIL}
    `;
    const userId = usuarios.length > 0 ? usuarios[0].id : null;

    // 2. Localizar lojas associadas
    const lojas = await sqlOwner`
      SELECT id, slug FROM lojas WHERE slug = ${SLUG} OR (dono_user_id IS NOT NULL AND dono_user_id = ${userId})
    `;

    for (const loja of lojas) {
      console.log(`Limpando dados da loja ${loja.slug} (${loja.id})...`);
      await sqlOwner`DELETE FROM produto_fotos WHERE loja_id = ${loja.id}`;
      await sqlOwner`DELETE FROM produtos WHERE loja_id = ${loja.id}`;
      await sqlOwner`DELETE FROM configuracoes_loja WHERE loja_id = ${loja.id}`;
      await sqlOwner`DELETE FROM slugs_bloqueados WHERE loja_id = ${loja.id} OR slug = ${loja.slug}`;
      await sqlOwner`DELETE FROM lojas WHERE id = ${loja.id}`;
    }

    await sqlOwner`DELETE FROM slugs_bloqueados WHERE slug = ${SLUG}`;

    if (userId) {
      console.log(`Removendo usuario ${userId} (${EMAIL}) em neon_auth...`);
      await sqlOwner`DELETE FROM neon_auth.session WHERE "userId" = ${userId}`;
      await sqlOwner`DELETE FROM neon_auth.account WHERE "userId" = ${userId}`;
      await sqlOwner`DELETE FROM neon_auth."user" WHERE id = ${userId}`;
    }

    console.log('Limpeza SQL concluida com sucesso.');
  } finally {
    await sqlOwner.end();
  }
}

async function main() {
  try {
    await limparViaApi();
  } catch (err) {
    console.warn('Aviso durante limpeza via API:', err?.message || err);
  }

  await limparViaSqlDono();
  console.log('Loja demo e dados removidos.');
}

main().catch((err) => {
  console.error('Erro na limpeza:', err);
  process.exit(1);
});
