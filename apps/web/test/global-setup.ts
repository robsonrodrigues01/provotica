import { subirServidor, limparRelogioTeste, type Servidor } from './helpers/servidor';

let servidor: Servidor | null = null;

export async function setup() {
  limparRelogioTeste();
  const porta = Number(process.env.TEST_PORT || 3100);
  const storageUrl = `http://app.localhost:${porta}/api/arquivos`;
  process.env.STORAGE_PUBLIC_BASE_URL = storageUrl;
  // Falha com mensagem clara (e o final do log do servidor) se nao conseguir subir.
  servidor = await subirServidor({
    porta,
    env: { STORAGE_PUBLIC_BASE_URL: storageUrl },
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
