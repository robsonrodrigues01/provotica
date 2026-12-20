import { test, expect } from 'vitest';
import {
  getSqlOwner,
  adicionarDominio,
  marcarDominioVerificado,
  criarChaveApi,
  revogarChaveApi,
} from '@provotica/db';
import { validarEstilo, padrao } from '@/lib/embed-config';

test('só uma chave pública com domínio verificado autoriza o iframe', async () => {
  const sql = getSqlOwner();
  const [{ id }] =
    await sql`INSERT INTO empresas(nome,status) VALUES ('Embed teste','ativa') RETURNING id`;
  try {
    const origem = 'https://loja.example.com';
    const frame = (key: string, origin = origem) =>
      fetch(
        'http://127.0.0.1:' +
          process.env.TEST_SERVER_PORT +
          '/api/embed?' +
          new URLSearchParams({ origin, key, sku: 'ABC', frame: '1' }),
      );
    const pk = await criarChaveApi(id, {
      nome: 'embed',
      tipo: 'publicavel',
      ambiente: 'test',
    });
    const sk = await criarChaveApi(id, {
      nome: 'privada',
      tipo: 'secreta',
      ambiente: 'test',
    });
    const dominio = await adicionarDominio(id, {
      dominio: 'loja.example.com',
      ambiente: 'test',
    });
    expect((await frame(pk.chave)).status).toBe(403);
    await marcarDominioVerificado(id, dominio.id);
    expect((await frame(sk.chave)).status).toBe(403);
    expect((await frame(pk.chave, origem + '.evil.com')).status).toBe(403);
    const ok = await frame(pk.chave);
    expect(ok.status).toBe(200);
    expect(ok.headers.get('content-security-policy')).toBe(
      'frame-ancestors ' + origem,
    );
    expect(await ok.text()).toContain('/tryon/embed.js');
    await revogarChaveApi(id, pk.registro.id);
    expect((await frame(pk.chave)).status).toBe(403);
  } finally {
    await sql`DELETE FROM empresas WHERE id=${id}`;
  }
}, 60000);
test('estilo só aceita cores hexadecimais e idiomas previstos', () => {
  expect(validarEstilo(padrao)).toEqual(padrao);
  expect(
    validarEstilo({ ...padrao, fundo: 'url(https://example.com)' }),
  ).toBeNull();
  expect(validarEstilo({ ...padrao, idioma: '<script>' })).toBeNull();
});
test('o host embed distribui o script em /v1.js', async () => {
  const res = await fetch(
    'http://127.0.0.1:' + process.env.TEST_SERVER_PORT + '/v1.js',
    { headers: { 'x-forwarded-host': 'embed.provotica.com.br' } },
  );
  expect(res.status).toBe(200);
  expect(await res.text()).toContain('provotica:');
});
