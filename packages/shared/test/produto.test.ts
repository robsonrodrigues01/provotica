import { describe, it, expect } from 'vitest';
import {
  TIPOS_PRODUTO,
  PUBLICOS,
  LAYOUTS,
  LAYOUT_PADRAO,
  parseReais,
  formatarReais,
  validarProduto,
  validarConfiguracoes,
} from '../src/produto.js';

describe('Moeda e Valores (@provotica/shared)', () => {
  it('parseReais deve converter strings e numeros para centavos corretamente', () => {
    // Casos solicitados especificamente no roteiro
    expect(parseReais('1.234,56')).toBe(123456);
    expect(parseReais('99')).toBe(9900);
    expect(parseReais('0,5')).toBe(50);
    expect(parseReais('abc')).toBeNull();
    expect(parseReais('')).toBeNull();

    // Casos adicionais de borda
    expect(parseReais(null)).toBeNull();
    expect(parseReais(undefined)).toBeNull();
    expect(parseReais('   ')).toBeNull();
    expect(parseReais('0')).toBe(0);
    expect(parseReais('0,00')).toBe(0);
    expect(parseReais('1234,56')).toBe(123456);
    expect(parseReais('R$ 1.234,56')).toBe(123456);
    expect(parseReais('R$99')).toBe(9900);
    expect(parseReais(',5')).toBe(50);
    expect(parseReais(',50')).toBe(50);
    expect(parseReais('1.234')).toBe(123400);
    expect(parseReais('1.234.567,89')).toBe(123456789);

    // Valores invalidos
    expect(parseReais('-10')).toBeNull();
    expect(parseReais('1,2,3')).toBeNull();
    expect(parseReais('12,345')).toBeNull();
    expect(parseReais('10.20.30,40,50')).toBeNull();

    // Numero direto
    expect(parseReais(99)).toBe(9900);
    expect(parseReais(1234.56)).toBe(123456);
    expect(parseReais(-1)).toBeNull();
  });

  it('formatarReais deve formatar centavos no padrao pt-BR', () => {
    expect(formatarReais(123456)).toBe('1.234,56');
    expect(formatarReais(123456, true)).toBe('R$ 1.234,56');
    expect(formatarReais(9900)).toBe('99,00');
    expect(formatarReais(50)).toBe('0,50');
    expect(formatarReais(0)).toBe('0,00');
    expect(formatarReais(0, true)).toBe('R$ 0,00');
    expect(formatarReais(null)).toBe('0,00');
    expect(formatarReais(undefined, true)).toBe('R$ 0,00');
  });
});

describe('validarProduto (@provotica/shared)', () => {
  const produtoValidoBase = {
    marca: 'Ray-Ban',
    nome: 'Aviador Clássico',
    fotoFrenteChave: 'lojas/loja-1/foto_frente/frente.jpg',
    fotoLadoChave: 'lojas/loja-1/foto_lado/lado.jpg',
    tipo: 'solar',
    publico: 'unissex',
    precoCentavos: 59900,
    descontoPercentual: 10,
    medidaFrenteMm: 140,
    medidaHasteMm: 145,
    medidaPonteMm: 18,
    corArmacao: 'Dourado',
    corLente: 'Verde G-15',
    material: 'Metal',
    descricao: 'Óculos de sol icônico com armação em metal dourado.',
    glbChave: 'lojas/loja-1/glb/modelo.glb',
    glbTamanhoBytes: 15000000,
    fotosExtras: [
      { chave: 'lojas/loja-1/foto_extra/1.jpg', ordem: 0 },
      { chave: 'lojas/loja-1/foto_extra/2.jpg', ordem: 1 },
    ],
  };

  it('deve aprovar produto completo e normalizar dados', () => {
    const res = validarProduto(produtoValidoBase);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.dados.marca).toBe('Ray-Ban');
    expect(res.dados.nome).toBe('Aviador Clássico');
    expect(res.dados.tipo).toBe('solar');
    expect(res.dados.publico).toBe('unissex');
    expect(res.dados.precoCentavos).toBe(59900);
    expect(res.dados.descontoPercentual).toBe(10);
    expect(res.dados.medidaFrenteMm).toBe(140);
    expect(res.dados.medidaHasteMm).toBe(145);
    expect(res.dados.medidaPonteMm).toBe(18);
    expect(res.dados.fotoFrenteChave).toBe('lojas/loja-1/foto_frente/frente.jpg');
    expect(res.dados.fotoLadoChave).toBe('lojas/loja-1/foto_lado/lado.jpg');
    expect(res.dados.fotosExtras).toHaveLength(2);
  });

  it('deve aprovar produto minimo valido apenas com campos obrigatorios', () => {
    const minimo = {
      marca: 'Chilli Beans',
      nome: 'Bossa Nova',
      fotoFrenteChave: 'lojas/loja-1/foto_frente/frente.png',
      fotoLadoChave: 'lojas/loja-1/foto_lado/lado.png',
    };

    const res = validarProduto(minimo);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.dados.marca).toBe('Chilli Beans');
    expect(res.dados.nome).toBe('Bossa Nova');
    expect(res.dados.tipo).toBeNull();
    expect(res.dados.publico).toBeNull();
    expect(res.dados.precoCentavos).toBeNull();
    expect(res.dados.descontoPercentual).toBeNull();
    expect(res.dados.fotosExtras).toEqual([]);
  });

  it('deve aceitar campos em snake_case como alternativa de entrada', () => {
    const snakeCaseEntrada = {
      marca: 'Oakley',
      nome: 'Holbrook',
      foto_frente_chave: 'lojas/loja-1/foto_frente/frente.jpg',
      foto_lado_chave: 'lojas/loja-1/foto_lado/lado.jpg',
      desconto_percentual: 15,
      preco_centavos: 65000,
      medida_frente_mm: 142.5,
      medida_haste_mm: 137,
      medida_ponte_mm: 18,
    };

    const res = validarProduto(snakeCaseEntrada);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.dados.fotoFrenteChave).toBe('lojas/loja-1/foto_frente/frente.jpg');
    expect(res.dados.descontoPercentual).toBe(15);
    expect(res.dados.precoCentavos).toBe(65000);
    expect(res.dados.medidaFrenteMm).toBe(142.5);
  });

  it('deve recusar quando campos obrigatorios estiverem faltando ou vazios', () => {
    const resSemMarca = validarProduto({
      ...produtoValidoBase,
      marca: '   ',
    });
    expect(resSemMarca.ok).toBe(false);
    if (!resSemMarca.ok) {
      expect(resSemMarca.erros.marca).toBeDefined();
    }

    const resSemNome = validarProduto({
      ...produtoValidoBase,
      nome: '',
    });
    expect(resSemNome.ok).toBe(false);
    if (!resSemNome.ok) {
      expect(resSemNome.erros.nome).toBeDefined();
    }

    const resSemFotoFrente = validarProduto({
      ...produtoValidoBase,
      fotoFrenteChave: '',
      foto_frente_chave: undefined,
    });
    expect(resSemFotoFrente.ok).toBe(false);
    if (!resSemFotoFrente.ok) {
      expect(resSemFotoFrente.erros.fotoFrenteChave).toBeDefined();
    }

    const resSemFotoLado = validarProduto({
      ...produtoValidoBase,
      fotoLadoChave: '   ',
      foto_lado_chave: undefined,
    });
    expect(resSemFotoLado.ok).toBe(false);
    if (!resSemFotoLado.ok) {
      expect(resSemFotoLado.erros.fotoLadoChave).toBeDefined();
    }
  });

  it('deve aceitar valores limites de desconto 0 e 100, e recusar -1 e 101', () => {
    const desc0 = validarProduto({ ...produtoValidoBase, descontoPercentual: 0 });
    expect(desc0.ok).toBe(true);
    if (desc0.ok) expect(desc0.dados.descontoPercentual).toBe(0);

    const desc100 = validarProduto({ ...produtoValidoBase, descontoPercentual: 100 });
    expect(desc100.ok).toBe(true);
    if (desc100.ok) expect(desc100.dados.descontoPercentual).toBe(100);

    const descNegativo = validarProduto({ ...produtoValidoBase, descontoPercentual: -1 });
    expect(descNegativo.ok).toBe(false);
    if (!descNegativo.ok) {
      expect(descNegativo.erros.descontoPercentual).toBeDefined();
    }

    const descMaior = validarProduto({ ...produtoValidoBase, descontoPercentual: 101 });
    expect(descMaior.ok).toBe(false);
    if (!descMaior.ok) {
      expect(descMaior.erros.descontoPercentual).toBeDefined();
    }

    const descNaoInteiro = validarProduto({ ...produtoValidoBase, descontoPercentual: 25.5 });
    expect(descNaoInteiro.ok).toBe(false);
    if (!descNaoInteiro.ok) {
      expect(descNaoInteiro.erros.descontoPercentual).toBeDefined();
    }
  });

  it('deve validar medidas em mm (positivas e menores ou iguais a 300)', () => {
    const medidaZero = validarProduto({ ...produtoValidoBase, medidaFrenteMm: 0 });
    expect(medidaZero.ok).toBe(false);
    if (!medidaZero.ok) expect(medidaZero.erros.medidaFrenteMm).toBeDefined();

    const medidaNegativa = validarProduto({ ...produtoValidoBase, medidaHasteMm: -5 });
    expect(medidaNegativa.ok).toBe(false);
    if (!medidaNegativa.ok) expect(medidaNegativa.erros.medidaHasteMm).toBeDefined();

    const medidaMuitoGrande = validarProduto({ ...produtoValidoBase, medidaPonteMm: 301 });
    expect(medidaMuitoGrande.ok).toBe(false);
    if (!medidaMuitoGrande.ok) expect(medidaMuitoGrande.erros.medidaPonteMm).toBeDefined();

    const medidaNoLimite = validarProduto({ ...produtoValidoBase, medidaFrenteMm: 300 });
    expect(medidaNoLimite.ok).toBe(true);
  });

  it('deve recusar textos com tamanho acima do limite', () => {
    const marcaLonga = 'M'.repeat(101);
    const resMarca = validarProduto({ ...produtoValidoBase, marca: marcaLonga });
    expect(resMarca.ok).toBe(false);
    if (!resMarca.ok) expect(resMarca.erros.marca).toBeDefined();

    const nomeLongo = 'N'.repeat(101);
    const resNome = validarProduto({ ...produtoValidoBase, nome: nomeLongo });
    expect(resNome.ok).toBe(false);
    if (!resNome.ok) expect(resNome.erros.nome).toBeDefined();

    const descLonga = 'D'.repeat(2001);
    const resDesc = validarProduto({ ...produtoValidoBase, descricao: descLonga });
    expect(resDesc.ok).toBe(false);
    if (!resDesc.ok) expect(resDesc.erros.descricao).toBeDefined();

    const corLonga = 'C'.repeat(51);
    const resCor = validarProduto({ ...produtoValidoBase, corArmacao: corLonga });
    expect(resCor.ok).toBe(false);
    if (!resCor.ok) expect(resCor.erros.corArmacao).toBeDefined();
  });

  it('deve recusar tipo e publico invalidos e aceitar validos', () => {
    const resTipoInvalido = validarProduto({ ...produtoValidoBase, tipo: 'oculos_magicos' });
    expect(resTipoInvalido.ok).toBe(false);
    if (!resTipoInvalido.ok) expect(resTipoInvalido.erros.tipo).toBeDefined();

    const resPublicoInvalido = validarProduto({ ...produtoValidoBase, publico: 'marciano' });
    expect(resPublicoInvalido.ok).toBe(false);
    if (!resPublicoInvalido.ok) expect(resPublicoInvalido.erros.publico).toBeDefined();

    for (const tipo of TIPOS_PRODUTO) {
      const res = validarProduto({ ...produtoValidoBase, tipo: tipo.id });
      expect(res.ok).toBe(true);
    }

    for (const pub of PUBLICOS) {
      const res = validarProduto({ ...produtoValidoBase, publico: pub });
      expect(res.ok).toBe(true);
    }
  });

  it('deve limitar a quantidade de fotos extras em no maximo 8', () => {
    const noveFotos = Array.from({ length: 9 }, (_, i) => ({
      chave: `lojas/loja-1/foto_extra/${i}.jpg`,
      ordem: i,
    }));

    const res = validarProduto({ ...produtoValidoBase, fotosExtras: noveFotos });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.erros.fotosExtras).toBeDefined();

    const oitoFotos = Array.from({ length: 8 }, (_, i) => ({
      chave: `lojas/loja-1/foto_extra/${i}.jpg`,
      ordem: i,
    }));
    const resOito = validarProduto({ ...produtoValidoBase, fotosExtras: oitoFotos });
    expect(resOito.ok).toBe(true);
  });
});

describe('validarConfiguracoes (@provotica/shared)', () => {
  it('deve aprovar configuracoes padrao vazias e aplicar defaults', () => {
    const res = validarConfiguracoes({});
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.dados.corPrincipal).toBe('#002BFD');
    expect(res.dados.layout).toBe('classico');
    expect(res.dados.mostrarPreco).toBe(true);
    expect(res.dados.mostrarDesconto).toBe(true);
    expect(res.dados.freteAtivo).toBe(false);
    expect(res.dados.mensagemQueroEste).toContain('Olá!');
  });

  it('deve aprovar configuracoes customizadas validas', () => {
    const config = {
      corPrincipal: '#FF0055',
      layout: 'moderno',
      mensagemQueroEste: 'Gostei do {modelo}',
      mostrarPreco: false,
      mostrarDesconto: false,
      freteAtivo: true,
      freteTexto: 'Frete grátis para todo o estado',
      freteRegiao: 'São Paulo e Grande SP',
      logoChave: 'lojas/loja-1/logo/minha-otica.png',
    };

    const res = validarConfiguracoes(config);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.dados.corPrincipal).toBe('#FF0055');
    expect(res.dados.layout).toBe('moderno');
    expect(res.dados.mostrarPreco).toBe(false);
    expect(res.dados.freteAtivo).toBe(true);
    expect(res.dados.freteTexto).toBe('Frete grátis para todo o estado');
    expect(res.dados.logoChave).toBe('lojas/loja-1/logo/minha-otica.png');
  });

  it('deve recusar cor principal com formato invalido', () => {
    expect(validarConfiguracoes({ corPrincipal: 'vermelho' }).ok).toBe(false);
    expect(validarConfiguracoes({ corPrincipal: '#FFF' }).ok).toBe(false);
    expect(validarConfiguracoes({ corPrincipal: '#GGGGGG' }).ok).toBe(false);
    expect(validarConfiguracoes({ corPrincipal: '123456' }).ok).toBe(false);
  });

  it('deve recusar layout inexistente', () => {
    const res = validarConfiguracoes({ layout: 'layout_futurista' });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.erros.layout).toBeDefined();

    for (const lay of LAYOUTS) {
      expect(validarConfiguracoes({ layout: lay }).ok).toBe(true);
    }
  });

  it('deve recusar mensagem com mais de 500 caracteres', () => {
    const msg500 = 'A'.repeat(500);
    const res500 = validarConfiguracoes({ mensagemQueroEste: msg500 });
    expect(res500.ok).toBe(true);

    const msg501 = 'A'.repeat(501);
    const res501 = validarConfiguracoes({ mensagemQueroEste: msg501 });
    expect(res501.ok).toBe(false);
    if (!res501.ok) expect(res501.erros.mensagemQueroEste).toBeDefined();
  });

  it('deve recusar logo com extensao SVG', () => {
    const res = validarConfiguracoes({ logoChave: 'lojas/loja-1/logo/logo.svg' });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.erros.logoChave).toContain('SVG');

    const resPng = validarConfiguracoes({ logoChave: 'lojas/loja-1/logo/logo.png' });
    expect(resPng.ok).toBe(true);
  });

  it('deve recusar textos de frete acima do limite de 100 caracteres', () => {
    const longo = 'F'.repeat(101);
    const resTexto = validarConfiguracoes({ freteTexto: longo });
    expect(resTexto.ok).toBe(false);
    if (!resTexto.ok) expect(resTexto.erros.freteTexto).toBeDefined();

    const resRegiao = validarConfiguracoes({ freteRegiao: longo });
    expect(resRegiao.ok).toBe(false);
    if (!resRegiao.ok) expect(resRegiao.erros.freteRegiao).toBeDefined();
  });
});
