import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export interface Servidor {
  porta: number;
  baseUrl: string;
  parar: () => Promise<void>;
}

export const CAMINHO_RELOGIO_TESTE = '/tmp/provotica-relogio-teste.txt';
export const CAMINHO_LOG_SERVIDOR = '.test-server.log';

export function definirRelogioTeste(data: Date | string | null): void {
  try {
    if (!data) {
      if (fs.existsSync(CAMINHO_RELOGIO_TESTE)) {
        fs.unlinkSync(CAMINHO_RELOGIO_TESTE);
      }
    } else {
      const iso = typeof data === 'string' ? data : data.toISOString();
      fs.writeFileSync(CAMINHO_RELOGIO_TESTE, iso, 'utf-8');
    }
  } catch (err) {
    console.error('Erro ao definir relogio de teste:', err);
  }
}

export function limparRelogioTeste(): void {
  definirRelogioTeste(null);
}

function portaAberta(porta: number): Promise<boolean> {
  return new Promise((resolve) => {
    const s = new net.Socket();
    s.setTimeout(800);
    s.on('connect', () => { s.destroy(); resolve(true); });
    s.on('timeout', () => { s.destroy(); resolve(false); });
    s.on('error', () => { s.destroy(); resolve(false); });
    s.connect(porta, '127.0.0.1');
  });
}

/**
 * Sobe um servidor Next de teste (next dev) numa porta propria, com o armazenamento local forcado.
 * Nunca reaproveita um servidor que ja esteja na porta: isso evitaria testar com o armazenamento real.
 * Se nao ficar pronto, falha com uma mensagem clara e o final do log do servidor.
 */
export async function subirServidor(opcoes: {
  porta: number;
  env?: Record<string, string>;
  timeoutMs?: number;
}): Promise<Servidor> {
  const { porta, env = {}, timeoutMs = 120_000 } = opcoes;

  if (await portaAberta(porta)) {
    throw new Error(
      `A porta ${porta} ja esta em uso por outro processo. Feche-o ou defina TEST_PORT com outra porta ` +
        `(o teste sobe o proprio servidor e nao reaproveita um existente).`,
    );
  }

  const cwd = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  const linhas: string[] = [];
  // Log completo da rodada em apps/web/.test-server.log, para investigar um 500 depois que o teste falha.
  const log = fs.createWriteStream(path.join(cwd, CAMINHO_LOG_SERVIDOR), { flags: 'w' });
  const guardar = (buf: Buffer) => {
    log.write(buf);
    for (const l of buf.toString().split('\n')) {
      if (l.trim()) linhas.push(l);
    }
    while (linhas.length > 40) linhas.shift();
  };

  // O predev do package.json nao roda aqui: copia a landing (public/demo) como o dev e o build fazem.
  execFileSync('node', ['scripts/copiar-demo.mjs'], { cwd, stdio: 'ignore' });

  const proc: ChildProcess = spawn('npx', ['next', 'dev', '-p', String(porta)], {
    cwd,
    stdio: 'pipe',
    detached: true,
    env: {
      ...process.env,
      PORT: String(porta),
      STORAGE_DRIVER: 'local',
      STORAGE_PUBLIC_BASE_URL: process.env.STORAGE_PUBLIC_BASE_URL || `http://app.localhost:${porta}/api/arquivos`,
      NEXT_DIST_DIR: process.env.NEXT_DIST_DIR || '.next-test',
      BILLING_GATEWAY: process.env.BILLING_GATEWAY || 'simulado',
      ABACATEPAY_WEBHOOK_SECRET: process.env.ABACATEPAY_WEBHOOK_SECRET || 'segredo-de-teste',
      CRON_SECRET: process.env.CRON_SECRET || 'cron-de-teste',
      BILLING_RELOGIO_TESTE: process.env.BILLING_RELOGIO_TESTE || CAMINHO_RELOGIO_TESTE,
      ...env,
    },
  });
  proc.stdout?.on('data', guardar);
  proc.stderr?.on('data', guardar);
  let saiu: number | null = null;
  proc.on('exit', (c) => { saiu = c ?? -1; });

  const parar = async () => {
    limparRelogioTeste();
    try {
      if (proc.pid) process.kill(-proc.pid, 'SIGTERM');
    } catch {
      try { proc.kill('SIGTERM'); } catch { /* ignora */ }
    }
  };

  const limite = Date.now() + timeoutMs;
  while (Date.now() < limite) {
    if (saiu !== null) {
      throw new Error(`O servidor de teste (next dev, porta ${porta}) encerrou com codigo ${saiu}. Ultimas linhas:\n${linhas.join('\n')}`);
    }
    try {
      const res = await fetch(`http://127.0.0.1:${porta}/`, { headers: { Host: `app.localhost:${porta}` } });
      if (res.status < 500) {
        return { porta, baseUrl: `http://127.0.0.1:${porta}`, parar };
      }
    } catch {
      // ainda subindo
    }
    await new Promise((r) => setTimeout(r, 700));
  }
  await parar();
  throw new Error(
    `O servidor de teste (next dev, porta ${porta}) nao ficou pronto em ${Math.round(timeoutMs / 1000)} s. ` +
      `Ultimas linhas do servidor (log completo em apps/web/${CAMINHO_LOG_SERVIDOR}):\n${linhas.join('\n')}`,
  );
}
