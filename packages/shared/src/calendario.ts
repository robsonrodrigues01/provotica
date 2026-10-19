export interface CalendarioOpcoes {
  uf?: string;
  extras?: string[];
}

export const FERIADOS_ESTADUAIS: Record<string, string[]> = {
  RS: ['09-20'],
  SP: ['07-09'],
};

const MS_POR_DIA = 86_400_000;
const OFFSET_SP_MS = 3 * 60 * 60 * 1000;

function parseISOUtc(dataISO: string): number {
  const [ano, mes, dia] = dataISO.slice(0, 10).split('-').map(Number);
  return Date.UTC(ano, mes - 1, dia);
}

function formatISOUtc(timestampMs: number): string {
  const d = new Date(timestampMs);
  const ano = d.getUTCFullYear();
  const mes = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dia = String(d.getUTCDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

export function calcularPascoa(ano: number): string {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const L = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * L) / 451);
  const mes = Math.floor((h + L - 7 * m + 114) / 31);
  const dia = ((h + L - 7 * m + 114) % 31) + 1;
  return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

export function calcularSextaFeiraSanta(ano: number): string {
  const pascoaISO = calcularPascoa(ano);
  const tsPascoa = parseISOUtc(pascoaISO);
  return formatISOUtc(tsPascoa - 2 * MS_POR_DIA);
}

export function feriadosNacionais(ano: number): string[] {
  const sextaSanta = calcularSextaFeiraSanta(ano);
  const fixos = [
    `${ano}-01-01`,
    sextaSanta,
    `${ano}-04-21`,
    `${ano}-05-01`,
    `${ano}-09-07`,
    `${ano}-10-12`,
    `${ano}-11-02`,
    `${ano}-11-15`,
    `${ano}-11-20`,
    `${ano}-12-25`,
  ];
  return Array.from(new Set(fixos)).sort();
}

export function feriadosDoAno(ano: number, opcoes?: CalendarioOpcoes): string[] {
  const conjunto = new Set<string>(feriadosNacionais(ano));

  const uf = opcoes?.uf?.trim().toUpperCase();
  if (uf && FERIADOS_ESTADUAIS[uf]) {
    for (const mmdd of FERIADOS_ESTADUAIS[uf]) {
      conjunto.add(`${ano}-${mmdd}`);
    }
  }

  if (opcoes?.extras && Array.isArray(opcoes.extras)) {
    for (const extra of opcoes.extras) {
      const limpo = extra.trim();
      if (!limpo) continue;
      if (limpo.startsWith(`${ano}-`)) {
        conjunto.add(limpo.slice(0, 10));
      } else if (limpo.length === 5 && limpo.includes('-')) {
        conjunto.add(`${ano}-${limpo}`);
      }
    }
  }

  return Array.from(conjunto).sort();
}

export function dataLocalSaoPaulo(instante: Date): string {
  const localEpoch = instante.getTime() - OFFSET_SP_MS;
  const d = new Date(localEpoch);
  const ano = d.getUTCFullYear();
  const mes = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dia = String(d.getUTCDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

export function instanteSaoPaulo(dataISO: string, horaLocal: string = '00:00'): Date {
  const [ano, mes, dia] = dataISO.slice(0, 10).split('-').map(Number);
  const partesHora = horaLocal.split(':').map(Number);
  const hora = partesHora[0] ?? 0;
  const minuto = partesHora[1] ?? 0;
  const segundo = partesHora[2] ?? 0;
  const ms = Date.UTC(ano, mes - 1, dia, hora, minuto, segundo, 0) + OFFSET_SP_MS;
  return new Date(ms);
}

export function ehDiaUtil(dataISO: string, opcoes?: CalendarioOpcoes): boolean {
  const iso = dataISO.slice(0, 10);
  const [ano, mes, dia] = iso.split('-').map(Number);
  const diaSemana = new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay();
  if (diaSemana === 0 || diaSemana === 6) {
    return false;
  }
  const feriados = feriadosDoAno(ano, opcoes);
  return !feriados.includes(iso);
}

export function proximoDiaUtil(dataISO: string, opcoes?: CalendarioOpcoes): string {
  return adicionarDiasUteis(dataISO, 1, opcoes);
}

export function adicionarDiasUteis(dataISO: string, n: number, opcoes?: CalendarioOpcoes): string {
  if (n === 0) {
    return dataISO.slice(0, 10);
  }
  let ts = parseISOUtc(dataISO);
  let contados = 0;
  const direcao = n > 0 ? 1 : -1;
  const limite = Math.abs(n);
  while (contados < limite) {
    ts += direcao * MS_POR_DIA;
    const iso = formatISOUtc(ts);
    if (ehDiaUtil(iso, opcoes)) {
      contados++;
    }
  }
  return formatISOUtc(ts);
}

export function diasUteisEntre(inicioISO: string, fimISO: string, opcoes?: CalendarioOpcoes): number {
  const ini = inicioISO.slice(0, 10);
  const fim = fimISO.slice(0, 10);
  if (ini === fim) {
    return 0;
  }
  const tsIni = parseISOUtc(ini);
  const tsFim = parseISOUtc(fim);
  if (tsIni > tsFim) {
    return -diasUteisEntre(fim, ini, opcoes);
  }
  let ts = tsIni;
  let contados = 0;
  while (ts < tsFim) {
    ts += MS_POR_DIA;
    const iso = formatISOUtc(ts);
    if (ehDiaUtil(iso, opcoes)) {
      contados++;
    }
  }
  return contados;
}

export function foraDoArEm(
  atrasoEm: Date,
  opcoes?: CalendarioOpcoes,
  diasUteis: number = 3
): Date {
  const diaAtraso = dataLocalSaoPaulo(atrasoEm);
  const ultimoDiaContado = adicionarDiasUteis(diaAtraso, diasUteis, opcoes);
  const diaForaDoAr = proximoDiaUtil(ultimoDiaContado, opcoes);
  return instanteSaoPaulo(diaForaDoAr, '00:00');
}

export function opcoesDoAmbiente(
  env: Record<string, string | undefined> = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {}
): CalendarioOpcoes {
  const opcoes: CalendarioOpcoes = {};

  const uf = env.BILLING_UF?.trim();
  if (uf) {
    opcoes.uf = uf;
  }

  const extrasStr = env.BILLING_FERIADOS_EXTRAS?.trim();
  if (extrasStr) {
    const extras = extrasStr
      .split(',')
      .map((s: string) => s.trim())
      .filter((s: string) => s.length > 0);
    if (extras.length > 0) {
      opcoes.extras = extras;
    }
  }

  return opcoes;
}
