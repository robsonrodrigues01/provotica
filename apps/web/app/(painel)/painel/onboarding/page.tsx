import React from 'react';
import { redirect } from 'next/navigation';
import { normalizarEstadoOnboarding } from '@provotica/shared';
import { obterConfiguracoes, obterOnboarding } from '@provotica/db';
import { exigirSessao } from '@/lib/sessao';
import { resolverLojaAtivaDoUsuario } from '@/lib/loja-da-sessao';
import { obterAcessoDaLoja } from '@/lib/billing';
import { montarOnboarding } from '@/lib/onboarding';
import { Assistente } from './assistente';
import '../painel-paginas.css';
import '../configuracoes/configuracoes.css';
import './onboarding.css';

export default async function OnboardingPage() {
  const sessao = await exigirSessao();
  const loja = await resolverLojaAtivaDoUsuario(sessao.usuario.id);
  if (!loja) redirect('/cadastro');

  const [configuracoes, bruto, { acesso }] = await Promise.all([
    obterConfiguracoes(loja.id),
    obterOnboarding(loja.id),
    obterAcessoDaLoja(loja.id),
  ]);

  return (
    <Assistente
      // Outra Loja ativa começa um assistente novo, sem herdar o estado da anterior.
      key={loja.id}
      inicial={montarOnboarding({
        loja,
        usuario: sessao.usuario,
        configuracoes,
        onboarding: normalizarEstadoOnboarding(bruto, { emailVerificado: sessao.usuario.emailVerified }),
        lojaPodeIrAoAr: acesso === 'liberado' || acesso === 'painel_bloqueado',
      })}
    />
  );
}
