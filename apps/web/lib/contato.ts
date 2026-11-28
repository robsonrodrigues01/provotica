export function configuracaoContato() {
  const chave = process.env.RESEND_API_KEY?.trim();
  const remetente = process.env.EMAIL_FROM?.trim();
  const destino = process.env.CONTATO_EMAIL_DESTINO?.trim();
  return chave && remetente && destino ? { chave, remetente, destino } : null;
}
