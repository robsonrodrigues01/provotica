import { describe, expect, it } from 'vitest';
import { caminhoSeguroDoPainel } from '../src/redirecionamento';

describe('caminhoSeguroDoPainel', () => {
  it('aceita caminhos do painel, com id e filtro', () => {
    expect(caminhoSeguroDoPainel('/painel/armacoes/abc-123')).toBe('/painel/armacoes/abc-123');
    expect(caminhoSeguroDoPainel('/painel/armacoes?filtro=prontas')).toBe('/painel/armacoes?filtro=prontas');
    expect(caminhoSeguroDoPainel('/painel')).toBe('/painel');
  });

  it('volta para o painel quando nao ha destino', () => {
    expect(caminhoSeguroDoPainel(null)).toBe('/painel');
    expect(caminhoSeguroDoPainel(undefined)).toBe('/painel');
    expect(caminhoSeguroDoPainel('')).toBe('/painel');
  });

  it('recusa qualquer coisa fora do painel (nao vira redirecionamento aberto)', () => {
    for (const ruim of [
      'https://malicioso.com',
      '//malicioso.com',
      '/\\malicioso.com',
      'javascript:alert(1)',
      '/entrar',
      '/painelx',
      '/painel/../entrar',
      'painel/armacoes',
      '/painel\n/x',
    ]) {
      expect(caminhoSeguroDoPainel(ruim), ruim).toBe('/painel');
    }
  });
});
