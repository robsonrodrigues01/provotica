import {
  ehStatusEmpresaValido,
  type AtualizarEmpresaInternoDados,
  type CriarEmpresaInternoDados,
  type StatusEmpresa,
} from '@provotica/db';

const REGEX_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REGEX_DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

export function ehUuidValido(valor: string): boolean {
  return REGEX_UUID.test(valor);
}

function parseInteiroOpcionalNaoNegativo(
  valor: unknown,
  campo: string,
  permitirNulo: boolean,
): { ok: true; valor: number | null | undefined } | { ok: false; erro: string } {
  if (valor === undefined) return { ok: true, valor: undefined };
  if (valor === null || valor === '') {
    return permitirNulo
      ? { ok: true, valor: null }
      : { ok: false, erro: `${campo} deve ser um número inteiro não negativo` };
  }
  const n = typeof valor === 'number' ? valor : Number(valor);
  if (!Number.isInteger(n) || n < 0) {
    return { ok: false, erro: `${campo} deve ser um número inteiro não negativo` };
  }
  return { ok: true, valor: n };
}

function parseDataOpcional(
  valor: unknown,
  campo: string,
): { ok: true; valor: string | null | undefined } | { ok: false; erro: string } {
  if (valor === undefined) return { ok: true, valor: undefined };
  if (valor === null || valor === '') return { ok: true, valor: null };
  if (typeof valor !== 'string' || !REGEX_DATA_ISO.test(valor.trim())) {
    return { ok: false, erro: `${campo} deve estar no formato AAAA-MM-DD` };
  }
  return { ok: true, valor: valor.trim() };
}

function parseMarcasOpcional(
  valor: unknown,
):
  | { ok: true; valor: Array<{ nome: string; cnpj?: string | null }> | undefined }
  | { ok: false; erro: string } {
  if (valor === undefined) return { ok: true, valor: undefined };
  if (!Array.isArray(valor)) {
    return { ok: false, erro: 'marcas deve ser uma lista' };
  }
  const marcas: Array<{ nome: string; cnpj?: string | null }> = [];
  for (const item of valor) {
    if (!item || typeof item !== 'object') {
      return { ok: false, erro: 'Cada marca deve ser um objeto com nome' };
    }
    const obj = item as Record<string, unknown>;
    const nome = typeof obj.nome === 'string' ? obj.nome.trim() : '';
    if (!nome) {
      return { ok: false, erro: 'Cada marca precisa de um nome' };
    }
    const cnpj =
      typeof obj.cnpj === 'string' && obj.cnpj.trim() ? obj.cnpj.trim() : null;
    marcas.push({ nome, cnpj });
  }
  return { ok: true, valor: marcas };
}

export function validarPayloadCriarEmpresa(
  body: unknown,
): { ok: true; dados: CriarEmpresaInternoDados } | { ok: false; erro: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, erro: 'Corpo JSON inválido' };
  }
  const obj = body as Record<string, unknown>;

  const nome = typeof obj.nome === 'string' ? obj.nome.trim() : '';
  if (!nome || nome.length < 2) {
    return { ok: false, erro: 'Informe o nome da Empresa' };
  }

  let status: StatusEmpresa | undefined;
  if (obj.status !== undefined) {
    if (typeof obj.status !== 'string' || !ehStatusEmpresaValido(obj.status)) {
      return { ok: false, erro: 'Status de Empresa inválido' };
    }
    status = obj.status;
  }

  const precoArmacao = parseInteiroOpcionalNaoNegativo(
    obj.precoArmacaoCentavos,
    'precoArmacaoCentavos',
    true,
  );
  if (!precoArmacao.ok) return precoArmacao;

  const precoProva = parseInteiroOpcionalNaoNegativo(
    obj.precoProvaCentavos,
    'precoProvaCentavos',
    true,
  );
  if (!precoProva.ok) return precoProva;

  const limiteArmacoes = parseInteiroOpcionalNaoNegativo(
    obj.limiteArmacoesMes,
    'limiteArmacoesMes',
    false,
  );
  if (!limiteArmacoes.ok) return limiteArmacoes;

  const limiteProvas = parseInteiroOpcionalNaoNegativo(
    obj.limiteProvasMes,
    'limiteProvasMes',
    false,
  );
  if (!limiteProvas.ok) return limiteProvas;

  const limiteReqMin = parseInteiroOpcionalNaoNegativo(
    obj.limiteReqMin,
    'limiteReqMin',
    true,
  );
  if (!limiteReqMin.ok) return limiteReqMin;
  if (typeof limiteReqMin.valor === 'number' && limiteReqMin.valor <= 0) {
    return { ok: false, erro: 'limiteReqMin deve ser maior que zero' };
  }

  const maxMarcas = parseInteiroOpcionalNaoNegativo(obj.maxMarcas, 'maxMarcas', false);
  if (!maxMarcas.ok) return maxMarcas;
  if (typeof maxMarcas.valor === 'number' && maxMarcas.valor < 1) {
    return { ok: false, erro: 'maxMarcas deve ser pelo menos 1' };
  }

  const contrato = parseDataOpcional(obj.contratoAssinadoEm, 'contratoAssinadoEm');
  if (!contrato.ok) return contrato;

  const dpa = parseDataOpcional(obj.dpaAssinadoEm, 'dpaAssinadoEm');
  if (!dpa.ok) return dpa;

  const marcas = parseMarcasOpcional(obj.marcas);
  if (!marcas.ok) return marcas;

  return {
    ok: true,
    dados: {
      nome,
      razaoSocial:
        typeof obj.razaoSocial === 'string' && obj.razaoSocial.trim()
          ? obj.razaoSocial.trim()
          : null,
      cnpj: typeof obj.cnpj === 'string' && obj.cnpj.trim() ? obj.cnpj.trim() : null,
      plano: typeof obj.plano === 'string' && obj.plano.trim() ? obj.plano.trim() : undefined,
      status,
      precoArmacaoCentavos: precoArmacao.valor,
      precoProvaCentavos: precoProva.valor,
      formaCobranca:
        typeof obj.formaCobranca === 'string' && obj.formaCobranca.trim()
          ? obj.formaCobranca.trim()
          : undefined,
      limiteArmacoesMes: limiteArmacoes.valor ?? undefined,
      limiteProvasMes: limiteProvas.valor ?? undefined,
      limiteReqMin: limiteReqMin.valor,
      maxMarcas: maxMarcas.valor ?? undefined,
      faturaUnica: typeof obj.faturaUnica === 'boolean' ? obj.faturaUnica : undefined,
      mostrarSeloProvotica:
        typeof obj.mostrarSeloProvotica === 'boolean' ? obj.mostrarSeloProvotica : undefined,
      contratoAssinadoEm: contrato.valor,
      dpaAssinadoEm: dpa.valor,
      marcas: marcas.valor,
    },
  };
}

export function validarPayloadAtualizarEmpresa(
  body: unknown,
): { ok: true; dados: AtualizarEmpresaInternoDados } | { ok: false; erro: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, erro: 'Corpo JSON inválido' };
  }
  const obj = body as Record<string, unknown>;
  const dados: AtualizarEmpresaInternoDados = {};

  if (obj.nome !== undefined) {
    if (typeof obj.nome !== 'string' || obj.nome.trim().length < 2) {
      return { ok: false, erro: 'Nome da Empresa inválido' };
    }
    dados.nome = obj.nome.trim();
  }

  if (obj.razaoSocial !== undefined) {
    dados.razaoSocial =
      typeof obj.razaoSocial === 'string' && obj.razaoSocial.trim()
        ? obj.razaoSocial.trim()
        : null;
  }

  if (obj.cnpj !== undefined) {
    dados.cnpj =
      typeof obj.cnpj === 'string' && obj.cnpj.trim() ? obj.cnpj.trim() : null;
  }

  if (obj.plano !== undefined) {
    if (typeof obj.plano !== 'string' || !obj.plano.trim()) {
      return { ok: false, erro: 'Plano inválido' };
    }
    dados.plano = obj.plano.trim();
  }

  if (obj.status !== undefined) {
    if (typeof obj.status !== 'string' || !ehStatusEmpresaValido(obj.status)) {
      return { ok: false, erro: 'Status de Empresa inválido' };
    }
    dados.status = obj.status;
  }

  const precoArmacao = parseInteiroOpcionalNaoNegativo(
    obj.precoArmacaoCentavos,
    'precoArmacaoCentavos',
    true,
  );
  if (!precoArmacao.ok) return precoArmacao;
  if (precoArmacao.valor !== undefined) dados.precoArmacaoCentavos = precoArmacao.valor;

  const precoProva = parseInteiroOpcionalNaoNegativo(
    obj.precoProvaCentavos,
    'precoProvaCentavos',
    true,
  );
  if (!precoProva.ok) return precoProva;
  if (precoProva.valor !== undefined) dados.precoProvaCentavos = precoProva.valor;

  if (obj.formaCobranca !== undefined) {
    if (typeof obj.formaCobranca !== 'string' || !obj.formaCobranca.trim()) {
      return { ok: false, erro: 'Forma de cobrança inválida' };
    }
    dados.formaCobranca = obj.formaCobranca.trim();
  }

  const limiteArmacoes = parseInteiroOpcionalNaoNegativo(
    obj.limiteArmacoesMes,
    'limiteArmacoesMes',
    false,
  );
  if (!limiteArmacoes.ok) return limiteArmacoes;
  if (typeof limiteArmacoes.valor === 'number') dados.limiteArmacoesMes = limiteArmacoes.valor;

  const limiteProvas = parseInteiroOpcionalNaoNegativo(
    obj.limiteProvasMes,
    'limiteProvasMes',
    false,
  );
  if (!limiteProvas.ok) return limiteProvas;
  if (typeof limiteProvas.valor === 'number') dados.limiteProvasMes = limiteProvas.valor;

  const limiteReqMin = parseInteiroOpcionalNaoNegativo(
    obj.limiteReqMin,
    'limiteReqMin',
    true,
  );
  if (!limiteReqMin.ok) return limiteReqMin;
  if (typeof limiteReqMin.valor === 'number' && limiteReqMin.valor <= 0) {
    return { ok: false, erro: 'limiteReqMin deve ser maior que zero' };
  }
  if (limiteReqMin.valor !== undefined) dados.limiteReqMin = limiteReqMin.valor;

  const maxMarcas = parseInteiroOpcionalNaoNegativo(obj.maxMarcas, 'maxMarcas', false);
  if (!maxMarcas.ok) return maxMarcas;
  if (typeof maxMarcas.valor === 'number') {
    if (maxMarcas.valor < 1) {
      return { ok: false, erro: 'maxMarcas deve ser pelo menos 1' };
    }
    dados.maxMarcas = maxMarcas.valor;
  }

  if (obj.faturaUnica !== undefined) {
    if (typeof obj.faturaUnica !== 'boolean') {
      return { ok: false, erro: 'faturaUnica deve ser booleano' };
    }
    dados.faturaUnica = obj.faturaUnica;
  }

  if (obj.mostrarSeloProvotica !== undefined) {
    if (typeof obj.mostrarSeloProvotica !== 'boolean') {
      return { ok: false, erro: 'mostrarSeloProvotica deve ser booleano' };
    }
    dados.mostrarSeloProvotica = obj.mostrarSeloProvotica;
  }

  const contrato = parseDataOpcional(obj.contratoAssinadoEm, 'contratoAssinadoEm');
  if (!contrato.ok) return contrato;
  if (contrato.valor !== undefined) dados.contratoAssinadoEm = contrato.valor;

  const dpa = parseDataOpcional(obj.dpaAssinadoEm, 'dpaAssinadoEm');
  if (!dpa.ok) return dpa;
  if (dpa.valor !== undefined) dados.dpaAssinadoEm = dpa.valor;

  const marcas = parseMarcasOpcional(obj.marcas);
  if (!marcas.ok) return marcas;
  if (marcas.valor !== undefined) dados.marcas = marcas.valor;

  return { ok: true, dados };
}
