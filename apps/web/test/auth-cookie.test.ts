import { describe, it, expect, vi } from 'vitest';
import { GET, POST } from '../app/api/auth/[...path]/route';
import { prefixarCookiesNeonAuth } from '../app/api/auth/[...path]/cookies';

describe('prefixarCookiesNeonAuth', () => {
  it('prefixa o cookie sem prefixo', () => {
    expect(prefixarCookiesNeonAuth('neon-auth.x=1')).toBe('__Secure-neon-auth.x=1');
  });

  it('não duplica o prefixo quando já existe', () => {
    expect(prefixarCookiesNeonAuth('__Secure-neon-auth.x=1')).toBe('__Secure-neon-auth.x=1');
  });

  it('trata cookies misturados e outros cookies', () => {
    expect(prefixarCookiesNeonAuth('a=b; neon-auth.s=1; __Secure-neon-auth.t=2')).toBe(
      'a=b; __Secure-neon-auth.s=1; __Secure-neon-auth.t=2',
    );
  });
});

const receberCookie = vi.hoisted(() => vi.fn((request: Request) => new Response(request.headers.get('cookie'))));

vi.mock('@/lib/auth/server', () => ({
  auth: { handler: () => ({ GET: receberCookie, POST: receberCookie }) },
}));

it.each([GET, POST])('encaminha o mesmo cookie prefixado em chamadas repetidas ao handler', async (handler) => {
  const original = 'a=b; neon-auth.s=1; __Secure-neon-auth.t=2';
  const esperado = 'a=b; __Secure-neon-auth.s=1; __Secure-neon-auth.t=2';
  const metodo = handler === GET ? 'GET' : 'POST';
  const requisicao = (cookie: string) => new Request('https://exemplo.test/api/auth/session', {
    method: metodo,
    headers: { cookie },
  });
  const primeira = await handler(requisicao(original), {});
  const encaminhado = await primeira.text();
  expect(encaminhado).toBe(esperado);

  const repetida = await handler(requisicao(encaminhado), {});
  await expect(repetida.text()).resolves.toBe(esperado);
});
