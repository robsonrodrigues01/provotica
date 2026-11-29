import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '../app/api/contato/route';

const origem = 'https://provotica.vercel.app';
const dados = { nome: 'Pessoa de teste', email: 'retorno@example.test', mensagem: 'Quero conhecer o plano Vitrine.' };
let origemTeste = 0;

function enviar(body: unknown, origin = origem, ip = `teste-${++origemTeste}`) {
  return POST(new Request(`${origem}/api/contato`, {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json', 'x-forwarded-for': ip },
    body: JSON.stringify(body),
  }));
}

describe('envio do formulário de contato', () => {
  const fetchResend = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubEnv('RESEND_API_KEY', 'teste-sem-envio-real');
    vi.stubEnv('EMAIL_FROM', 'Provótica <teste@example.test>');
    vi.stubEnv('CONTATO_EMAIL_DESTINO', 'vendas@example.test');
    fetchResend.mockReset().mockResolvedValue(Response.json({ id: 'envio-simulado' }));
    vi.stubGlobal('fetch', fetchResend);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('envia texto ao destinatário configurado e permite responder ao remetente do formulário', async () => {
    const res = await enviar(dados);
    expect(res.status).toBe(200);
    expect(fetchResend).toHaveBeenCalledOnce();
    const [url, parametros] = fetchResend.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(JSON.parse(String(parametros?.body))).toMatchObject({
      to: 'vendas@example.test',
      reply_to: 'retorno@example.test',
      text: expect.stringContaining(dados.mensagem),
    });
  });

  it('não tenta enviar sem configuração de vendas', async () => {
    vi.stubEnv('CONTATO_EMAIL_DESTINO', undefined);
    expect((await enviar(dados)).status).toBe(503);
    expect(fetchResend).not.toHaveBeenCalled();
  });

  it('rejeita origem diferente, e-mail inválido e texto excedente sem chamar o provedor', async () => {
    expect((await enviar(dados, 'https://outro.example')).status).toBe(403);
    expect((await enviar({ ...dados, email: 'invalido' })).status).toBe(400);
    expect((await enviar({ ...dados, mensagem: 'a'.repeat(3001) })).status).toBe(400);
    expect((await enviar({ ...dados, mensagem: 'a'.repeat(17000) })).status).toBe(413);
    expect(fetchResend).not.toHaveBeenCalled();
  });

  it('não confirma entrega quando o serviço de envio responde com erro', async () => {
    fetchResend.mockResolvedValue(new Response('erro interno do provedor', { status: 503 }));
    const res = await enviar(dados);
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain('erro interno do provedor');
  });

  it('limita envios repetidos da mesma origem', async () => {
    const ip = `teste-${++origemTeste}`;
    for (let i = 0; i < 3; i++) expect((await enviar(dados, origem, ip)).status).toBe(200);
    expect((await enviar(dados, origem, ip)).status).toBe(429);
    expect(fetchResend).toHaveBeenCalledTimes(3);
  });
});
