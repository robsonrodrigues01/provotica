import { describe, it, expect } from 'vitest';
import {
  ehRobo,
  validarCorpo,
  criarLimitador,
  TIPOS_EVENTO,
} from '../lib/eventos-guarda';

describe('eventos-guarda', () => {
  describe('ehRobo', () => {
    it('detecta user agent vazio, indefinido ou apenas espacos', () => {
      expect(ehRobo('')).toBe(true);
      expect(ehRobo(null)).toBe(true);
      expect(ehRobo(undefined)).toBe(true);
      expect(ehRobo('   ')).toBe(true);
    });

    it('detecta crawlers, bots e bibliotecas HTTP comuns', () => {
      expect(ehRobo('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)')).toBe(true);
      expect(ehRobo('bingbot/2.0')).toBe(true);
      expect(ehRobo('curl/8.1.2')).toBe(true);
      expect(ehRobo('Wget/1.21')).toBe(true);
      expect(ehRobo('Python/3.11 aiohttp/3.8.5')).toBe(true);
      expect(ehRobo('node-fetch/1.0')).toBe(true);
      expect(ehRobo('axios/1.6.0')).toBe(true);
      expect(ehRobo('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 HeadlessChrome/119.0')).toBe(true);
      expect(ehRobo('Mozilla/5.0 (Macintosh; Intel Mac OS X) AppleWebKit/537.36 Chrome/120.0 Lighthouse')).toBe(true);
      expect(ehRobo('facebookexternalhit/1.1')).toBe(true);
    });

    it('permite navegadores comuns', () => {
      expect(
        ehRobo(
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
        )
      ).toBe(false);
      expect(
        ehRobo(
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        )
      ).toBe(false);
    });

    it('detecta metodo HEAD como robo', () => {
      expect(ehRobo('Mozilla/5.0', undefined, 'HEAD')).toBe(true);
      expect(ehRobo('Mozilla/5.0', undefined, 'head')).toBe(true);
      expect(ehRobo('Mozilla/5.0', undefined, 'POST')).toBe(false);
    });

    it('detecta cabeçalhos de prefetch', () => {
      expect(ehRobo('Mozilla/5.0', { 'sec-purpose': 'prefetch' }, 'POST')).toBe(true);
      expect(ehRobo('Mozilla/5.0', { purpose: 'prefetch' }, 'POST')).toBe(true);
      expect(ehRobo('Mozilla/5.0', { 'Sec-Purpose': 'prefetch' }, 'POST')).toBe(true);
      expect(ehRobo('Mozilla/5.0', { accept: 'application/json' }, 'POST')).toBe(false);
    });
  });

  describe('validarCorpo', () => {
    const PRODUTO_UUID = 'a0000000-0000-4000-8000-000000000001';

    it('rejeita tipos de dados nao-objeto', () => {
      expect(validarCorpo(null).valido).toBe(false);
      expect(validarCorpo(undefined).valido).toBe(false);
      expect(validarCorpo('string').valido).toBe(false);
      expect(validarCorpo(123).valido).toBe(false);
      expect(validarCorpo([]).valido).toBe(false);
    });

    it('rejeita qualquer campo extra', () => {
      expect(validarCorpo({ tipo: 'visita', loja_id: '123' }).valido).toBe(false);
      expect(validarCorpo({ tipo: 'visita', lojaId: '123' }).valido).toBe(false);
      expect(validarCorpo({ tipo: 'visita', ip: '127.0.0.1' }).valido).toBe(false);
      expect(validarCorpo({ tipo: 'visita', timestamp: Date.now() }).valido).toBe(false);
    });

    it('rejeita tipos invalidos', () => {
      expect(validarCorpo({ tipo: 'clique_aleatorio' }).valido).toBe(false);
      expect(validarCorpo({ tipo: '' }).valido).toBe(false);
      expect(validarCorpo({}).valido).toBe(false);
    });

    it('aceita os 8 tipos oficiais do contrato F6', () => {
      for (const t of TIPOS_EVENTO) {
        if (t === 'busca_sem_resultado') {
          const res = validarCorpo({ tipo: t, termo: 'ray ban' });
          expect(res.valido).toBe(true);
          expect(res.dados?.tipo).toBe(t);
        } else {
          const res = validarCorpo({ tipo: t });
          expect(res.valido).toBe(true);
          expect(res.dados?.tipo).toBe(t);
        }
      }
    });

    it('valida produtoId quando presente', () => {
      expect(validarCorpo({ tipo: 'produto_visto', produtoId: PRODUTO_UUID }).valido).toBe(true);
      expect(validarCorpo({ tipo: 'produto_visto', produtoId: 'nao-e-uuid' }).valido).toBe(false);
      expect(validarCorpo({ tipo: 'produto_visto', produtoId: 12345 }).valido).toBe(false);
    });

    it('rejeita termo em eventos que nao sejam busca_sem_resultado', () => {
      expect(validarCorpo({ tipo: 'visita', termo: 'teste' }).valido).toBe(false);
      expect(validarCorpo({ tipo: 'produto_visto', termo: 'teste' }).valido).toBe(false);
    });

    it('valida regras de anonimato para busca_sem_resultado', () => {
      // Obrigatório termo
      expect(validarCorpo({ tipo: 'busca_sem_resultado' }).valido).toBe(false);
      expect(validarCorpo({ tipo: 'busca_sem_resultado', termo: 'ab' }).valido).toBe(false); // < 3 chars
      expect(validarCorpo({ tipo: 'busca_sem_resultado', termo: 'a'.repeat(61) }).valido).toBe(false); // > 60 chars

      // Rejeita emails / @
      expect(validarCorpo({ tipo: 'busca_sem_resultado', termo: 'teste@exemplo.com' }).valido).toBe(false);

      // Rejeita sequencia de 6 digitos (telefone, documento)
      expect(validarCorpo({ tipo: 'busca_sem_resultado', termo: 'oculos 123456' }).valido).toBe(false);
      expect(validarCorpo({ tipo: 'busca_sem_resultado', termo: '1a2b3c4d5e6' }).valido).toBe(false);

      // Termo valido normalizado
      const res = validarCorpo({ tipo: 'busca_sem_resultado', termo: '  Óculos Aviador  ' });
      expect(res.valido).toBe(true);
      expect(res.dados?.termo).toBe('óculos aviador');
    });
  });

  describe('criarLimitador', () => {
    it('bloqueia apos exceder a taxa e libera apos a janela', () => {
      const limitador = criarLimitador({ janelaMs: 1000, max: 3 });
      const t0 = 10_000;

      expect(limitador.consumir('ip-1', t0)).toBe(true);
      expect(limitador.consumir('ip-1', t0 + 100)).toBe(true);
      expect(limitador.consumir('ip-1', t0 + 200)).toBe(true);
      expect(limitador.consumir('ip-1', t0 + 300)).toBe(false); // 4a chamada na janela de 1000ms

      // Outra chave nao e afetada
      expect(limitador.consumir('ip-2', t0 + 300)).toBe(true);

      // Apos passar a janela de 1000ms da primeira chamada (t0)
      expect(limitador.consumir('ip-1', t0 + 1050)).toBe(true);
    });

    it('limpar reseta o limitador', () => {
      const limitador = criarLimitador({ janelaMs: 1000, max: 1 });
      expect(limitador.consumir('ip-1', 1000)).toBe(true);
      expect(limitador.consumir('ip-1', 1000)).toBe(false);
      limitador.limpar();
      expect(limitador.consumir('ip-1', 1000)).toBe(true);
    });
  });
});
