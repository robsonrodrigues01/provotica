import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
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
    return NextResponse.rewrite(url);
  }

  if (destino.tipo === 'painel') {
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
    // A landing comercial e estatica, copiada de apps/comercial para public/demo.
    // O Next tira a barra final de /demo/, entao o endereco vai direto ao index.html.
    if (pathname === '/' || pathname === '/demo' || pathname === '/demo/') {
      const url = request.nextUrl.clone();
      url.pathname = '/demo/index.html';
      return NextResponse.redirect(url, 307);
    }
    return NextResponse.next();
  }

  return new NextResponse('Host nao reconhecido', { status: 404 });
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
