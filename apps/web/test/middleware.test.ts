import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { resolverDestinoHost } from '../lib/host';
import { middleware } from '../middleware';

describe('Roteamento por Host e Middleware', () => {
  describe('resolverDestinoHost', () => {
    it('1. Deve identificar host apex / localhost como marketing', () => {
      expect(resolverDestinoHost('localhost:3000')).toEqual({ tipo: 'marketing' });
      expect(resolverDestinoHost('localhost')).toEqual({ tipo: 'marketing' });
      expect(resolverDestinoHost('provotica.com.br')).toEqual({ tipo: 'marketing' });
      expect(resolverDestinoHost('127.0.0.1:3000')).toEqual({ tipo: 'marketing' });
    });

    it('2. Deve identificar subdominios do sistema (www, app, painel) como painel', () => {
      expect(resolverDestinoHost('painel.localhost:3000')).toEqual({ tipo: 'painel' });
      expect(resolverDestinoHost('app.localhost:3000')).toEqual({ tipo: 'painel' });
      expect(resolverDestinoHost('www.localhost:3000')).toEqual({ tipo: 'painel' });
      expect(resolverDestinoHost('app.provotica.com.br')).toEqual({ tipo: 'painel' });
      expect(resolverDestinoHost('painel.provotica.com.br')).toEqual({ tipo: 'painel' });
      expect(resolverDestinoHost('www.provotica.com.br')).toEqual({ tipo: 'painel' });
    });

    it('3. Deve identificar subdominio valido de loja como loja com slug correspondente', () => {
      expect(resolverDestinoHost('otica1.localhost:3000')).toEqual({
        tipo: 'loja',
        slug: 'otica1',
      });
      expect(resolverDestinoHost('otica-visao.provotica.com.br')).toEqual({
        tipo: 'loja',
        slug: 'otica-visao',
      });
    });

    it('4. Deve identificar hosts invalidos ou desconhecidos como desconhecido', () => {
      expect(resolverDestinoHost('google.com')).toEqual({ tipo: 'desconhecido' });
      expect(resolverDestinoHost('outro-site.com.br')).toEqual({ tipo: 'desconhecido' });
      expect(resolverDestinoHost('')).toEqual({ tipo: 'desconhecido' });
      expect(resolverDestinoHost(null)).toEqual({ tipo: 'desconhecido' });
    });
  });

  describe('middleware executando NextRequest', () => {
    it('1. Host apex/localhost segue para rotas de marketing sem reescrita', () => {
      const req = new NextRequest('http://localhost:3000/', {
        headers: { host: 'localhost:3000' },
      });
      const res = middleware(req);
      expect(res.status).toBe(200);
      expect(res.headers.get('x-middleware-rewrite')).toBeNull();
    });

    it('2. Host de painel reescreve rota raiz para /painel', () => {
      const req = new NextRequest('http://localhost:3000/', {
        headers: { host: 'painel.localhost:3000' },
      });
      const res = middleware(req);
      expect(res.status).toBe(200);
      const rewriteUrl = res.headers.get('x-middleware-rewrite');
      expect(rewriteUrl).toBeTruthy();
      expect(rewriteUrl).toContain('/painel');
    });

    it('3. Host de loja reescreve rota para /loja-site/<slug>', () => {
      const req = new NextRequest('http://localhost:3000/', {
        headers: { host: 'otica1.localhost:3000' },
      });
      const res = middleware(req);
      expect(res.status).toBe(200);
      const rewriteUrl = res.headers.get('x-middleware-rewrite');
      expect(rewriteUrl).toBeTruthy();
      expect(rewriteUrl).toContain('/loja-site/otica1');
    });

    it('3b. Host de loja preserva caminho secundario em /loja-site/<slug>/...', () => {
      const req = new NextRequest('http://localhost:3000/produtos', {
        headers: { host: 'otica1.localhost:3000' },
      });
      const res = middleware(req);
      expect(res.status).toBe(200);
      const rewriteUrl = res.headers.get('x-middleware-rewrite');
      expect(rewriteUrl).toBeTruthy();
      expect(rewriteUrl).toContain('/loja-site/otica1/produtos');
    });

    it('4. Host desconhecido devolve status 404', () => {
      const req = new NextRequest('http://localhost:3000/', {
        headers: { host: 'dominio-estranho.com' },
      });
      const res = middleware(req);
      expect(res.status).toBe(404);
    });
  });
});
