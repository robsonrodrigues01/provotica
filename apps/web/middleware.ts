import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { validarSlug } from '@provotica/shared';
import { resolverDestinoHost } from './lib/host';

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Ignorar arquivos estaticos e internos do Next.js
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname.includes('.')
  ) {
    return NextResponse.next();
  }

  const host =
    request.headers.get('x-forwarded-host') ||
    request.headers.get('host') ||
    request.headers.get('Host') ||
    request.nextUrl.host;
  const destino = resolverDestinoHost(host, request.nextUrl.searchParams);
  const cabecalhosCatalogo = new Headers(request.headers);
  cabecalhosCatalogo.delete('x-catalogo-prefixo');

  if (destino.tipo === 'marketing' && host.split(':')[0].toLowerCase().endsWith('.vercel.app')) {
    const loja = pathname.match(/^\/lojas\/([a-z0-9-]{3,50})(\/p\/[a-zA-Z0-9-]+)?\/?$/);
    if (loja && validarSlug(loja[1]).valido) {
      const [, slug, detalhe = ''] = loja;
      const url = request.nextUrl.clone();
      url.pathname = `/loja-site/${slug}${detalhe}`;
      cabecalhosCatalogo.set('x-catalogo-prefixo', `/lojas/${slug}`);
      return NextResponse.rewrite(url, { request: { headers: cabecalhosCatalogo } });
    }
  }

  if (destino.tipo === 'redirecionar_app') {
    const url = request.nextUrl.clone();
    const hostAtual = host || request.nextUrl.host;
    url.host = hostAtual.replace(/^painel\./i, 'app.');
    return NextResponse.redirect(url, 307);
  }

  if (destino.tipo === 'loja') {
    if (pathname.startsWith('/loja-site')) {
      return NextResponse.next();
    }
    const caminhoLoja = pathname === '/' ? '' : pathname;
    const url = request.nextUrl.clone();
    url.pathname = `/loja-site/${destino.slug}${caminhoLoja}`;
    return NextResponse.rewrite(url, { request: { headers: cabecalhosCatalogo } });
  }

  const caminhoDoPainel = pathname === '/painel' || pathname.startsWith('/painel/');
  if (destino.tipo === 'painel' || (destino.tipo === 'marketing' && caminhoDoPainel)) {
    const requestHeaders = new Headers(request.headers);
    const pathnameFinal = pathname === '/' ? '/painel' : pathname;
    requestHeaders.set('x-pathname', pathnameFinal);

    if (pathname === '/') {
      const url = request.nextUrl.clone();
      url.pathname = '/painel';
      return NextResponse.rewrite(url, {
        request: {
          headers: requestHeaders,
        },
      });
    }
    return NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    });
  }

  if (destino.tipo === 'marketing') {
    return NextResponse.next({ request: { headers: cabecalhosCatalogo } });
  }

  return new NextResponse('Host nao reconhecido', { status: 404 });
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
