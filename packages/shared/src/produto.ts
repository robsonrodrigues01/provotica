import { MAX_FOTOS_EXTRAS } from './arquivos';
import { MENSAGEM_PADRAO_QUERO_ESTE } from './mensagem';

export interface TipoProdutoItem {
  id: string;
  rotulo: string;
}

export const TIPOS_PRODUTO = [
  { id: 'armacao_grau', rotulo: 'Armação de grau' },
  { id: 'solar', rotulo: 'Solar' },
  { id: 'clip_on', rotulo: 'Clip-on' },
  { id: 'esportivo', rotulo: 'Esportivo' },
  { id: 'infantil', rotulo: 'Infantil' },
  { id: 'outro', rotulo: 'Outro' },
] as const;

export type TipoProduto = (typeof TIPOS_PRODUTO)[number]['id'];

export const PUBLICOS = ['masculino', 'feminino', 'unissex'] as const;
export type PublicoProduto = (typeof PUBLICOS)[number];

export const LAYOUTS = [
  'classico',
  'moderno',
  'minimalista',
  'lista',
  'vitrine',
  'escuro',
  'revista',
  'compacto',
  'galeria',
  'faixa',
] as const;
export type LayoutLoja = (typeof LAYOUTS)[number];
export const LAYOUT_PADRAO: LayoutLoja = 'classico';

export interface FotoExtraEntrada {
  chave: string;
  ordem?: number;
}

export interface FotoExtraNormalizada {
  chave: string;
  ordem: number;
}

export interface DadosProdutoValidados {
  marca: string;
  nome: string;
  tipo: TipoProduto | null;
  publico: PublicoProduto | null;
  precoCentavos: number | null;
  descontoPercentual: number | null;
  corArmacao: string | null;
  corLente: string | null;
  material: string | null;
  medidaFrenteMm: number | null;
  medidaHasteMm: number | null;
  medidaPonteMm: number | null;
  descricao: string | null;
  fotoFrenteChave: string;
  fotoLadoChave: string;
  glbChave: string | null;
  glbTamanhoBytes: number | null;
  fotosExtras: FotoExtraNormalizada[];
}

export interface DadosConfiguracoesValidadas {
  corPrincipal: string;
  layout: LayoutLoja;
  mensagemQueroEste: string;
  mostrarPreco: boolean;
  mostrarDesconto: boolean;
  freteAtivo: boolean;
  freteTexto: string | null;
  freteRegiao: string | null;
  logoChave: string | null;
}

export type ResultadoValidacao<T> =
  | { ok: true; dados: T }
  | { ok: false; erros: Record<string, string> };

export function parseReais(valor: string | number | null | undefined): number | null {
  if (valor === null || valor === undefined) {
    return null;
  }

  if (typeof valor === 'number') {
    if (!Number.isFinite(valor) || valor < 0) {
      return null;
    }
    return Math.round(valor * 100);
  }

  if (typeof valor !== 'string') {
    return null;
  }

  const trimmed = valor.trim();
  if (trimmed.length === 0) {
    return null;
  }

  const limpo = trimmed.replace(/^R\$\s*/i, '');
  if (limpo.length === 0) {
    return null;
  }

  if (!/^[\d.,]+$/.test(limpo)) {
    return null;
  }

  const partesVirgula = limpo.split(',');
  if (partesVirgula.length > 2) {
    return null;
  }

  if (partesVirgula.length === 2) {
    const parteReais = partesVirgula[0].replaceAll('.', '');
    const parteCentavos = partesVirgula[1];

    if (!/^\d{1,2}$/.test(parteCentavos)) {
      return null;
    }

    if (parteReais.length > 0 && !/^\d+$/.test(parteReais)) {
      return null;
    }

    const reais = parteReais.length > 0 ? parseInt(parteReais, 10) : 0;
    const centavos =
      parteCentavos.length === 1
        ? parseInt(parteCentavos, 10) * 10
        : parseInt(parteCentavos, 10);

    return reais * 100 + centavos;
  }

  const parteReais = limpo.replaceAll('.', '');
  if (!/^\d+$/.test(parteReais)) {
    return null;
  }

  const reais = parseInt(parteReais, 10);
  return reais * 100;
}

export function formatarReais(
  centavos: number | null | undefined,
  comSimbolo = false
): string {
  if (
    centavos === null ||
    centavos === undefined ||
    typeof centavos !== 'number' ||
    !Number.isFinite(centavos)
  ) {
    return comSimbolo ? 'R$ 0,00' : '0,00';
  }

  const valor = centavos / 100;
  const formatado = valor.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  return comSimbolo ? `R$ ${formatado}` : formatado;
}

export function validarProduto(entrada: any): ResultadoValidacao<DadosProdutoValidados> {
  const erros: Record<string, string> = {};

  if (!entrada || typeof entrada !== 'object') {
    return {
      ok: false,
      erros: { geral: 'Dados do produto inválidos' },
    };
  }

  // 1. Marca (obrigatoria, max 100 caracteres)
  const marcaRaw = entrada.marca;
  const marca = typeof marcaRaw === 'string' ? marcaRaw.trim() : '';
  if (!marca) {
    erros.marca = 'Marca é obrigatória';
  } else if (marca.length > 100) {
    erros.marca = 'Marca deve ter no máximo 100 caracteres';
  }

  // 2. Nome do modelo (obrigatorio, max 100 caracteres)
  const nomeRaw = entrada.nome;
  const nome = typeof nomeRaw === 'string' ? nomeRaw.trim() : '';
  if (!nome) {
    erros.nome = 'Nome do modelo é obrigatório';
  } else if (nome.length > 100) {
    erros.nome = 'Nome do modelo deve ter no máximo 100 caracteres';
  }

  // 3. Foto de frente chave (obrigatoria)
  const fotoFrenteRaw = entrada.fotoFrenteChave ?? entrada.foto_frente_chave;
  const fotoFrenteChave = typeof fotoFrenteRaw === 'string' ? fotoFrenteRaw.trim() : '';
  if (!fotoFrenteChave) {
    erros.fotoFrenteChave = 'Foto de frente é obrigatória';
  }

  // 4. Foto de lado chave (obrigatoria)
  const fotoLadoRaw = entrada.fotoLadoChave ?? entrada.foto_lado_chave;
  const fotoLadoChave = typeof fotoLadoRaw === 'string' ? fotoLadoRaw.trim() : '';
  if (!fotoLadoChave) {
    erros.fotoLadoChave = 'Foto de lado é obrigatória';
  }

  // 5. Tipo de produto
  let tipo: TipoProduto | null = null;
  const tipoRaw = entrada.tipo;
  if (tipoRaw !== undefined && tipoRaw !== null && String(tipoRaw).trim() !== '') {
    const tipoStr = String(tipoRaw).trim();
    const valido = TIPOS_PRODUTO.some((t) => t.id === tipoStr);
    if (!valido) {
      erros.tipo = 'Tipo de produto inválido';
    } else {
      tipo = tipoStr as TipoProduto;
    }
  }

  // 6. Publico
  let publico: PublicoProduto | null = null;
  const publicoRaw = entrada.publico;
  if (publicoRaw !== undefined && publicoRaw !== null && String(publicoRaw).trim() !== '') {
    const publicoStr = String(publicoRaw).trim();
    const valido = PUBLICOS.includes(publicoStr as any);
    if (!valido) {
      erros.publico = 'Público inválido';
    } else {
      publico = publicoStr as PublicoProduto;
    }
  }

  // 7. Desconto percentual (0 a 100 inteiro)
  let descontoPercentual: number | null = null;
  const descRaw = entrada.descontoPercentual ?? entrada.desconto_percentual;
  if (descRaw !== undefined && descRaw !== null && String(descRaw).trim() !== '') {
    const val = typeof descRaw === 'number' ? descRaw : Number(String(descRaw).trim());
    if (!Number.isInteger(val) || val < 0 || val > 100) {
      erros.descontoPercentual = 'Desconto deve ser um número inteiro entre 0 e 100';
    } else {
      descontoPercentual = val;
    }
  }

  // 8. Preco em centavos (opcional, >= 0)
  let precoCentavos: number | null = null;
  const precoCentavosRaw = entrada.precoCentavos ?? entrada.preco_centavos;
  const precoGenerico = entrada.preco ?? entrada.valor;

  if (
    precoCentavosRaw !== undefined &&
    precoCentavosRaw !== null &&
    String(precoCentavosRaw).trim() !== ''
  ) {
    if (typeof precoCentavosRaw === 'number') {
      if (!Number.isInteger(precoCentavosRaw) || precoCentavosRaw < 0) {
        erros.precoCentavos = 'Preço deve ser um valor inteiro positivo em centavos';
      } else {
        precoCentavos = precoCentavosRaw;
      }
    } else {
      const str = String(precoCentavosRaw).trim();
      if (/^\d+$/.test(str)) {
        precoCentavos = parseInt(str, 10);
      } else {
        const parsed = parseReais(str);
        if (parsed === null) {
          erros.precoCentavos = 'Preço inválido';
        } else {
          precoCentavos = parsed;
        }
      }
    }
  } else if (
    precoGenerico !== undefined &&
    precoGenerico !== null &&
    String(precoGenerico).trim() !== ''
  ) {
    if (typeof precoGenerico === 'number') {
      if (precoGenerico < 0) {
        erros.precoCentavos = 'Preço não pode ser negativo';
      } else {
        precoCentavos = Math.round(precoGenerico * 100);
      }
    } else {
      const parsed = parseReais(String(precoGenerico));
      if (parsed === null) {
        erros.precoCentavos = 'Preço inválido';
      } else {
        precoCentavos = parsed;
      }
    }
  }

  // 9. Medidas (positivas, <= 300)
  function validarMedida(raw: any, campo: string, rotulo: string): number | null {
    if (raw === undefined || raw === null || String(raw).trim() === '') {
      return null;
    }
    const num = typeof raw === 'number' ? raw : parseFloat(String(raw).replace(',', '.'));
    if (isNaN(num) || num <= 0 || num > 300) {
      erros[campo] = `${rotulo} deve ser um valor numérico entre 0 e 300 mm`;
      return null;
    }
    return Math.round(num * 10) / 10;
  }

  const medidaFrenteMm = validarMedida(
    entrada.medidaFrenteMm ?? entrada.medida_frente_mm,
    'medidaFrenteMm',
    'Medida da frente'
  );
  const medidaHasteMm = validarMedida(
    entrada.medidaHasteMm ?? entrada.medida_haste_mm,
    'medidaHasteMm',
    'Medida da haste'
  );
  const medidaPonteMm = validarMedida(
    entrada.medidaPonteMm ?? entrada.medida_ponte_mm,
    'medidaPonteMm',
    'Medida da ponte'
  );

  // 10. Textos opcionais com limites
  function validarTexto(
    raw: any,
    campo: string,
    rotulo: string,
    max: number
  ): string | null {
    if (raw === undefined || raw === null || String(raw).trim() === '') {
      return null;
    }
    const txt = String(raw).trim();
    if (txt.length > max) {
      erros[campo] = `${rotulo} deve ter no máximo ${max} caracteres`;
      return null;
    }
    return txt;
  }

  const descricao = validarTexto(entrada.descricao, 'descricao', 'Descrição', 2000);
  const corArmacao = validarTexto(
    entrada.corArmacao ?? entrada.cor_armacao,
    'corArmacao',
    'Cor da armação',
    50
  );
  const corLente = validarTexto(
    entrada.corLente ?? entrada.cor_lente,
    'corLente',
    'Cor da lente',
    50
  );
  const material = validarTexto(entrada.material, 'material', 'Material', 50);

  // 11. GLB
  const glbChave = validarTexto(
    entrada.glbChave ?? entrada.glb_chave,
    'glbChave',
    'Chave do GLB',
    255
  );

  let glbTamanhoBytes: number | null = null;
  const glbTamRaw = entrada.glbTamanhoBytes ?? entrada.glb_tamanho_bytes;
  if (glbTamRaw !== undefined && glbTamRaw !== null && String(glbTamRaw).trim() !== '') {
    const val = typeof glbTamRaw === 'number' ? glbTamRaw : Number(String(glbTamRaw).trim());
    if (isNaN(val) || val < 0) {
      erros.glbTamanhoBytes = 'Tamanho do GLB deve ser um número positivo em bytes';
    } else {
      glbTamanhoBytes = Math.round(val);
    }
  }

  // 12. Fotos extras (max 8)
  const fotosExtrasRaw = entrada.fotosExtras ?? entrada.fotos_extras;
  const fotosExtras: FotoExtraNormalizada[] = [];
  if (fotosExtrasRaw !== undefined && fotosExtrasRaw !== null) {
    if (!Array.isArray(fotosExtrasRaw)) {
      erros.fotosExtras = 'Fotos extras devem ser uma lista';
    } else if (fotosExtrasRaw.length > MAX_FOTOS_EXTRAS) {
      erros.fotosExtras = `Máximo de ${MAX_FOTOS_EXTRAS} fotos extras permitido`;
    } else {
      fotosExtrasRaw.forEach((item, index) => {
        if (typeof item === 'string') {
          fotosExtras.push({ chave: item.trim(), ordem: index });
        } else if (item && typeof item === 'object' && typeof item.chave === 'string') {
          fotosExtras.push({
            chave: item.chave.trim(),
            ordem: typeof item.ordem === 'number' ? item.ordem : index,
          });
        }
      });
    }
  }

  if (Object.keys(erros).length > 0) {
    return { ok: false, erros };
  }

  return {
    ok: true,
    dados: {
      marca,
      nome,
      tipo,
      publico,
      precoCentavos,
      descontoPercentual,
      corArmacao,
      corLente,
      material,
      medidaFrenteMm,
      medidaHasteMm,
      medidaPonteMm,
      descricao,
      fotoFrenteChave,
      fotoLadoChave,
      glbChave,
      glbTamanhoBytes,
      fotosExtras,
    },
  };
}

export function validarConfiguracoes(
  entrada: any
): ResultadoValidacao<DadosConfiguracoesValidadas> {
  const erros: Record<string, string> = {};

  if (!entrada || typeof entrada !== 'object') {
    return {
      ok: false,
      erros: { geral: 'Dados de configurações inválidos' },
    };
  }

  // 1. Cor principal (#RRGGBB)
  const corRaw = entrada.corPrincipal ?? entrada.cor_principal;
  let corPrincipal = '#002BFD';
  if (corRaw !== undefined && corRaw !== null && String(corRaw).trim() !== '') {
    const corStr = String(corRaw).trim();
    if (!/^#[0-9A-Fa-f]{6}$/.test(corStr)) {
      erros.corPrincipal = 'Cor principal deve estar no formato #RRGGBB';
    } else {
      corPrincipal = corStr;
    }
  }

  // 2. Layout (em LAYOUTS)
  const layoutRaw = entrada.layout;
  let layout: LayoutLoja = LAYOUT_PADRAO;
  if (layoutRaw !== undefined && layoutRaw !== null && String(layoutRaw).trim() !== '') {
    const layoutStr = String(layoutRaw).trim();
    if (!LAYOUTS.includes(layoutStr as any)) {
      erros.layout = 'Layout inválido';
    } else {
      layout = layoutStr as LayoutLoja;
    }
  }

  // 3. Mensagem do botao 'Quero este' (max 500 caracteres)
  const msgRaw = entrada.mensagemQueroEste ?? entrada.mensagem_quero_este;
  let mensagemQueroEste = MENSAGEM_PADRAO_QUERO_ESTE;
  if (msgRaw !== undefined && msgRaw !== null && String(msgRaw).trim() !== '') {
    const msgStr = String(msgRaw).trim();
    if (msgStr.length > 500) {
      erros.mensagemQueroEste = 'Mensagem deve ter no máximo 500 caracteres';
    } else {
      mensagemQueroEste = msgStr;
    }
  }

  // 4. Mostrar preco
  const mostrarPrecoRaw = entrada.mostrarPreco ?? entrada.mostrar_preco;
  const mostrarPreco = mostrarPrecoRaw !== undefined ? Boolean(mostrarPrecoRaw) : true;

  // 5. Mostrar desconto
  const mostrarDescontoRaw = entrada.mostrarDesconto ?? entrada.mostrar_desconto;
  const mostrarDesconto =
    mostrarDescontoRaw !== undefined ? Boolean(mostrarDescontoRaw) : true;

  // 6. Frete ativo
  const freteAtivoRaw = entrada.freteAtivo ?? entrada.frete_ativo;
  const freteAtivo = freteAtivoRaw !== undefined ? Boolean(freteAtivoRaw) : false;

  // 7. Frete texto (max 100 caracteres)
  const freteTextoRaw = entrada.freteTexto ?? entrada.frete_texto;
  let freteTexto: string | null = null;
  if (
    freteTextoRaw !== undefined &&
    freteTextoRaw !== null &&
    String(freteTextoRaw).trim() !== ''
  ) {
    const txt = String(freteTextoRaw).trim();
    if (txt.length > 100) {
      erros.freteTexto = 'Texto de frete deve ter no máximo 100 caracteres';
    } else {
      freteTexto = txt;
    }
  }

  // 8. Frete regiao (max 100 caracteres)
  const freteRegiaoRaw = entrada.freteRegiao ?? entrada.frete_regiao;
  let freteRegiao: string | null = null;
  if (
    freteRegiaoRaw !== undefined &&
    freteRegiaoRaw !== null &&
    String(freteRegiaoRaw).trim() !== ''
  ) {
    const txt = String(freteRegiaoRaw).trim();
    if (txt.length > 100) {
      erros.freteRegiao = 'Região de frete deve ter no máximo 100 caracteres';
    } else {
      freteRegiao = txt;
    }
  }

  // 9. Logo chave (max 255 caracteres, SVG proibido)
  const logoChaveRaw = entrada.logoChave ?? entrada.logo_chave;
  let logoChave: string | null = null;
  if (
    logoChaveRaw !== undefined &&
    logoChaveRaw !== null &&
    String(logoChaveRaw).trim() !== ''
  ) {
    const chaveStr = String(logoChaveRaw).trim();
    if (chaveStr.toLowerCase().endsWith('.svg')) {
      erros.logoChave = 'Formato SVG não é permitido para o logo';
    } else if (chaveStr.length > 255) {
      erros.logoChave = 'Chave do logo deve ter no máximo 255 caracteres';
    } else {
      logoChave = chaveStr;
    }
  }

  if (Object.keys(erros).length > 0) {
    return { ok: false, erros };
  }

  return {
    ok: true,
    dados: {
      corPrincipal,
      layout,
      mensagemQueroEste,
      mostrarPreco,
      mostrarDesconto,
      freteAtivo,
      freteTexto,
      freteRegiao,
      logoChave,
    },
  };
}
