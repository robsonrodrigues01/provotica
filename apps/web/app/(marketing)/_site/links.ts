import { urlCatalogo, urlPainel } from '@provotica/shared';

export const links = {
  inicio: '/',
  como: '/como-funciona',
  oticas: '/lojistas',
  precos: '/precos',
  duvidas: '/duvidas',
  contato: '/contato',
  demo: '/demo/provador.html',
  termos: '/termos',
  privacidade: '/privacidade',
  reembolso: '/reembolso',
  entrar: () => urlPainel('/entrar'),
  cadastro: () => urlPainel('/cadastro'),
  lojaExemplo: () => urlCatalogo('otica-demo'),
};

// Contatos de vendas: so aparecem quando configurados.
export function contatosVendas() {
  const whatsapp = process.env.NEXT_PUBLIC_WHATSAPP_VENDAS?.replace(/\D/g, '') || '';
  const email = process.env.NEXT_PUBLIC_EMAIL_VENDAS?.trim() || '';
  return {
    whatsapp,
    email,
    linkWhatsapp: whatsapp ? `https://wa.me/${whatsapp}` : '',
  };
}
