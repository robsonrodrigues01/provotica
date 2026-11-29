import { headers } from 'next/headers';

export async function prefixoDoCatalogo(slug: string): Promise<string> {
  const esperado = `/lojas/${slug}`;
  return (await headers()).get('x-catalogo-prefixo') === esperado ? esperado : '';
}
