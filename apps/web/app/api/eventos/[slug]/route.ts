import type { NextRequest } from 'next/server';
import { validarSlug } from '@provotica/shared';
import { registrarEventoPublico } from '@/lib/eventos-catalogo';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || request.nextUrl.host;
  if (!host.split(':')[0].toLowerCase().endsWith('.vercel.app') || !validarSlug(slug).valido) {
    return new Response('Loja não encontrada', { status: 404 });
  }
  return registrarEventoPublico(request, slug);
}
