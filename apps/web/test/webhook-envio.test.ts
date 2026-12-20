// Envio de webhook: SSRF, assinatura e rede, contra um servidor https local com certificado proprio.
import { execFileSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import dns from 'node:dns';
import fs from 'node:fs';
import https from 'node:https';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { assinarWebhook, enderecoPublico, enviarWebhook, validarUrlWebhook } from '../lib/webhook-envio';

describe('destino do webhook', () => {
  it('so aceita endereco publico', () => {
    for (const ip of ['8.8.8.8', '2606:4700:4700::1111']) expect(enderecoPublico(ip)).toBe(true);
    for (const ip of [
      '127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.0.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1',
      '::1', '::', 'fe80::1', 'fd00:ec2::254', '::ffff:169.254.169.254', '::ffff:8.8.8.8', '64:ff9b::a00:1', '2002:7f00:1::', 'x',
    ]) {
      expect(enderecoPublico(ip), ip).toBe(false);
    }
  });

  it('recusa URL sem https, com credencial ou para dentro da rede', () => {
    expect(validarUrlWebhook('https://loja.com.br/hook?a=1#x')?.href).toBe('https://loja.com.br/hook?a=1');
    for (const url of [
      'http://loja.com.br', 'https://u:s@loja.com.br', 'https://localhost/x', 'https://a.localhost', 'https://metadata.google.internal',
      'https://127.0.0.1', 'https://2130706433', 'https://0x7f.1', 'https://[::1]', 'https://[::ffff:a9fe:a9fe]', 'file:///etc/passwd', 'x',
    ]) {
      expect(validarUrlWebhook(url), url).toBeNull();
    }
  });
});

describe('enviarWebhook', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'webhook-'));
  const recebidos: { url: string; corpo: string; assinatura: string }[] = [];
  let servidor: https.Server;
  let base = '';
  let ca = '';

  beforeAll(async () => {
    const [chave, cert] = [path.join(dir, 'k.pem'), path.join(dir, 'c.pem')];
    execFileSync('openssl', [
      'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=localhost',
      '-addext', 'subjectAltName=DNS:localhost', '-keyout', chave, '-out', cert,
    ], { stdio: 'ignore' });
    ca = fs.readFileSync(cert, 'utf8');
    servidor = https.createServer({ key: fs.readFileSync(chave), cert: ca }, async (req, res) => {
      let corpo = '';
      for await (const p of req) corpo += p;
      recebidos.push({ url: req.url!, corpo, assinatura: String(req.headers['provotica-signature']) });
      if (req.url === '/lento') return;
      if (req.url === '/redireciona') res.writeHead(302, { location: '/ok' });
      else res.writeHead(req.url === '/erro' ? 500 : 204);
      res.end();
    });
    await new Promise<void>((r) => servidor.listen(0, r));
    base = `https://localhost:${(servidor.address() as AddressInfo).port}`;
  });
  afterEach(() => vi.restoreAllMocks());
  afterAll(async () => {
    servidor.closeAllConnections();
    await new Promise((r) => servidor.close(r));
    fs.rmSync(dir, { recursive: true });
  });

  const enviar = (caminho: string, timeoutMs?: number) =>
    enviarWebhook(base + caminho, '{"a":"é"}', 'whsec_x', { permitido: () => true, ca, timeoutMs });

  it('entrega o corpo assinado sobre os bytes enviados', async () => {
    expect(await enviar('/ok')).toEqual({ httpStatus: 204, erro: null });
    const { corpo, assinatura } = recebidos.at(-1)!;
    const [, t, v1] = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(assinatura)!;
    expect(v1).toBe(createHmac('sha256', 'whsec_x').update(`${t}.${corpo}`).digest('hex'));
    expect(Math.abs(Date.now() / 1000 - Number(t))).toBeLessThan(10);
    expect(assinarWebhook('whsec_x', corpo, Number(t))).toBe(assinatura);
  });

  it('3xx e 5xx sao falha, e o redirecionamento nao e seguido', async () => {
    const antes = recebidos.length;
    expect(await enviar('/redireciona')).toEqual({ httpStatus: 302, erro: 'resposta_nao_2xx' });
    expect(await enviar('/erro')).toEqual({ httpStatus: 500, erro: 'resposta_nao_2xx' });
    expect(recebidos.slice(antes).map((r) => r.url)).toEqual(['/redireciona', '/erro']);
  });

  it('desiste do endpoint lento', async () => {
    expect(await enviar('/lento', 300)).toEqual({ httpStatus: null, erro: 'tempo_esgotado' });
  });

  it('certificado invalido e falha de conexao', async () => {
    expect(await enviarWebhook(`${base}/ok`, '{}', 's', { permitido: () => true })).toEqual({ httpStatus: null, erro: 'falha_de_conexao' });
  });

  it('bloqueia host que resolve para dentro da rede, mesmo misturado com um endereco publico', async () => {
    const antes = recebidos.length;
    const bloqueado = { httpStatus: null, erro: 'endereco_bloqueado' };
    expect(await enviarWebhook(`${base}/ok`, '{}', 's', { ca })).toEqual(bloqueado);
    expect(await enviarWebhook('https://169.254.169.254/latest', '{}', 's')).toEqual(bloqueado);
    vi.spyOn(dns, 'lookup').mockImplementation(((_h: string, _o: unknown, cb: (e: null, l: dns.LookupAddress[]) => void) =>
      cb(null, [{ address: '8.8.8.8', family: 4 }, { address: '127.0.0.1', family: 4 }])) as never);
    expect(await enviarWebhook('https://rebind.exemplo.com/', '{}', 's')).toEqual(bloqueado);
    expect(recebidos.length).toBe(antes);
  });
});
