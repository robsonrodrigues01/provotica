import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { garantirBancoDeTeste } from '@provotica/db';
import { subirServidor, limparRelogioTeste, type Servidor } from './helpers/servidor';

let servidor: Servidor | null = null;

export async function setup() {
  // Os testes do app gravam no banco: recusa a branch de producao do Neon.
  try {
    process.loadEnvFile(fileURLToPath(new URL('../../../.env.local', import.meta.url)));
  } catch {
    // sem .env.local
  }
  garantirBancoDeTeste();
  limparRelogioTeste();
  // O servidor de teste chama Next diretamente, sem executar o predev do pacote.
  const prepararProvador = fileURLToPath(new URL('../../../tools/copiar-assets-tryon.mjs', import.meta.url));
  execFileSync(process.execPath, [prepararProvador, '--sem-modelo-cabelo'], { stdio: 'inherit' });
  const porta = Number(process.env.TEST_PORT || 3100);
  const storageUrl = `http://app.localhost:${porta}/api/arquivos`;
  process.env.STORAGE_PUBLIC_BASE_URL = storageUrl;
  // Falha com mensagem clara (e o final do log do servidor) se nao conseguir subir.
  servidor = await subirServidor({
    porta,
    env: {
      STORAGE_PUBLIC_BASE_URL: storageUrl,
      // As suítes HTTP existentes exercitam a geração de 3D e a compra de créditos.
      GERAR_3D_HABILITADO: 'sim',
      // Leads e contatos de teste nunca viram e-mail de verdade.
      RESEND_API_KEY: '',
    },
  });
  // Aquece as rotas (o next dev compila na primeira chamada) para os testes nao estourarem tempo.
  const rotas = [
    '/',
    '/entrar',
    '/cadastro',
    '/painel',
    '/painel/configuracoes',
    '/painel/contratar',
    '/painel/plano-e-cobranca',
    '/api/slug?valor=aquecer',
    '/api/produtos',
    '/api/configuracoes',
    '/api/arquivos/x',
    '/api/upload/solicitar',
    '/api/cadastro',
    '/api/endereco',
    '/api/billing/estado',
  ];
  for (const r of rotas) {
    try {
      await fetch(`http://127.0.0.1:${porta}${r}`, { headers: { Host: `app.localhost:${porta}`, Origin: 'http://app.localhost:3000' }, redirect: 'manual' });
    } catch {
      // aquecimento e so uma otimizacao
    }
  }
  process.env.TEST_SERVER_PORT = String(porta);
}

export async function teardown() {
  limparRelogioTeste();
  if (servidor) await servidor.parar();
}
