import {
  registrarLeadEmpresa,
  type LeadEmpresaRegistrado,
  type NovoLeadEmpresa,
} from '@provotica/db';
import { configuracaoContato } from './contato';
import { criarLimitador } from './eventos-guarda';

const LIMITE_BYTES = 16_384;
const EMAIL_REGEX = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]+$/;

const LIMITES_CAMPOS = {
  nome: 120,
  email: 254,
  empresa: 160,
  cargo: 120,
  volumeSkus: 80,
  numeroLojas: 80,
  plataforma: 80,
  objetivo: 3000,
} as const;

type CampoTexto = keyof typeof LIMITES_CAMPOS;

function erro(status: number, mensagem: string) {
  return Response.json(
    { mensagem },
    {
      status,
      ...(status === 429 ? { headers: { 'Retry-After': '60' } } : {}),
    },
  );
}

async function lerCorpoJson(request: Request): Promise<unknown> {
  if (Number(request.headers.get('content-length')) > LIMITE_BYTES) {
    throw new RangeError();
  }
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

async function notificarVendasOpcional(lead: NovoLeadEmpresa, leadId: string): Promise<void> {
  const config = configuracaoContato();
  if (!config) return;
  try {
    const linhas = [
      `Lead B2B #${leadId}`,
      `Nome: ${lead.nome}`,
      `E-mail: ${lead.email}`,
      `Empresa: ${lead.empresa}`,
      `Cargo: ${lead.cargo}`,
      `Volume de SKUs: ${lead.volumeSkus}`,
      `Número de lojas: ${lead.numeroLojas}`,
      `Plataforma: ${lead.plataforma}`,
      '',
      lead.objetivo,
    ];
    const resposta = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.chave}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: config.remetente,
        to: config.destino,
        reply_to: lead.email,
        subject: `Lead comercial B2B — ${lead.empresa}`,
        text: linhas.join('\n'),
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!resposta.ok) console.error(`Lead ${leadId} gravado, mas o aviso por e-mail falhou (${resposta.status}).`);
  } catch {
    console.error(`Lead ${leadId} gravado, mas o aviso por e-mail falhou.`);
  }
}

export interface OpcoesHandlerVendas {
  persistirLead?: (lead: NovoLeadEmpresa) => Promise<LeadEmpresaRegistrado>;
  maxPorIp?: number;
  maxGlobal?: number;
}

export function criarHandlerVendas(opcoes: OpcoesHandlerVendas = {}) {
  const persistirLead = opcoes.persistirLead ?? registrarLeadEmpresa;
  const porIp = criarLimitador({ janelaMs: 60_000, max: opcoes.maxPorIp ?? 5 });
  const total = criarLimitador({ janelaMs: 60_000, max: opcoes.maxGlobal ?? 30 });

  return async function POST(request: Request): Promise<Response> {
    if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
      return erro(415, 'Formato de mensagem inválido.');
    }

    let corpo: unknown;
    try {
      corpo = await lerCorpoJson(request);
    } catch (falha) {
      return falha instanceof RangeError
        ? erro(413, 'O pedido ultrapassa o limite de tamanho.')
        : erro(400, 'Não foi possível ler os dados enviados.');
    }

    if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) {
      return erro(400, 'Confira os campos do formulário.');
    }

    const campos = corpo as Record<string, unknown>;
    const valores = {} as Record<CampoTexto, string>;

    for (const [campo, maximo] of Object.entries(LIMITES_CAMPOS) as [CampoTexto, number][]) {
      const bruto = campos[campo];
      if (typeof bruto !== 'string') {
        return erro(400, 'Preencha todos os campos obrigatórios do formulário.');
      }
      const limpo = bruto.trim();
      if (!limpo || limpo.length > maximo) {
        return erro(400, 'Confira os campos obrigatórios e os limites de tamanho.');
      }
      valores[campo] = limpo;
    }

    const emailNormalizado = valores.email.toLowerCase();
    if (!EMAIL_REGEX.test(emailNormalizado)) {
      return erro(400, 'Informe um e-mail corporativo válido.');
    }

    if (campos.consentimento !== true) {
      return erro(400, 'Confirme o consentimento para contato comercial.');
    }

    const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'sem-ip';
    if (!porIp.consumir(ip) || !total.consumir('empresas-vendas')) {
      return erro(429, 'Muitos envios agora. Tente novamente em um minuto.');
    }

    const lead: NovoLeadEmpresa = {
      nome: valores.nome,
      email: emailNormalizado,
      empresa: valores.empresa,
      cargo: valores.cargo,
      volumeSkus: valores.volumeSkus,
      numeroLojas: valores.numeroLojas,
      plataforma: valores.plataforma,
      objetivo: valores.objetivo,
      consentimento: true,
    };

    try {
      const salvo = await persistirLead(lead);
      // Aguardado: na Vercel o trabalho solto pode morrer com a resposta. Nunca lanca.
      await notificarVendasOpcional(lead, salvo.id);
      return Response.json(
        {
          id: salvo.id,
          criadoEm: salvo.criadoEm,
          mensagem: 'Recebemos seu pedido. Nossa equipe comercial entrará em contato em breve.',
        },
        { status: 201 },
      );
    } catch {
      return erro(503, 'Não foi possível registrar seu pedido agora. Tente novamente em instantes.');
    }
  };
}
