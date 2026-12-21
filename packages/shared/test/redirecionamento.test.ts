import { describe, expect, it } from 'vitest';
import { caminhoSeguroAposLogin, caminhoSeguroDoPainel } from '../src/redirecionamento';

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

describe('caminhoSeguroAposLogin', () => {
  it('volta para o console, a area interna ou o painel', () => {
    expect(caminhoSeguroAposLogin('/console/chaves')).toBe('/console/chaves');
    expect(caminhoSeguroAposLogin('/console/sandbox')).toBe('/console/sandbox');
    expect(caminhoSeguroAposLogin('/interno/fila')).toBe('/interno/fila');
    expect(caminhoSeguroAposLogin('/painel/armacoes')).toBe('/painel/armacoes');
  });

  it('recusa destinos externos ou fora dessas areas', () => {
    for (const ruim of ['//malicioso.com', 'https://x.com', '/entrar', '/consolex', '/console/../entrar', '/interno\\x']) {
      expect(caminhoSeguroAposLogin(ruim), ruim).toBe('/painel');
    }
  });
});
