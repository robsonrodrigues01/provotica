import { afterEach, expect, it, vi } from 'vitest';
import { teclaNoGrafico } from '@/app/(painel)/painel/indicadores/grafico';
import { whatsappDaLoja } from '@/lib/loja-demo';

afterEach(() => vi.unstubAllEnvs());

it('setas, Home e End movem o ponto do gráfico dentro dos limites', () => {
  expect(teclaNoGrafico('ArrowRight', 0, 5)).toBe(1);
  expect(teclaNoGrafico('ArrowRight', 4, 5)).toBe(4);
  expect(teclaNoGrafico('ArrowLeft', 0, 5)).toBe(0);
  expect(teclaNoGrafico('Home', 3, 5)).toBe(0);
  expect(teclaNoGrafico('End', 1, 5)).toBe(4);
});

it('Enter e Espaço mostram o detalhe (mesmo já aberto pelo foco) e Esc fecha', () => {
  expect(teclaNoGrafico('Enter', 2, 5)).toBe(2);
  expect(teclaNoGrafico(' ', 2, 5)).toBe(2);
  expect(teclaNoGrafico('Escape', 2, 5)).toBeNull();
  expect(teclaNoGrafico('a', 2, 5)).toBe('ignorar');
});

it('a loja demo usa o WhatsApp de vendas; as outras, o próprio', () => {
  vi.stubEnv('NEXT_PUBLIC_WHATSAPP_VENDAS', '+55 (11) 99999-0000');
  expect(whatsappDaLoja('otica-demo', '5500000000000')).toBe('5511999990000');
  expect(whatsappDaLoja('outra', '5521888887777')).toBe('5521888887777');
  vi.stubEnv('NEXT_PUBLIC_WHATSAPP_VENDAS', '');
  expect(whatsappDaLoja('otica-demo', '5500000000000')).toBe('5500000000000');
});
