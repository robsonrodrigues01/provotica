// Testes que nao tratam de cobranca precisam de lojas com acesso liberado:
// loja sem assinatura paga fica bloqueada (painel) e "indisponivel" (catalogo).
export async function liberarLojaParaTeste(sql: any, lojaId: string): Promise<void> {
  await sql`
    INSERT INTO assinaturas (
      loja_id, plano_id, forma_pagamento, status,
      periodo_inicio, periodo_fim, creditos_plano_entregues
    )
    VALUES (
      ${lojaId}::uuid, 'ilimitado', 'cortesia', 'ativa',
      now(), now() + interval '100 years', true
    )
    ON CONFLICT (loja_id) DO UPDATE SET
      plano_id = 'ilimitado', forma_pagamento = 'cortesia', status = 'ativa',
      periodo_inicio = now(), periodo_fim = now() + interval '100 years',
      cancelar_no_fim_do_ciclo = false, creditos_plano_entregues = true
  `;
}
