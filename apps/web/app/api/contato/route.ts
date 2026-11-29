import { urlSite } from '@provotica/shared';
import { configuracaoContato } from '@/lib/contato';
import { criarLimitador } from '@/lib/eventos-guarda';

const LIMITE_BYTES = 16_384;
// Limites por instância. A cota do provedor continua sendo o limite global do serviço.
const porIp = criarLimitador({ janelaMs: 60_000, max: 3 });
const total = criarLimitador({ janelaMs: 60_000, max: 20 });

function erro(status: number, mensagem: string) {
  return Response.json({ mensagem }, {
    status,
    ...(status === 429 ? { headers: { 'Retry-After': '60' } } : {}),
  });
}

async function lerCorpo(request: Request): Promise<unknown> {
  if (Number(request.headers.get('content-length')) > LIMITE_BYTES) throw new RangeError();
  const leitor = request.body?.getReader();
  if (!leitor) throw new SyntaxError();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let texto = '';
  try {
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > LIMITE_BYTES) {
        void leitor.cancel().catch(() => {});
        throw new RangeError();
      }
      texto += decoder.decode(value, { stream: true });
    }
    return JSON.parse(texto + decoder.decode());
  } finally {
    leitor.releaseLock();
  }
}

export async function POST(request: Request) {
  const origem = request.headers.get('origin');
  if (!origem || (origem !== new URL(request.url).origin && origem !== new URL(urlSite()).origin)) {
    return erro(403, 'Envie a mensagem pela página de contato da Provótica.');
  }

  const config = configuracaoContato();
  if (!config) return erro(503, 'O envio pelo formulário ainda não está disponível.');
  if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
    return erro(415, 'Formato de mensagem inválido.');
  }

  let corpo: unknown;
  try {
    corpo = await lerCorpo(request);
  } catch (falha) {
    return falha instanceof RangeError
      ? erro(413, 'A mensagem ultrapassa o limite de tamanho.')
      : erro(400, 'Não foi possível ler a mensagem.');
  }
  if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) {
    return erro(400, 'Confira os campos do formulário.');
  }

  const campos = corpo as Record<string, unknown>;
  const regras = { nome: 100, email: 254, otica: 120, whatsapp: 30, lojas: 12, mensagem: 3000 };
  const valores: Record<string, string> = {};
  for (const [campo, maximo] of Object.entries(regras)) {
    const valor = campos[campo] ?? '';
    if (typeof valor !== 'string' || valor.length > maximo) {
      return erro(400, 'Confira os campos e os limites de tamanho.');
    }
    valores[campo] = valor.trim();
  }
  const { nome, email, otica, whatsapp, lojas, mensagem } = valores;
  if (!nome || !mensagem || !/^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]+$/.test(email)) {
    return erro(400, 'Informe seu nome, um e-mail válido e a mensagem.');
  }

  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'sem-ip';
  if (!porIp.consumir(ip) || !total.consumir('contato')) {
    return erro(429, 'Muitas mensagens agora. Tente novamente em um minuto.');
  }

  const linhas = [
    `Nome: ${nome}`, `E-mail: ${email}`,
    otica && `Loja: ${otica}`, whatsapp && `WhatsApp: ${whatsapp}`,
    lojas && `Quantidade de lojas: ${lojas}`,
  ].filter(Boolean);

  try {
    const resposta = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.chave}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: config.remetente, to: config.destino, reply_to: email,
        subject: 'Contato pelo site da Provótica',
        text: `${linhas.join('\n')}\n\n${mensagem}`,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (resposta.ok) return Response.json({ mensagem: 'Recebemos sua mensagem.' });
  } catch {
    // Não registrar o conteúdo da mensagem nem detalhes do provedor.
  }
  return erro(502, 'Não foi possível enviar a mensagem. Tente novamente.');
}
