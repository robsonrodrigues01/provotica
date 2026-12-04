import { describe, it, expect } from 'vitest';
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
