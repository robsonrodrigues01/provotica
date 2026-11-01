import { describe, it, expect, afterAll } from 'vitest';
import { getSqlOwner, closeAll } from '@provotica/db';
import { liberarLojaParaTeste } from './helpers/assinatura';

const PORT = Number(process.env.TEST_SERVER_PORT);
if (!PORT) {
  throw new Error('Servidor de teste nao iniciado: rode os testes pelo vitest do apps/web (o globalSetup sobe o servidor).');
}
const BASE_URL = `http://127.0.0.1:${PORT}`;

// PNG de 1x1 pixel, valido
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const POSICOES = ['frente', 'lateral_esquerda', 'lateral_direita', 'tras', 'cima'];
const FICHA = { marca: 'Ray-Ban', modelo: 'RB3025', material: 'metal', frenteMm: 52, ponteMm: 18, hasteMm: 140, precoCentavos: 28900 };

const lojaIds: string[] = [];
const userIds: string[] = [];
const emails: string[] = [];
const slugs: string[] = [];

async function requisitar(
  caminho: string,
  opcoes: { method?: string; host?: string; body?: unknown; cookies?: string; raw?: Buffer; tipo?: string } = {},
): Promise<Response> {
  const host = opcoes.host || `app.localhost:${PORT}`;
  const headers: Record<string, string> = { Host: host, 'x-forwarded-host': host, Origin: 'http://app.localhost:3000' };
  if (opcoes.cookies) headers.cookie = opcoes.cookies;
  let body: BodyInit | undefined;
  if (opcoes.raw) {
    headers['content-type'] = opcoes.tipo || 'image/png';
    body = new Uint8Array(opcoes.raw);
  } else if (opcoes.body !== undefined) {
    headers['content-type'] = 'application/json';
    body = JSON.stringify(opcoes.body);
  }
  return fetch(`${BASE_URL}${caminho}`, { method: opcoes.method || 'GET', headers, body, redirect: 'manual' });
}

function cookiesDe(res: Response): string {
  const lista = (res.headers as any).getSetCookie?.() as string[] | undefined;
  return (lista ?? []).map((c) => c.split(';')[0]).join('; ');
}

async function criarLoja(sufixo: string) {
  const slug = `otica-cg-${sufixo}-${Date.now().toString(36)}`;
  const email = `dono-cg-${sufixo}-${Date.now().toString(36)}@example.com`;
  slugs.push(slug);
  emails.push(email);
  const res = await requisitar('/api/cadastro', {
    method: 'POST',
    body: { nome: `Dono ${sufixo}`, nomeLoja: `Otica CG ${sufixo}`, email, senha: 'SenhaForte123!', whatsapp: '11999990001', slug, plano: 'vitrine' },
  });
  expect([200, 201]).toContain(res.status);
  const cookies = cookiesDe(res);
  const sql = getSqlOwner();
  const [user] = await sql`SELECT id FROM neon_auth."user" WHERE email = ${email}`;
  const [loja] = await sql`SELECT id FROM lojas WHERE dono_user_id = ${user.id}`;
  userIds.push(user.id);
  lojaIds.push(loja.id);
  await liberarLojaParaTeste(sql, loja.id);
  return { slug, cookies, lojaId: loja.id as string };
}

async function saldo(lojaId: string): Promise<number> {
  const [r] = await getSqlOwner()`SELECT COALESCE(SUM(quantidade), 0)::int AS total FROM creditos_movimentos WHERE loja_id = ${lojaId}`;
  return r.total;
}

afterAll(async () => {
  const sql = getSqlOwner();
  try {
    if (lojaIds.length) {
      for (const tabela of ['produto_capturas', 'creditos_movimentos', 'cobrancas', 'assinaturas', 'produto_fotos', 'produtos', 'configuracoes_loja', 'slugs_bloqueados']) {
        try { await sql`DELETE FROM ${sql(tabela)} WHERE loja_id IN ${sql(lojaIds)}`; } catch {}
      }
      try { await sql`DELETE FROM lojas WHERE id IN ${sql(lojaIds)}`; } catch {}
    }
    if (userIds.length) {
      try { await sql`DELETE FROM neon_auth.session WHERE "userId" IN ${sql(userIds)}`; } catch {}
      try { await sql`DELETE FROM neon_auth.account WHERE "userId" IN ${sql(userIds)}`; } catch {}
      try { await sql`DELETE FROM neon_auth."user" WHERE id IN ${sql(userIds)}`; } catch {}
    }
  } finally {
    await closeAll();
  }
}, 30000);

describe('Cadastro guiado de armacao (API)', () => {
  let a: Awaited<ReturnType<typeof criarLoja>>;
  let b: Awaited<ReturnType<typeof criarLoja>>;
  let id = '';

  it('setup: duas lojas com sessao', async () => {
    a = await criarLoja('a');
    b = await criarLoja('b');
  }, 60000);

  it('exige sessao', async () => {
    expect((await requisitar('/api/cadastro-guiado', { method: 'POST' })).status).toBe(401);
    expect((await requisitar('/api/cadastro-guiado/qualquer-id')).status).toBe(401);
  });

  it('comeca um rascunho', async () => {
    const res = await requisitar('/api/cadastro-guiado', { method: 'POST', cookies: a.cookies });
    expect(res.status).toBe(201);
    id = (await res.json()).id;
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('nao gera sem as 5 fotos', async () => {
    const res = await requisitar(`/api/cadastro-guiado/${id}/gerar`, { method: 'POST', cookies: a.cookies });
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ ok: false, erro: 'fotos_incompletas' });
  });

  it('recusa posicao invalida e arquivo que nao e foto', async () => {
    const ruim = await requisitar(`/api/cadastro-guiado/${id}/captura?posicao=diagonal`, { method: 'POST', cookies: a.cookies, raw: PNG });
    expect(ruim.status).toBe(422);
    const texto = await requisitar(`/api/cadastro-guiado/${id}/captura?posicao=frente`, {
      method: 'POST',
      cookies: a.cookies,
      raw: Buffer.from('isto nao e uma foto, so texto comum'),
    });
    expect(texto.status).toBe(422);
  });

  it('recebe as 5 fotos, uma por posicao', async () => {
    let ultimo: any;
    for (const posicao of POSICOES) {
      const res = await requisitar(`/api/cadastro-guiado/${id}/captura?posicao=${posicao}`, { method: 'POST', cookies: a.cookies, raw: PNG });
      expect(res.status).toBe(201);
      ultimo = await res.json();
    }
    expect(ultimo.capturas.map((c: any) => c.posicao)).toEqual(POSICOES);
    expect(ultimo.status).toBe('rascunho');
  });

  it('trocar uma foto nao duplica a posicao', async () => {
    const res = await requisitar(`/api/cadastro-guiado/${id}/captura?posicao=frente`, { method: 'POST', cookies: a.cookies, raw: PNG });
    expect((await res.json()).capturas).toHaveLength(5);
  });

  it('a ficha precisa estar completa; completa, o cadastro fica fotos_ok', async () => {
    const ruim = await requisitar(`/api/cadastro-guiado/${id}/ficha`, { method: 'PUT', cookies: a.cookies, body: { ...FICHA, frenteMm: 5, material: '' } });
    expect(ruim.status).toBe(422);
    expect(Object.keys((await ruim.json()).erros).sort()).toEqual(['frenteMm', 'material']);

    const ok = await requisitar(`/api/cadastro-guiado/${id}/ficha`, { method: 'PUT', cookies: a.cookies, body: FICHA });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ status: 'fotos_ok', marca: 'Ray-Ban', modelo: 'RB3025', frenteMm: 52 });
  });

  it('a IA descreve a armacao sem gastar credito', async () => {
    const res = await requisitar(`/api/cadastro-guiado/${id}/descrever`, { method: 'POST', cookies: a.cookies });
    expect(res.status).toBe(200);
    expect((await res.json()).descricao).toContain('RB3025');
    expect(await saldo(a.lojaId)).toBe(0);
  });

  it('o lojista pode editar a descricao', async () => {
    const res = await requisitar(`/api/cadastro-guiado/${id}/descricao`, { method: 'PUT', cookies: a.cookies, body: { descricao: 'Texto do lojista.' } });
    expect((await res.json()).descricao).toBe('Texto do lojista.');
    const vazio = await requisitar(`/api/cadastro-guiado/${id}/descricao`, { method: 'PUT', cookies: a.cookies, body: { descricao: '  ' } });
    expect(vazio.status).toBe(422);
  });

  it('sem credito, nao gera e o cadastro continua fotos_ok', async () => {
    const res = await requisitar(`/api/cadastro-guiado/${id}/gerar`, { method: 'POST', cookies: a.cookies });
    expect(res.status).toBe(402);
    expect(await res.json()).toMatchObject({ ok: false, erro: 'saldo_insuficiente' });
    const atual = await (await requisitar(`/api/cadastro-guiado/${id}`, { cookies: a.cookies })).json();
    expect(atual.status).toBe('fotos_ok');
  });

  it('com credito, gera o 3D e cobra 1 credito', async () => {
    await getSqlOwner()`
      INSERT INTO creditos_movimentos (loja_id, origem, tipo, quantidade, referencia, expira_em)
      VALUES (${a.lojaId}, 'pack', 'compra_pack', 2, 'teste', now() + interval '1 year')
    `;
    const res = await requisitar(`/api/cadastro-guiado/${id}/gerar`, { method: 'POST', cookies: a.cookies });
    expect(res.status).toBe(200);
    const { cadastro } = await res.json();
    expect(cadastro.status).toBe('pronta');
    expect(cadastro.glbUrl).toBeTruthy();
    expect(cadastro.capturas.every((c: any) => c.urlTratada)).toBe(true);
    expect(cadastro.descricao).toBe('Texto do lojista.');
    expect(await saldo(a.lojaId)).toBe(1);

    const arquivo = await requisitar(new URL(cadastro.glbUrl, 'http://x').pathname, { cookies: a.cookies });
    expect(arquivo.status).toBe(200);
    expect(Buffer.from(await arquivo.arrayBuffer()).subarray(0, 4).toString('ascii')).toBe('glTF');
  }, 60000);

  it('gerar de novo e recusado enquanto esta pronta', async () => {
    const res = await requisitar(`/api/cadastro-guiado/${id}/gerar`, { method: 'POST', cookies: a.cookies });
    expect(res.status).toBe(409);
    expect(await saldo(a.lojaId)).toBe(1);
  });

  it('so aparece na loja depois de publicar', async () => {
    const host = `${a.slug}.localhost:${PORT}`;
    const antes = await (await requisitar('/', { host })).text();
    expect(antes).not.toContain('RB3025');

    const pub = await requisitar(`/api/cadastro-guiado/${id}/publicar`, { method: 'POST', cookies: a.cookies });
    expect(pub.status).toBe(200);
    expect((await pub.json()).status).toBe('publicada');

    const depois = await (await requisitar('/', { host })).text();
    expect(depois).toContain('RB3025');
  }, 60000);

  it('depois de publicada, nao troca foto (nao deixa o catalogo apontando para imagem apagada)', async () => {
    const res = await requisitar(`/api/cadastro-guiado/${id}/captura?posicao=frente`, { method: 'POST', cookies: a.cookies, raw: PNG });
    expect(res.status).toBe(409);
    const atual = await (await requisitar(`/api/cadastro-guiado/${id}`, { cookies: a.cookies })).json();
    expect(atual.capturas.find((c: any) => c.posicao === 'frente').urlTratada).toBeTruthy();
  });

  it('salvar e sair no meio da ficha guarda so o que foi digitado', async () => {
    const novo = (await (await requisitar('/api/cadastro-guiado', { method: 'POST', cookies: a.cookies })).json()).id;
    const parcial = await requisitar(`/api/cadastro-guiado/${novo}/ficha`, { method: 'PUT', cookies: a.cookies, body: { parcial: true, marca: 'Oakley', modelo: 'Holbrook', frenteMm: 55 } });
    expect(parcial.status).toBe(200);
    expect(await parcial.json()).toMatchObject({ status: 'rascunho', marca: 'Oakley', modelo: 'Holbrook', frenteMm: 55, hasteMm: null });

    const fora = await requisitar(`/api/cadastro-guiado/${novo}/ficha`, { method: 'PUT', cookies: a.cookies, body: { parcial: true, frenteMm: 5 } });
    expect(fora.status).toBe(422);
  });

  it('fotos extras: envia com o tipo, remove e respeita o limite de 8', async () => {
    const enviar = (tipo: string, cookies = a.cookies, raw: Buffer = PNG) =>
      requisitar(`/api/cadastro-guiado/${id}/extras?tipo=${tipo}`, { method: 'POST', cookies, raw });

    expect((await enviar('selfie')).status).toBe(422);
    expect((await requisitar(`/api/cadastro-guiado/${id}/extras?tipo=em_uso`, { method: 'POST', cookies: a.cookies, raw: Buffer.from('so texto, nao e foto') })).status).toBe(422);
    expect((await enviar('em_uso', b.cookies)).status).toBe(404);

    const primeira = await enviar('em_uso');
    expect(primeira.status).toBe(201);
    const { extras } = await primeira.json();
    expect(extras).toHaveLength(1);
    expect(extras[0]).toMatchObject({ tipo: 'em_uso' });

    const apagada = await requisitar(`/api/cadastro-guiado/${id}/extras/${extras[0].id}`, { method: 'DELETE', cookies: a.cookies });
    expect(apagada.status).toBe(200);
    expect((await apagada.json()).extras).toEqual([]);
    expect((await requisitar(`/api/cadastro-guiado/${id}/extras/${extras[0].id}`, { method: 'DELETE', cookies: a.cookies })).status).toBe(404);

    for (let i = 0; i < 8; i++) expect((await enviar('detalhe')).status).toBe(201);
    const nona = await enviar('detalhe');
    expect(nona.status).toBe(422);
    expect((await nona.json()).erro).toContain('8');
  }, 120000);

  it('as telas da fila e do assistente abrem para o dono e dao 404 para outra loja', async () => {
    const fila = await requisitar('/painel/armacoes', { cookies: a.cookies });
    expect(fila.status).toBe(200);
    expect(await fila.text()).toContain('RB3025');

    const assistente = await requisitar(`/painel/armacoes/${id}`, { cookies: a.cookies });
    expect(assistente.status).toBe(200);

    const alheio = await requisitar(`/painel/armacoes/${id}`, { cookies: b.cookies });
    expect(alheio.status).toBe(404);
    const semSessao = await requisitar(`/painel/armacoes/${id}`);
    expect([302, 303, 307]).toContain(semSessao.status);
    expect(semSessao.headers.get('location')).toContain(`/entrar?proximo=${encodeURIComponent(`/painel/armacoes/${id}`)}`);
  }, 60000);

  it('nao publica o que ainda nao esta pronto', async () => {
    const novo = (await (await requisitar('/api/cadastro-guiado', { method: 'POST', cookies: a.cookies })).json()).id;
    expect((await requisitar(`/api/cadastro-guiado/${novo}/publicar`, { method: 'POST', cookies: a.cookies })).status).toBe(409);
  });

  it('uma loja nao ve nem mexe no cadastro da outra', async () => {
    expect((await requisitar(`/api/cadastro-guiado/${id}`, { cookies: b.cookies })).status).toBe(404);
    expect((await requisitar(`/api/cadastro-guiado/${id}/captura?posicao=frente`, { method: 'POST', cookies: b.cookies, raw: PNG })).status).toBe(404);
    expect((await requisitar(`/api/cadastro-guiado/${id}/gerar`, { method: 'POST', cookies: b.cookies })).status).toBe(404);
    expect((await requisitar(`/api/cadastro-guiado/${id}/publicar`, { method: 'POST', cookies: b.cookies })).status).toBe(409);
  });
});
