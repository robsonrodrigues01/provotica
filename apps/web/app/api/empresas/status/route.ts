import { consultarStatusServicos } from '@/lib/empresas-status';

export const dynamic = 'force-dynamic';

export async function GET() {
  const relatorio = await consultarStatusServicos();
  return Response.json(relatorio, {
    status: 200,
    headers: { 'Cache-Control': 'no-store' },
  });
}
