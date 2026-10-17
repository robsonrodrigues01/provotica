import { describe, it, expect } from 'vitest';
import {
  normalizarTexto,
  precoFinalCentavos,
  rotuloPreco,
  filtrarCatalogo,
  opcoesDeFiltro,
  montarLinkWhatsApp,
  urlProduto,
  filtrosParaQuery,
  queryParaFiltros,
  type ProdutoParaFiltro,
  type ConfigParaFiltro,
  type FiltrosCatalogo,
} from '../src/catalogo';

describe('Catalogo Publico e Filtros (@provotica/shared)', () => {
  describe('normalizarTexto', () => {
    it('deve remover acentos, converter para minusculas e fazer trim', () => {
      expect(normalizarTexto('  Óculos  ')).toBe('oculos');
      expect(normalizarTexto('Armação')).toBe('armacao');
      expect(normalizarTexto('AVIAÇÃO')).toBe('aviacao');
      expect(normalizarTexto('Éxito Ímpar Úmido')).toBe('exito impar umido');
      expect(normalizarTexto('À luz da manhã')).toBe('a luz da manha');
    });

    it('deve converter multiplos espacos internos em um unico espaco', () => {
      expect(normalizarTexto('óculos   de    sol   masculino')).toBe('oculos de sol masculino');
      expect(normalizarTexto('  Ray   Ban   Aviador  ')).toBe('ray ban aviador');
    });

    it('deve lidar com valores vazios, nulos ou indefinidos', () => {
      expect(normalizarTexto('')).toBe('');
      expect(normalizarTexto('   ')).toBe('');
      expect(normalizarTexto(null)).toBe('');
      expect(normalizarTexto(undefined)).toBe('');
    });
  });

  describe('precoFinalCentavos', () => {
    it('deve retornar null quando produto ou preco forem invalidos ou ausentes', () => {
      expect(precoFinalCentavos(null, true)).toBeNull();
      expect(precoFinalCentavos(undefined, true)).toBeNull();
      expect(precoFinalCentavos({ precoCentavos: null }, true)).toBeNull();
      expect(precoFinalCentavos({ precoCentavos: undefined }, true)).toBeNull();
      expect(precoFinalCentavos({ precoCentavos: -100 }, true)).toBeNull();
    });

    it('deve retornar preco cheio quando mostrarDesconto for falso', () => {
      expect(precoFinalCentavos({ precoCentavos: 19999, descontoPercentual: 15 }, false)).toBe(19999);
      expect(precoFinalCentavos({ precoCentavos: 10000, descontoPercentual: 50 }, false)).toBe(10000);
    });

    it('deve lidar corretamente com descontos 0% e 100%', () => {
      expect(precoFinalCentavos({ precoCentavos: 25000, descontoPercentual: 0 }, true)).toBe(25000);
      expect(precoFinalCentavos({ precoCentavos: 25000, descontoPercentual: null }, true)).toBe(25000);
      expect(precoFinalCentavos({ precoCentavos: 25000, descontoPercentual: 100 }, true)).toBe(0);
    });

    it('deve arredondar centavos inteiros com precisao (caso R$ 199,99 com 15%)', () => {
      // 19999 * (100 - 15) / 100 = 19999 * 0.85 = 16999.15 -> arredonda para 16999
      expect(precoFinalCentavos({ precoCentavos: 19999, descontoPercentual: 15 }, true)).toBe(16999);
      // R$ 100,00 com 33% de desconto = 6700
      expect(precoFinalCentavos({ precoCentavos: 10000, descontoPercentual: 33 }, true)).toBe(6700);
      // R$ 49,90 com 10% de desconto = 4990 * 0.9 = 4491
      expect(precoFinalCentavos({ precoCentavos: 4990, descontoPercentual: 10 }, true)).toBe(4491);
    });
  });

  describe('rotuloPreco', () => {
    const configPadrao: ConfigParaFiltro = {
      mostrarPreco: true,
      mostrarDesconto: true,
    };

    it('deve retornar consulte quando mostrarPreco for falso', () => {
      const rotulo = rotuloPreco({ precoCentavos: 19999 }, { mostrarPreco: false, mostrarDesconto: true });
      expect(rotulo).toEqual({
        tipo: 'consulte',
        texto: 'Consulte no WhatsApp',
      });
    });

    it('deve retornar consulte quando produto nao tiver preco ou preco for menor ou igual a zero', () => {
      expect(rotuloPreco({ precoCentavos: null }, configPadrao)).toEqual({
        tipo: 'consulte',
        texto: 'Consulte no WhatsApp',
      });
      expect(rotuloPreco({ precoCentavos: undefined }, configPadrao)).toEqual({
        tipo: 'consulte',
        texto: 'Consulte no WhatsApp',
      });
      expect(rotuloPreco({ precoCentavos: 0 }, configPadrao)).toEqual({
        tipo: 'consulte',
        texto: 'Consulte no WhatsApp',
      });
      expect(rotuloPreco({ precoCentavos: -50 }, configPadrao)).toEqual({
        tipo: 'consulte',
        texto: 'Consulte no WhatsApp',
      });
    });

    it('deve formatar preco cheio sem desconto quando desconto nao existir ou for 0', () => {
      const rotulo = rotuloPreco({ precoCentavos: 19999, descontoPercentual: 0 }, configPadrao);
      expect(rotulo).toEqual({
        tipo: 'preco',
        texto: 'R$ 199,99',
      });
      expect(rotulo.textoOriginal).toBeUndefined();
      expect(rotulo.desconto).toBeUndefined();
    });

    it('deve formatar preco com desconto ativo quando mostrarDesconto for verdadeiro e desconto > 0', () => {
      const rotulo = rotuloPreco({ precoCentavos: 19999, descontoPercentual: 15 }, configPadrao);
      expect(rotulo).toEqual({
        tipo: 'preco',
        texto: 'R$ 169,99',
        textoOriginal: 'R$ 199,99',
        desconto: 15,
      });
    });

    it('deve ignorar desconto quando mostrarDesconto for falso', () => {
      const rotulo = rotuloPreco(
        { precoCentavos: 19999, descontoPercentual: 15 },
        { mostrarPreco: true, mostrarDesconto: false }
      );
      expect(rotulo).toEqual({
        tipo: 'preco',
        texto: 'R$ 199,99',
      });
      expect(rotulo.textoOriginal).toBeUndefined();
      expect(rotulo.desconto).toBeUndefined();
    });

    it('deve formatar corretamente desconto de 100%', () => {
      const rotulo = rotuloPreco({ precoCentavos: 10000, descontoPercentual: 100 }, configPadrao);
      expect(rotulo).toEqual({
        tipo: 'preco',
        texto: 'R$ 0,00',
        textoOriginal: 'R$ 100,00',
        desconto: 100,
      });
    });

    it('deve permitir formatacao sem simbolo quando solicitado', () => {
      const rotulo = rotuloPreco({ precoCentavos: 19999, descontoPercentual: 15 }, configPadrao, false);
      expect(rotulo).toEqual({
        tipo: 'preco',
        texto: '169,99',
        textoOriginal: '199,99',
        desconto: 15,
      });
    });
  });

  describe('filtrarCatalogo', () => {
    const configVisivel: ConfigParaFiltro = {
      mostrarPreco: true,
      mostrarDesconto: true,
    };

    const configPrecoOculto: ConfigParaFiltro = {
      mostrarPreco: false,
      mostrarDesconto: false,
    };

    const produtosBase: ProdutoParaFiltro[] = [
      {
        id: '1',
        marca: 'Ray-Ban',
        nome: 'Aviador Clássico',
        tipo: 'solar',
        publico: 'unissex',
        precoCentavos: 19999,
        descontoPercentual: 15, // final 16999
      },
      {
        id: '2',
        marca: 'Oakley',
        nome: 'Holbrook Esporte',
        tipo: 'esportivo',
        publico: 'masculino',
        precoCentavos: 25000,
        descontoPercentual: 0, // final 25000
      },
      {
        id: '3',
        marca: 'Chilli Beans',
        nome: 'Redondo Metal Óculos',
        tipo: 'armacao_grau',
        publico: 'feminino',
        precoCentavos: 12000,
        descontoPercentual: 10, // final 10800
      },
      {
        id: '4',
        marca: 'Prada',
        nome: 'Elegance Grau',
        tipo: 'armacao_grau',
        publico: 'feminino',
        precoCentavos: null, // sem preco
        descontoPercentual: null,
      },
      {
        id: '5',
        marca: 'Ray-Ban',
        nome: 'Wayfarer Retrô',
        tipo: 'solar',
        publico: 'masculino',
        precoCentavos: 35000,
        descontoPercentual: 20, // final 28000
      },
    ];

    it('busca com acento: termo com acento deve casar modelo ou marca sem acento e vice-versa', () => {
      const res1 = filtrarCatalogo(produtosBase, { q: 'óculos' }, configVisivel);
      expect(res1.map((p) => p.id)).toEqual(['3']);

      const res2 = filtrarCatalogo(produtosBase, { q: 'oculos' }, configVisivel);
      expect(res2.map((p) => p.id)).toEqual(['3']);

      const res3 = filtrarCatalogo(produtosBase, { q: 'classico' }, configVisivel);
      expect(res3.map((p) => p.id)).toEqual(['1']);

      const res4 = filtrarCatalogo(produtosBase, { q: 'Clássico' }, configVisivel);
      expect(res4.map((p) => p.id)).toEqual(['1']);
    });

    it('busca sem diferenciacao de maiusculas e minusculas', () => {
      const res1 = filtrarCatalogo(produtosBase, { q: 'RAY-BAN' }, configVisivel);
      expect(res1.map((p) => p.id)).toEqual(['1', '5']);

      const res2 = filtrarCatalogo(produtosBase, { q: 'oakley' }, configVisivel);
      expect(res2.map((p) => p.id)).toEqual(['2']);
    });

    it('busca com varias palavras: cada palavra deve aparecer em marca + nome', () => {
      const res = filtrarCatalogo(produtosBase, { q: 'ray aviador' }, configVisivel);
      expect(res.map((p) => p.id)).toEqual(['1']);

      const resWayfarer = filtrarCatalogo(produtosBase, { q: 'ray-ban retro' }, configVisivel);
      expect(resWayfarer.map((p) => p.id)).toEqual(['5']);
    });

    it('busca que nao casa com nenhum produto deve retornar lista vazia', () => {
      const res = filtrarCatalogo(produtosBase, { q: 'termo-inexistente-12345' }, configVisivel);
      expect(res).toEqual([]);
    });

    it('marca vs modelo: deve encontrar pelo nome da marca ou pelo nome do modelo', () => {
      const porMarca = filtrarCatalogo(produtosBase, { q: 'Oakley' }, configVisivel);
      expect(porMarca.map((p) => p.id)).toEqual(['2']);

      const porModelo = filtrarCatalogo(produtosBase, { q: 'Holbrook' }, configVisivel);
      expect(porModelo.map((p) => p.id)).toEqual(['2']);
    });

    it('filtro isolado por tipo', () => {
      const solar = filtrarCatalogo(produtosBase, { tipo: 'solar' }, configVisivel);
      expect(solar.map((p) => p.id)).toEqual(['1', '5']);

      const grau = filtrarCatalogo(produtosBase, { tipo: 'armacao_grau' }, configVisivel);
      expect(grau.map((p) => p.id)).toEqual(['3', '4']);

      const esportivo = filtrarCatalogo(produtosBase, { tipo: 'esportivo' }, configVisivel);
      expect(esportivo.map((p) => p.id)).toEqual(['2']);
    });

    it('filtro isolado por publico', () => {
      const masc = filtrarCatalogo(produtosBase, { publico: 'masculino' }, configVisivel);
      expect(masc.map((p) => p.id)).toEqual(['2', '5']);

      const fem = filtrarCatalogo(produtosBase, { publico: 'feminino' }, configVisivel);
      expect(fem.map((p) => p.id)).toEqual(['3', '4']);

      const uni = filtrarCatalogo(produtosBase, { publico: 'unissex' }, configVisivel);
      expect(uni.map((p) => p.id)).toEqual(['1']);
    });

    it('filtro isolado por marca', () => {
      const rayban = filtrarCatalogo(produtosBase, { marca: 'Ray-Ban' }, configVisivel);
      expect(rayban.map((p) => p.id)).toEqual(['1', '5']);

      const prada = filtrarCatalogo(produtosBase, { marca: 'prada' }, configVisivel);
      expect(prada.map((p) => p.id)).toEqual(['4']);
    });

    it('filtros combinados (marca + tipo + publico)', () => {
      const res = filtrarCatalogo(
        produtosBase,
        {
          marca: 'Ray-Ban',
          tipo: 'solar',
          publico: 'masculino',
        },
        configVisivel
      );
      expect(res.map((p) => p.id)).toEqual(['5']);
    });

    it('filtro por faixa de preco usa preco final exibido', () => {
      // P1: final 16999
      // P2: final 25000
      // P3: final 10800
      // P4: sem preco (excluido)
      // P5: final 28000
      const resFaixa = filtrarCatalogo(
        produtosBase,
        {
          precoMinCentavos: 20000,
          precoMaxCentavos: 30000,
        },
        configVisivel
      );
      expect(resFaixa.map((p) => p.id)).toEqual(['2', '5']);

      const resMin = filtrarCatalogo(produtosBase, { precoMinCentavos: 26000 }, configVisivel);
      expect(resMin.map((p) => p.id)).toEqual(['5']);

      const resMax = filtrarCatalogo(produtosBase, { precoMaxCentavos: 15000 }, configVisivel);
      expect(resMax.map((p) => p.id)).toEqual(['3']);
    });

    it('preco oculto deve IGNORAR o filtro de faixa de preco', () => {
      const res = filtrarCatalogo(
        produtosBase,
        {
          precoMinCentavos: 50000, // nenhum produto atinge este valor
          precoMaxCentavos: 90000,
        },
        configPrecoOculto
      );
      // Todos os produtos passam intactos
      expect(res.map((p) => p.id)).toEqual(['1', '2', '3', '4', '5']);
    });

    it('produtos sem preco sao mantidos se nao houver filtro de preco ativo', () => {
      const res = filtrarCatalogo(produtosBase, { marca: 'Prada' }, configVisivel);
      expect(res.map((p) => p.id)).toEqual(['4']);
    });

    it('produtos sem preco sao excluidos quando ha filtro de preco ativo e o preco e exibido', () => {
      const res = filtrarCatalogo(
        produtosBase,
        {
          marca: 'Prada',
          precoMinCentavos: 0,
        },
        configVisivel
      );
      expect(res).toEqual([]);
    });
  });

  describe('opcoesDeFiltro', () => {
    const produtos: ProdutoParaFiltro[] = [
      { id: '1', marca: 'Ray-Ban', nome: 'A', tipo: 'solar', publico: 'masculino', precoCentavos: 20000, descontoPercentual: 0 },
      { id: '2', marca: 'Ray-Ban', nome: 'B', tipo: 'solar', publico: 'feminino', precoCentavos: 15000, descontoPercentual: 0 },
      { id: '3', marca: 'Oakley', nome: 'C', tipo: 'solar', publico: 'masculino', precoCentavos: 30000, descontoPercentual: 10 }, // final 27000
      { id: '4', marca: 'Chilli Beans', nome: 'D', tipo: 'armacao_grau', publico: 'unissex', precoCentavos: 10000, descontoPercentual: 0 },
      { id: '5', marca: 'Vogue', nome: 'E', tipo: 'armacao_grau', publico: 'feminino', precoCentavos: null },
    ];

    it('deve contar quantidades por tipo e ordenar por qtd desc e depois nome', () => {
      const opcoes = opcoesDeFiltro(produtos, { mostrarPreco: true, mostrarDesconto: true });
      expect(opcoes.tipos).toEqual([
        { valor: 'solar', rotulo: 'Solar', qtd: 3 },
        { valor: 'armacao_grau', rotulo: 'Armação de grau', qtd: 2 },
      ]);
    });

    it('deve contar quantidades por publico com rotulos amigaveis e ordenacao correta', () => {
      const opcoes = opcoesDeFiltro(produtos, { mostrarPreco: true, mostrarDesconto: true });
      // feminino (2), masculino (2), unissex (1) -> desempate alfabetico: Feminino antes de Masculino
      expect(opcoes.publicos).toEqual([
        { valor: 'feminino', rotulo: 'Feminino', qtd: 2 },
        { valor: 'masculino', rotulo: 'Masculino', qtd: 2 },
        { valor: 'unissex', rotulo: 'Unissex', qtd: 1 },
      ]);
    });

    it('deve contar marcas e ordenar por quantidade desc e depois nome', () => {
      const opcoes = opcoesDeFiltro(produtos, { mostrarPreco: true, mostrarDesconto: true });
      expect(opcoes.marcas).toEqual([
        { valor: 'Ray-Ban', rotulo: 'Ray-Ban', qtd: 2 },
        { valor: 'Chilli Beans', rotulo: 'Chilli Beans', qtd: 1 },
        { valor: 'Oakley', rotulo: 'Oakley', qtd: 1 },
        { valor: 'Vogue', rotulo: 'Vogue', qtd: 1 },
      ]);
    });

    it('deve calcular faixaPreco min e max em centavos quando preco for exibido', () => {
      // precos finais: 20000, 15000, 27000, 10000 -> min 10000, max 27000
      const opcoes = opcoesDeFiltro(produtos, { mostrarPreco: true, mostrarDesconto: true });
      expect(opcoes.faixaPreco).toEqual({
        min: 10000,
        max: 27000,
      });
    });

    it('deve devolver faixaPreco null quando mostrarPreco for falso', () => {
      const opcoes = opcoesDeFiltro(produtos, { mostrarPreco: false, mostrarDesconto: true });
      expect(opcoes.faixaPreco).toBeNull();
    });

    it('deve devolver faixaPreco null quando nenhum produto tiver preco', () => {
      const produtosSemPreco: ProdutoParaFiltro[] = [
        { id: '1', marca: 'A', nome: 'B', precoCentavos: null },
        { id: '2', marca: 'C', nome: 'D', precoCentavos: undefined },
      ];
      const opcoes = opcoesDeFiltro(produtosSemPreco, { mostrarPreco: true, mostrarDesconto: true });
      expect(opcoes.faixaPreco).toBeNull();
    });
  });

  describe('montarLinkWhatsApp', () => {
    it('deve manter apenas digitos do numero e codificar mensagem preservando quebras de linha e caracteres especiais', () => {
      const whatsappFormatado = '(51) 99999-0000';
      const mensagem = 'Olá! Gostaria de saber mais sobre o modelo Aviador.\nPossui garantia? Link: https://otica.com.br/p/123?origem=zap&campanha=fase3';

      const url = montarLinkWhatsApp(whatsappFormatado, mensagem);

      expect(url.startsWith('https://wa.me/51999990000?text=')).toBe(true);
      expect(url).toContain('%0A'); // quebra de linha codificada
      expect(url).toContain('%26'); // & codificado
      expect(url).toContain('%3F'); // ? codificado

      // Confere que decodeURIComponent devolve a mensagem exata
      const encodedMsg = url.replace('https://wa.me/51999990000?text=', '');
      expect(decodeURIComponent(encodedMsg)).toBe(mensagem);
    });

    it('deve remover +, espacos, tracos e parenteses sem alterar digitos', () => {
      const url = montarLinkWhatsApp('+55 (11) 98765-4321', 'Teste');
      expect(url.startsWith('https://wa.me/5511987654321?text=')).toBe(true);
    });

    it('deve funcionar com mensagem vazia ou nula', () => {
      expect(montarLinkWhatsApp('5511999998888', '')).toBe('https://wa.me/5511999998888?text=');
    });
  });

  describe('urlProduto', () => {
    it('deve montar a URL do produto em ambiente de desenvolvimento padrao', () => {
      expect(urlProduto('otica-do-povo', 'prod-uuid-123')).toBe(
        'http://otica-do-povo.localhost:3000/p/prod-uuid-123'
      );
    });

    it('deve montar a URL do produto com dominio base personalizado', () => {
      expect(urlProduto('otica-do-povo', 'prod-uuid-123', 'provotica.com.br')).toBe(
        'https://otica-do-povo.provotica.com.br/p/prod-uuid-123'
      );
    });
  });

  describe('filtrosParaQuery e queryParaFiltros (Ida e Volta)', () => {
    it('deve converter filtros em query string e recuperar o objeto original perfeitamente', () => {
      const filtros: FiltrosCatalogo = {
        q: 'óculos ray-ban',
        tipo: 'solar',
        publico: 'unissex',
        marca: 'Ray-Ban',
        precoMinCentavos: 15000,
        precoMaxCentavos: 35000,
      };

      const queryString = filtrosParaQuery(filtros);
      expect(queryString).toContain('q=%C3%B3culos+ray-ban');
      expect(queryString).toContain('tipo=solar');
      expect(queryString).toContain('publico=unissex');
      expect(queryString).toContain('marca=Ray-Ban');
      expect(queryString).toContain('min=15000');
      expect(queryString).toContain('max=35000');

      const recuperado = queryParaFiltros(queryString);
      expect(recuperado).toEqual(filtros);
    });

    it('deve ignorar valores vazios, espacos e precos invalidos na ida e na volta', () => {
      const filtrosVazios: FiltrosCatalogo = {
        q: '   ',
        tipo: '',
        publico: undefined,
        marca: '',
        precoMinCentavos: -10,
        precoMaxCentavos: Number.NaN,
      };

      const query = filtrosParaQuery(filtrosVazios);
      expect(query).toBe('');

      const recuperadoVazio = queryParaFiltros(query);
      expect(recuperadoVazio).toEqual({});
    });

    it('deve ignorar parametros invalidos ou vazios vindos de URLSearchParams', () => {
      const queryInvalida = '?q=&tipo=&publico=   &min=abc&max=-500';
      const recuperado = queryParaFiltros(queryInvalida);
      expect(recuperado).toEqual({});
    });

    it('deve aceitar instancia de URLSearchParams ou objeto chave-valor', () => {
      const params = new URLSearchParams('tipo=esportivo&min=20000');
      const resultadoParams = queryParaFiltros(params);
      expect(resultadoParams).toEqual({
        tipo: 'esportivo',
        precoMinCentavos: 20000,
      });

      const obj = { marca: 'Oakley', max: '50000' };
      const resultadoObj = queryParaFiltros(obj);
      expect(resultadoObj).toEqual({
        marca: 'Oakley',
        precoMaxCentavos: 50000,
      });
    });

    it('deve suportar ida e volta para filtros parciais', () => {
      const parcial1: FiltrosCatalogo = { q: 'solar' };
      expect(queryParaFiltros(filtrosParaQuery(parcial1))).toEqual(parcial1);

      const parcial2: FiltrosCatalogo = { precoMinCentavos: 5000 };
      expect(queryParaFiltros(filtrosParaQuery(parcial2))).toEqual(parcial2);

      const parcial3: FiltrosCatalogo = { marca: 'Prada', precoMaxCentavos: 80000 };
      expect(queryParaFiltros(filtrosParaQuery(parcial3))).toEqual(parcial3);
    });
  });
});
