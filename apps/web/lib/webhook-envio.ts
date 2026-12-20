// Envio de um webhook para um endereco informado pelo cliente: assinatura HMAC e protecao contra SSRF.

import { createHmac } from 'node:crypto';
import dns from 'node:dns';
import https from 'node:https';
import net, { type LookupFunction } from 'node:net';

const TIMEOUT_MS = 10_000;

const PRIVADOS_V4 = new net.BlockList();
for (const faixa of [
  '0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16', '172.16.0.0/12', '192.0.0.0/24',
  '192.0.2.0/24', '192.88.99.0/24', '192.168.0.0/16', '198.18.0.0/15', '198.51.100.0/24', '203.0.113.0/24',
  '224.0.0.0/4', '240.0.0.0/4',
]) {
  const [rede, bits] = faixa.split('/');
  PRIVADOS_V4.addSubnet(rede, Number(bits), 'ipv4');
}
// Em IPv6 so 2000::/3 e publico; dentro dele, Teredo, documentacao e 6to4 podem levar a enderecos internos.
const PUBLICOS_V6 = new net.BlockList();
PUBLICOS_V6.addSubnet('2000::', 3, 'ipv6');
const PRIVADOS_V6 = new net.BlockList();
PRIVADOS_V6.addSubnet('2001::', 23, 'ipv6');
PRIVADOS_V6.addSubnet('2001:db8::', 32, 'ipv6');
PRIVADOS_V6.addSubnet('2002::', 16, 'ipv6');
PRIVADOS_V6.addSubnet('3fff::', 20, 'ipv6');

export function enderecoPublico(ip: string): boolean {
  if (net.isIPv4(ip)) return !PRIVADOS_V4.check(ip, 'ipv4');
  return net.isIPv6(ip) && PUBLICOS_V6.check(ip, 'ipv6') && !PRIVADOS_V6.check(ip, 'ipv6');
}

const hostDaUrl = (url: URL) => url.hostname.replace(/^\[|\]$/g, '');

/** Confere o que da para saber sem DNS. O endereco resolvido e conferido de novo em cada envio. */
export function validarUrlWebhook(valor: string): URL | null {
  if (valor.length > 2048 || !URL.canParse(valor)) return null;
  const url = new URL(valor);
  const host = hostDaUrl(url);
  if (url.protocol !== 'https:' || url.username || url.password) return null;
  if (net.isIP(host) ? !enderecoPublico(host) : !host.includes('.') || /(^|\.)(localhost|local|internal)\.?$/.test(host)) return null;
  url.hash = '';
  return url;
}

/** Cabecalho Provotica-Signature: HMAC-SHA256 de `${t}.${corpo}`. */
export function assinarWebhook(segredo: string, corpo: string, t: number): string {
  return `t=${t},v1=${createHmac('sha256', segredo).update(`${t}.${corpo}`).digest('hex')}`;
}

/** `erro` e um codigo fechado: o texto da rede ou da resposta do cliente nunca e guardado nem mostrado. */
export interface ResultadoEnvio {
  httpStatus: number | null;
  erro: 'resposta_nao_2xx' | 'endereco_bloqueado' | 'tempo_esgotado' | 'falha_de_conexao' | null;
}

const bloqueado = () => Object.assign(new Error('endereco_bloqueado'), { code: 'ENDERECO_BLOQUEADO' });

/** `rede` existe para o teste apontar para um servidor https local; o app sempre usa o padrao. */
export function enviarWebhook(
  destino: string,
  corpo: string,
  segredo: string,
  rede: { permitido?: (ip: string) => boolean; ca?: string; timeoutMs?: number } = {},
): Promise<ResultadoEnvio> {
  const permitido = rede.permitido ?? enderecoPublico;
  // A conexao usa exatamente os enderecos conferidos aqui: trocar o DNS entre a checagem e o uso nao adianta.
  const lookup: LookupFunction = (host, opcoes, cb) => {
    dns.lookup(host, { ...opcoes, all: true }, (err, lista) => {
      if (err) return cb(err, '', 0);
      if (lista.length === 0 || !lista.every((e) => permitido(e.address))) return cb(bloqueado(), '', 0);
      if (opcoes.all) return cb(null, lista);
      cb(null, lista[0].address, lista[0].family);
    });
  };

  return new Promise((resolve) => {
    const falhar = (err: NodeJS.ErrnoException) =>
      resolve({
        httpStatus: null,
        erro:
          err.code === 'ENDERECO_BLOQUEADO'
            ? 'endereco_bloqueado'
            : err.name === 'AbortError' || err.name === 'TimeoutError'
              ? 'tempo_esgotado'
              : 'falha_de_conexao',
      });
    const url = new URL(destino);
    const host = hostDaUrl(url);
    // Com IP literal o Node nao chama o lookup.
    if (url.protocol !== 'https:' || (net.isIP(host) && !permitido(host))) return falhar(bloqueado());

    // https.request nao segue redirecionamento: um 3xx conta como falha.
    const req = https.request(
      url,
      {
        method: 'POST',
        agent: false,
        lookup,
        ca: rede.ca,
        signal: AbortSignal.timeout(rede.timeoutMs ?? TIMEOUT_MS),
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(corpo),
          'User-Agent': 'Provotica-Webhooks/1',
          'Provotica-Signature': assinarWebhook(segredo, corpo, Math.floor(Date.now() / 1000)),
        },
      },
      (res) => {
        const httpStatus = res.statusCode ?? 0;
        resolve({ httpStatus, erro: httpStatus >= 200 && httpStatus < 300 ? null : 'resposta_nao_2xx' });
        res.destroy();
      },
    );
    req.on('error', falhar);
    req.end(corpo);
  });
}
