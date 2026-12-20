import {
  calcularProgressoOnboarding,
  urlCatalogo,
  type EstadoOnboarding,
} from '@provotica/shared';

export function montarOnboarding(params: {
  loja: { id: string; nome: string; slug: string; whatsapp: string };
  usuario: { email: string; emailVerified?: boolean };
  configuracoes: { layout: string; corPrincipal: string };
  onboarding: EstadoOnboarding;
  /** A vitrine está acessível ao público (plano em dia ou dentro da tolerância). */
  lojaPodeIrAoAr: boolean;
}) {
  const { loja, usuario, configuracoes, onboarding, lojaPodeIrAoAr } = params;
  return {
    ok: true,
    loja: {
      id: loja.id,
      nome: loja.nome,
      slug: loja.slug,
      whatsapp: loja.whatsapp,
      endereco: `${loja.slug}.provotica.com.br`,
      urlLoja: urlCatalogo(loja.slug),
    },
    usuario: { email: usuario.email, emailVerificado: Boolean(usuario.emailVerified) },
    configuracoes: { layout: configuracoes.layout, corPrincipal: configuracoes.corPrincipal },
    lojaPodeIrAoAr,
    onboarding,
    progresso: calcularProgressoOnboarding(onboarding),
  };
}

export type DadosOnboarding = ReturnType<typeof montarOnboarding>;
