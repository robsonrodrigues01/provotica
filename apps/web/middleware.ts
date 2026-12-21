import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { caminhoSeguroAposLogin, validarSlug } from '@provotica/shared';
import { resolverDestinoHost } from './lib/host';

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Ignorar arquivos internos do Next.js e chamadas diretas de API (/api/*)
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api/')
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

  // Ignorar arquivos estaticos, exceto /v1.js no host embed.* e paths da API em api.*
  if (
    pathname.includes('.') &&
    destino.tipo !== 'api' &&
    !(destino.tipo === 'embed' && pathname === '/v1.js')
  ) {
    return NextResponse.next();
  }

  // O login precisa permanecer na mesma origem do cookie do console.
  if (destino.tipo === 'console' && ['/entrar', '/esqueci-senha', '/verificar-email', '/cadastro'].includes(pathname)) {
    if (pathname === '/entrar' && !/^\/console(\/|\?|$)/.test(caminhoSeguroAposLogin(request.nextUrl.searchParams.get('proximo'), ''))) {
      const login = request.nextUrl.clone();
      login.searchParams.set('proximo', '/console');
      return NextResponse.redirect(login);
    }
    return NextResponse.next();
  }

  if (destino.tipo === 'api') {
    const url = request.nextUrl.clone();
    if (pathname === '/') {
      url.pathname = '/api/v1';
    } else if (pathname === '/v1' || pathname.startsWith('/v1/')) {
      url.pathname = `/api${pathname}`;
    } else {
      url.pathname = `/api/v1${pathname}`;
    }
    return NextResponse.rewrite(url, { request: { headers: cabecalhosCatalogo } });
  }

  if (
    destino.tipo === 'empresas' ||
    destino.tipo === 'docs' ||
    destino.tipo === 'console' ||
    destino.tipo === 'embed' ||
    destino.tipo === 'interno'
  ) {
    // As superficies publicas se linkam por caminho (/docs, /empresas/*): nao prefixar de novo.
    const jaPrefixado = [destino.prefixo, '/empresas', '/docs', '/console'].some(
      (p) => pathname === p || pathname.startsWith(`${p}/`),
    );
    const pathnameFinal = jaPrefixado
      ? pathname
      : pathname === '/'
        ? destino.prefixo
        : `${destino.prefixo}${pathname}`;

    const requestHeaders = new Headers(cabecalhosCatalogo);
    requestHeaders.set('x-pathname', pathnameFinal);

    if (jaPrefixado) {
      return NextResponse.next({ request: { headers: requestHeaders } });
    }

    const url = request.nextUrl.clone();
    url.pathname = pathnameFinal;
    return NextResponse.rewrite(url, { request: { headers: requestHeaders } });
  }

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
