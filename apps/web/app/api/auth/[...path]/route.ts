import { auth } from '@/lib/auth/server';
import { prefixarCookiesNeonAuth } from './cookies';

const handlers = auth.handler();

function ajustarCookiesEmDev(res: Response): Response {
  if (process.env.NODE_ENV === 'production') return res;

  const setCookies: string[] = (res.headers as any).getSetCookie?.() || [];
  if (setCookies.length === 0) {
    const single = res.headers.get('set-cookie');
    if (single) setCookies.push(single);
  }

  if (setCookies.length > 0) {
    res.headers.delete('set-cookie');
    for (const sc of setCookies) {
      // Remove flag Secure e prefixo __Secure- em desenvolvimento HTTP para navegadores locais
      const limpo = sc.replace(/;\s*Secure/gi, '').replaceAll('__Secure-neon-auth', 'neon-auth');
      res.headers.append('set-cookie', limpo);
    }
  }

  return res;
}

export async function GET(request: Request, context: any) {
  const cookie = request.headers.get('cookie');
  if (cookie && cookie.includes('neon-auth.')) {
    request.headers.set('cookie', prefixarCookiesNeonAuth(cookie));
  }
  const res = await handlers.GET(request, context);
  return ajustarCookiesEmDev(res);
}

export async function POST(request: Request, context: any) {
  const cookie = request.headers.get('cookie');
  if (cookie && cookie.includes('neon-auth.')) {
    request.headers.set('cookie', prefixarCookiesNeonAuth(cookie));
  }
  const res = await handlers.POST(request, context);
  return ajustarCookiesEmDev(res);
}
