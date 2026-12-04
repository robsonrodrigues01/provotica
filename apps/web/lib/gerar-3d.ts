// Flag única do "Gerar 3D" e da venda de pacotes de créditos de 3D (GERAR_3D_HABILITADO=sim liga).
// Sem a variável: desligado em produção (NODE_ENV=production, inclusive previews da Vercel), ligado em dev e testes.

export function gerar3dHabilitado(env: Record<string, string | undefined> = process.env): boolean {
  const v = env.GERAR_3D_HABILITADO?.trim().toLowerCase();
  if (v) return v === 'sim' || v === '1' || v === 'true';
  return env.NODE_ENV !== 'production';
}

/** Resposta das rotas de servidor quando a flag está desligada (nada é cobrado nem gerado). */
export const RECUSA_GERAR_3D = {
  erro: 'gerar_3d_indisponivel',
  mensagem: 'A geração de 3D e a compra de créditos de 3D ainda não estão disponíveis.',
} as const;
