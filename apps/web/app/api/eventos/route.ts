import type { NextRequest } from 'next/server';
import { registrarEventoPublico } from '@/lib/eventos-catalogo';

export const dynamic = 'force-dynamic';

export function HEAD() {
  return new Response(null, { status: 204 });
}

export function POST(request: NextRequest) {
  return registrarEventoPublico(request);
}
