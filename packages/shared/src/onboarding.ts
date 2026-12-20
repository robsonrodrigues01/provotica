// Dominio puro do onboarding guiado de 4 passos do Lojista

export type PassoOnboardingChave = 'email' | 'endereco' | 'aparencia' | 'publicar';
export type NumeroPassoOnboarding = 1 | 2 | 3 | 4;

export interface DefinicaoPassoOnboarding {
  numero: NumeroPassoOnboarding;
  chave: PassoOnboardingChave;
  titulo: string;
  descricao: string;
}

export const PASSOS_ONBOARDING: readonly DefinicaoPassoOnboarding[] = Object.freeze([
  {
    numero: 1,
    chave: 'email',
    titulo: 'Confirmar o e-mail',
    descricao: 'Confirme o e-mail da sua conta',
  },
  {
    numero: 2,
    chave: 'endereco',
    titulo: 'Escolher o endereço da loja',
    descricao: 'Escolha seu link na Provótica',
  },
  {
    numero: 3,
    chave: 'aparencia',
    titulo: 'Layout, cores e WhatsApp',
    descricao: '10 layouts para escolher',
  },
  {
    numero: 4,
    chave: 'publicar',
    titulo: 'Publicar a loja',
    descricao: 'Sua loja fica no ar',
  },
]);

const CHAVES_VALIDAS = new Set<PassoOnboardingChave>(
  PASSOS_ONBOARDING.map((p) => p.chave),
);

export interface EstadoOnboarding {
  passoAtual: NumeroPassoOnboarding;
  concluidos: PassoOnboardingChave[];
  publicadaEm: string | null;
  adiadoEm: string | null;
}

export interface ProgressoOnboarding {
  passoAtual: NumeroPassoOnboarding;
  total: 4;
  concluidosCount: number;
  percentual: number;
  rotuloPasso: string;
  rotuloConcluidos: string;
  completo: boolean;
}

export function normalizarPassoNumero(valor: unknown): NumeroPassoOnboarding {
  const num = Number(valor);
  if (num === 1 || num === 2 || num === 3 || num === 4) {
    return num;
  }
  return 1;
}

export function normalizarEstadoOnboarding(
  bruto: unknown,
  opcoes?: { emailVerificado?: boolean },
): EstadoOnboarding {
  const obj =
    bruto && typeof bruto === 'object' ? (bruto as Record<string, unknown>) : {};

  const concluidosBrutos = Array.isArray(obj.concluidos) ? obj.concluidos : [];
  const concluidosSet = new Set<PassoOnboardingChave>();
  for (const item of concluidosBrutos) {
    if (typeof item === 'string' && CHAVES_VALIDAS.has(item as PassoOnboardingChave)) {
      concluidosSet.add(item as PassoOnboardingChave);
    }
  }

  let passoAtual = normalizarPassoNumero(obj.passoAtual);
  const tinhaPassoSalvo =
    obj.passoAtual === 1 ||
    obj.passoAtual === 2 ||
    obj.passoAtual === 3 ||
    obj.passoAtual === 4;

  if (opcoes?.emailVerificado && !concluidosSet.has('email')) {
    concluidosSet.add('email');
    if (!tinhaPassoSalvo || passoAtual === 1) {
      passoAtual = 2;
    }
  }

  const concluidos = PASSOS_ONBOARDING.map((p) => p.chave).filter((chave) =>
    concluidosSet.has(chave),
  );

  const publicadaEm =
    typeof obj.publicadaEm === 'string' && obj.publicadaEm.trim().length > 0
      ? obj.publicadaEm
      : null;

  const adiadoEm =
    typeof obj.adiadoEm === 'string' && obj.adiadoEm.trim().length > 0
      ? obj.adiadoEm
      : null;

  return {
    passoAtual,
    concluidos,
    publicadaEm,
    adiadoEm,
  };
}

export function marcarPassoConcluido(
  estado: EstadoOnboarding,
  chave: PassoOnboardingChave,
): EstadoOnboarding {
  const set = new Set<PassoOnboardingChave>(estado.concluidos);
  set.add(chave);
  const concluidos = PASSOS_ONBOARDING.map((p) => p.chave).filter((c) => set.has(c));

  const passo = PASSOS_ONBOARDING.find((p) => p.chave === chave);
  const proximoNumero = passo
    ? (Math.min(4, passo.numero + 1) as NumeroPassoOnboarding)
    : estado.passoAtual;

  return {
    ...estado,
    concluidos,
    passoAtual: proximoNumero,
  };
}

export function calcularProgressoOnboarding(
  estado: EstadoOnboarding,
): ProgressoOnboarding {
  const total = 4 as const;
  const concluidosCount = estado.concluidos.length;
  const percentual = Math.round((concluidosCount / total) * 100);
  const rotuloPasso = `Passo ${estado.passoAtual} de ${total}`;
  const rotuloConcluidos =
    concluidosCount === 1
      ? '1 passo concluído'
      : `${concluidosCount} passos concluídos`;

  return {
    passoAtual: estado.passoAtual,
    total,
    concluidosCount,
    percentual,
    rotuloPasso,
    rotuloConcluidos,
    completo: concluidosCount === total,
  };
}

export function validarWhatsappOnboarding(
  valor: string | null | undefined,
): { ok: true; digitos: string } | { ok: false; erro: string } {
  const digitos = (valor ?? '').replace(/\D/g, '');
  if (digitos.length < 10 || digitos.length > 13) {
    return {
      ok: false,
      erro: 'Informe um número de WhatsApp válido com DDD (10 a 13 dígitos).',
    };
  }
  return { ok: true, digitos };
}
