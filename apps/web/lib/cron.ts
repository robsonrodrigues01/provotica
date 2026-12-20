import { timingSafeEqual } from 'node:crypto';

/** Rotas /api/cron/*: exige `Authorization: Bearer <CRON_SECRET>`. Sem o segredo configurado, recusa tudo. */
export function cronAutorizado(request: Request): boolean {
  const recebido = Buffer.from(request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1] ?? '');
  const esperado = Buffer.from(process.env.CRON_SECRET || '');
  return esperado.length > 0 && recebido.length === esperado.length && timingSafeEqual(recebido, esperado);
}
