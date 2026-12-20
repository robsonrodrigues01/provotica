import { contatosVendas } from '@/app/(marketing)/_site/links';

export const SLUG_LOJA_EXEMPLO = 'otica-demo';

// A loja exemplo nao tem dono: quem clica em "Quero este" fala com vendas da Provotica.
export function whatsappDaLoja(slug: string, proprio: string): string {
  const { whatsapp } = contatosVendas();
  return slug === SLUG_LOJA_EXEMPLO && whatsapp ? whatsapp : proprio;
}
