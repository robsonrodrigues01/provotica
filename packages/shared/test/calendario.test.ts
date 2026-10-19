import { describe, it, expect } from 'vitest';
import {
  calcularPascoa,
  calcularSextaFeiraSanta,
  feriadosNacionais,
  feriadosDoAno,
  FERIADOS_ESTADUAIS,
  dataLocalSaoPaulo,
  instanteSaoPaulo,
  ehDiaUtil,
  proximoDiaUtil,
  adicionarDiasUteis,
  diasUteisEntre,
  foraDoArEm,
  opcoesDoAmbiente,
} from '../src/calendario';

describe('Calculo da Pascoa e Sexta-feira Santa', () => {
  it('calcula a Pascoa conhecida para os anos de 2026 a 2030', () => {
    expect(calcularPascoa(2026)).toBe('2026-04-05');
    expect(calcularPascoa(2027)).toBe('2027-03-28');
    expect(calcularPascoa(2028)).toBe('2028-04-16');
    expect(calcularPascoa(2029)).toBe('2029-04-01');
    expect(calcularPascoa(2030)).toBe('2030-04-21');
  });

  it('calcula a Sexta-feira Santa exatamente 2 dias antes da Pascoa', () => {
    expect(calcularSextaFeiraSanta(2026)).toBe('2026-04-03');
    expect(calcularSextaFeiraSanta(2027)).toBe('2027-03-26');
    expect(calcularSextaFeiraSanta(2028)).toBe('2028-04-14');
    expect(calcularSextaFeiraSanta(2029)).toBe('2029-03-30');
    expect(calcularSextaFeiraSanta(2030)).toBe('2030-04-19');
  });
});

describe('Feriados nacionais e estaduais', () => {
  it('contem os 10 feriados nacionais obrigatorios em 2026', () => {
    const feriados = feriadosNacionais(2026);
    expect(feriados).toHaveLength(10);
    expect(feriados).toContain('2026-01-01');
    expect(feriados).toContain('2026-04-03');
    expect(feriados).toContain('2026-04-21');
    expect(feriados).toContain('2026-05-01');
    expect(feriados).toContain('2026-09-07');
    expect(feriados).toContain('2026-10-12');
    expect(feriados).toContain('2026-11-02');
    expect(feriados).toContain('2026-11-15');
    expect(feriados).toContain('2026-11-20');
    expect(feriados).toContain('2026-12-25');
  });

  it('retorna os feriados nacionais ordenados cronologicamente', () => {
    const feriados = feriadosNacionais(2027);
    const copia = [...feriados].sort();
    expect(feriados).toEqual(copia);
  });

  it('reconhece feriados estaduais minimos para SP e RS', () => {
    expect(FERIADOS_ESTADUAIS.SP).toEqual(['07-09']);
    expect(FERIADOS_ESTADUAIS.RS).toEqual(['09-20']);

    const feriadosSP = feriadosDoAno(2026, { uf: 'SP' });
    expect(feriadosSP).toContain('2026-07-09');

    const feriadosRS = feriadosDoAno(2026, { uf: 'RS' });
    expect(feriadosRS).toContain('2026-09-20');

    const feriadosPadrao = feriadosDoAno(2026);
    expect(feriadosPadrao).not.toContain('2026-07-09');
    expect(feriadosPadrao).not.toContain('2026-09-20');
  });

  it('normaliza a sigla da UF mesmo se enviada em minusculas ou com espacos', () => {
    const feriadosSP = feriadosDoAno(2026, { uf: '  sp  ' });
    expect(feriadosSP).toContain('2026-07-09');

    const feriadosRS = feriadosDoAno(2026, { uf: 'rs' });
    expect(feriadosRS).toContain('2026-09-20');
  });

  it('incorpora feriados extras e ignora extras de outros anos', () => {
    const opcoes = {
      extras: ['2026-03-15', '2027-08-20', '  ', '2026-11-25'],
    };
    const feriados2026 = feriadosDoAno(2026, opcoes);
    expect(feriados2026).toContain('2026-03-15');
    expect(feriados2026).toContain('2026-11-25');
    expect(feriados2026).not.toContain('2027-08-20');

    const feriados2027 = feriadosDoAno(2027, opcoes);
    expect(feriados2027).toContain('2027-08-20');
    expect(feriados2027).not.toContain('2026-03-15');
  });

  it('le opcoes do ambiente a partir do objeto informado', () => {
    const env = {
      BILLING_UF: 'RS',
      BILLING_FERIADOS_EXTRAS: '2026-03-10, 2026-05-20, , 2026-08-11',
    };
    const opts = opcoesDoAmbiente(env);
    expect(opts.uf).toBe('RS');
    expect(opts.extras).toEqual(['2026-03-10', '2026-05-20', '2026-08-11']);

    const feriados = feriadosDoAno(2026, opts);
    expect(feriados).toContain('2026-09-20');
    expect(feriados).toContain('2026-03-10');
    expect(feriados).toContain('2026-05-20');
    expect(feriados).toContain('2026-08-11');
  });

  it('lida com ambiente vazio ou sem variaveis de calendario', () => {
    const opts = opcoesDoAmbiente({});
    expect(opts.uf).toBeUndefined();
    expect(opts.extras).toBeUndefined();
  });
});

describe('Verificacao de dia util (ehDiaUtil)', () => {
  it('identifica dias de semana normais como uteis', () => {
    expect(ehDiaUtil('2026-10-14')).toBe(true);
    expect(ehDiaUtil('2026-10-15')).toBe(true);
    expect(ehDiaUtil('2026-10-16')).toBe(true);
    expect(ehDiaUtil('2026-10-19')).toBe(true);
  });

  it('identifica sabado e domingo como nao uteis', () => {
    expect(ehDiaUtil('2026-10-17')).toBe(false);
    expect(ehDiaUtil('2026-10-18')).toBe(false);
  });

  it('identifica feriados nacionais como nao uteis', () => {
    expect(ehDiaUtil('2026-01-01')).toBe(false);
    expect(ehDiaUtil('2026-04-03')).toBe(false);
    expect(ehDiaUtil('2026-04-21')).toBe(false);
    expect(ehDiaUtil('2026-05-01')).toBe(false);
    expect(ehDiaUtil('2026-09-07')).toBe(false);
    expect(ehDiaUtil('2026-10-12')).toBe(false);
    expect(ehDiaUtil('2026-11-02')).toBe(false);
    expect(ehDiaUtil('2026-11-15')).toBe(false);
    expect(ehDiaUtil('2026-11-20')).toBe(false);
    expect(ehDiaUtil('2026-12-25')).toBe(false);
  });

  it('respeita feriados estaduais e extras conforme opcoes', () => {
    expect(ehDiaUtil('2026-07-09')).toBe(true);
    expect(ehDiaUtil('2026-07-09', { uf: 'SP' })).toBe(false);

    expect(ehDiaUtil('2029-09-20')).toBe(true);
    expect(ehDiaUtil('2029-09-20', { uf: 'RS' })).toBe(false);

    expect(ehDiaUtil('2026-06-15')).toBe(true);
    expect(ehDiaUtil('2026-06-15', { extras: ['2026-06-15'] })).toBe(false);
  });
});

describe('Proximo dia util e adicao de dias uteis', () => {
  it('retorna o proximo dia util a partir de uma data', () => {
    expect(proximoDiaUtil('2026-10-14')).toBe('2026-10-15');
    expect(proximoDiaUtil('2026-10-16')).toBe('2026-10-19');
    expect(proximoDiaUtil('2026-10-17')).toBe('2026-10-19');
    expect(proximoDiaUtil('2026-10-18')).toBe('2026-10-19');
  });

  it('pula feriados nacionais ao buscar proximo dia util', () => {
    expect(proximoDiaUtil('2026-04-02')).toBe('2026-04-06');
    expect(proximoDiaUtil('2026-12-24')).toBe('2026-12-28');
  });

  it('adicionarDiasUteis com n = 0 retorna a propria data', () => {
    expect(adicionarDiasUteis('2026-10-14', 0)).toBe('2026-10-14');
  });

  it('adicionarDiasUteis avancando varios dias em semana normal', () => {
    expect(adicionarDiasUteis('2026-10-14', 1)).toBe('2026-10-15');
    expect(adicionarDiasUteis('2026-10-14', 2)).toBe('2026-10-16');
    expect(adicionarDiasUteis('2026-10-14', 3)).toBe('2026-10-19');
  });

  it('adicionarDiasUteis a partir de sexta-feira pula fim de semana', () => {
    expect(adicionarDiasUteis('2026-10-16', 1)).toBe('2026-10-19');
    expect(adicionarDiasUteis('2026-10-16', 2)).toBe('2026-10-20');
    expect(adicionarDiasUteis('2026-10-16', 3)).toBe('2026-10-21');
  });

  it('adicionarDiasUteis a partir de sabado ou domingo', () => {
    expect(adicionarDiasUteis('2026-10-17', 1)).toBe('2026-10-19');
    expect(adicionarDiasUteis('2026-10-17', 2)).toBe('2026-10-20');
    expect(adicionarDiasUteis('2026-10-17', 3)).toBe('2026-10-21');

    expect(adicionarDiasUteis('2026-10-18', 1)).toBe('2026-10-19');
    expect(adicionarDiasUteis('2026-10-18', 3)).toBe('2026-10-21');
  });

  it('adicionarDiasUteis atravessando feriado nacional e ano novo', () => {
    expect(adicionarDiasUteis('2026-12-30', 2)).toBe('2027-01-04');
    expect(adicionarDiasUteis('2026-12-30', 3)).toBe('2027-01-05');
  });

  it('adicionarDiasUteis com valores negativos recua dias uteis', () => {
    expect(adicionarDiasUteis('2026-10-19', -1)).toBe('2026-10-16');
    expect(adicionarDiasUteis('2026-10-19', -2)).toBe('2026-10-15');
    expect(adicionarDiasUteis('2026-10-19', -3)).toBe('2026-10-14');
  });
});

describe('Contagem de dias uteis entre datas (diasUteisEntre)', () => {
  it('retorna 0 quando as duas datas sao identicas', () => {
    expect(diasUteisEntre('2026-10-14', '2026-10-14')).toBe(0);
    expect(diasUteisEntre('2026-10-17', '2026-10-17')).toBe(0);
  });

  it('conta dias uteis consecutivos e atraves de fins de semana', () => {
    expect(diasUteisEntre('2026-10-14', '2026-10-15')).toBe(1);
    expect(diasUteisEntre('2026-10-14', '2026-10-16')).toBe(2);
    expect(diasUteisEntre('2026-10-14', '2026-10-19')).toBe(3);
    expect(diasUteisEntre('2026-10-16', '2026-10-19')).toBe(1);
  });

  it('retorna 0 entre sabado e domingo', () => {
    expect(diasUteisEntre('2026-10-17', '2026-10-18')).toBe(0);
  });

  it('desconta feriados nacionais e estaduais', () => {
    expect(diasUteisEntre('2026-04-02', '2026-04-06')).toBe(1);
    expect(diasUteisEntre('2026-07-08', '2026-07-10')).toBe(2);
    expect(diasUteisEntre('2026-07-08', '2026-07-10', { uf: 'SP' })).toBe(1);
  });

  it('retorna valor negativo quando a data inicial e posterior a final', () => {
    expect(diasUteisEntre('2026-10-19', '2026-10-14')).toBe(-3);
    expect(diasUteisEntre('2026-10-19', '2026-10-16')).toBe(-1);
  });

  it('e consistente com adicionarDiasUteis', () => {
    const inicio = '2026-05-11';
    for (let n = 1; n <= 10; n++) {
      const fim = adicionarDiasUteis(inicio, n);
      expect(diasUteisEntre(inicio, fim)).toBe(n);
    }
  });
});

describe('Fuso horario e instantes de Sao Paulo (-03:00 fixo)', () => {
  it('converte instante UTC para data local de Sao Paulo', () => {
    const data01 = new Date('2026-10-19T02:59:59.999Z');
    expect(dataLocalSaoPaulo(data01)).toBe('2026-10-18');

    const data02 = new Date('2026-10-19T03:00:00.000Z');
    expect(dataLocalSaoPaulo(data02)).toBe('2026-10-19');

    const data03 = new Date('2026-10-19T23:59:59.000Z');
    expect(dataLocalSaoPaulo(data03)).toBe('2026-10-19');
  });

  it('cria instante UTC a partir da data e hora local de Sao Paulo', () => {
    const inst00 = instanteSaoPaulo('2026-10-19', '00:00');
    expect(inst00.toISOString()).toBe('2026-10-19T03:00:00.000Z');

    const instMeioDia = instanteSaoPaulo('2026-10-19', '12:00');
    expect(instMeioDia.toISOString()).toBe('2026-10-19T15:00:00.000Z');

    const instPadrao = instanteSaoPaulo('2026-10-19');
    expect(instPadrao.toISOString()).toBe('2026-10-19T03:00:00.000Z');
  });

  it('mantem consistencia de ida e volta entre instante e data local', () => {
    const inst = instanteSaoPaulo('2026-11-20', '14:30');
    expect(dataLocalSaoPaulo(inst)).toBe('2026-11-20');
  });

  it('funciona de maneira consistente mesmo no periodo do antigo horario de verao', () => {
    const instVerao = instanteSaoPaulo('2026-12-15', '00:00');
    expect(instVerao.toISOString()).toBe('2026-12-15T03:00:00.000Z');
    expect(dataLocalSaoPaulo(instVerao)).toBe('2026-12-15');
  });
});

describe('Regra de saida do ar por atraso (foraDoArEm)', () => {
  it('caso exemplo 1: atraso numa quarta-feira sem feriados', () => {
    const atraso = instanteSaoPaulo('2026-10-14', '10:00');
    const saida = foraDoArEm(atraso);
    expect(saida.toISOString()).toBe('2026-10-20T03:00:00.000Z');
    expect(dataLocalSaoPaulo(saida)).toBe('2026-10-20');
  });

  it('caso exemplo 2: atraso numa sexta-feira', () => {
    const atraso = instanteSaoPaulo('2026-10-16', '16:45');
    const saida = foraDoArEm(atraso);
    expect(saida.toISOString()).toBe('2026-10-22T03:00:00.000Z');
    expect(dataLocalSaoPaulo(saida)).toBe('2026-10-22');
  });

  it('caso exemplo 3: atraso num sabado', () => {
    const atraso = instanteSaoPaulo('2026-10-17', '11:20');
    const saida = foraDoArEm(atraso);
    expect(saida.toISOString()).toBe('2026-10-22T03:00:00.000Z');
    expect(dataLocalSaoPaulo(saida)).toBe('2026-10-22');
  });

  it('atraso num domingo tem a mesma contagem do sabado', () => {
    const atraso = instanteSaoPaulo('2026-10-18', '20:00');
    const saida = foraDoArEm(atraso);
    expect(saida.toISOString()).toBe('2026-10-22T03:00:00.000Z');
    expect(dataLocalSaoPaulo(saida)).toBe('2026-10-22');
  });

  it('atraso na segunda-feira', () => {
    const atraso = instanteSaoPaulo('2026-10-19', '09:00');
    const saida = foraDoArEm(atraso);
    expect(saida.toISOString()).toBe('2026-10-23T03:00:00.000Z');
    expect(dataLocalSaoPaulo(saida)).toBe('2026-10-23');
  });

  it('atraso na terca-feira', () => {
    const atraso = instanteSaoPaulo('2026-10-20', '14:00');
    const saida = foraDoArEm(atraso);
    expect(saida.toISOString()).toBe('2026-10-26T03:00:00.000Z');
    expect(dataLocalSaoPaulo(saida)).toBe('2026-10-26');
  });

  it('atraso na quinta-feira', () => {
    const atraso = instanteSaoPaulo('2026-10-15', '08:30');
    const saida = foraDoArEm(atraso);
    expect(saida.toISOString()).toBe('2026-10-21T03:00:00.000Z');
    expect(dataLocalSaoPaulo(saida)).toBe('2026-10-21');
  });

  it('independe do horario do atraso dentro do mesmo dia local', () => {
    const atrasoManha = instanteSaoPaulo('2026-10-14', '00:01');
    const atrasoTarde = instanteSaoPaulo('2026-10-14', '15:30');
    const atrasoNoite = instanteSaoPaulo('2026-10-14', '23:59');

    const saidaManha = foraDoArEm(atrasoManha);
    const saidaTarde = foraDoArEm(atrasoTarde);
    const saidaNoite = foraDoArEm(atrasoNoite);

    expect(saidaManha.toISOString()).toBe(saidaTarde.toISOString());
    expect(saidaManha.toISOString()).toBe(saidaNoite.toISOString());
  });

  it('atraso na vespera de feriado da Sexta-feira Santa', () => {
    const atraso = instanteSaoPaulo('2026-04-02', '10:00');
    const saida = foraDoArEm(atraso);
    expect(saida.toISOString()).toBe('2026-04-09T03:00:00.000Z');
    expect(dataLocalSaoPaulo(saida)).toBe('2026-04-09');
  });

  it('atraso com feriado emendado ou extra', () => {
    const atraso = instanteSaoPaulo('2026-10-14', '10:00');
    const saidaComExtra = foraDoArEm(atraso, { extras: ['2026-10-16'] });
    expect(saidaComExtra.toISOString()).toBe('2026-10-21T03:00:00.000Z');
    expect(dataLocalSaoPaulo(saidaComExtra)).toBe('2026-10-21');
  });

  it('atraso com e sem feriado estadual de SP (09/07)', () => {
    const atraso = instanteSaoPaulo('2026-07-06', '10:00');
    const saidaSemSP = foraDoArEm(atraso);
    expect(saidaSemSP.toISOString()).toBe('2026-07-10T03:00:00.000Z');
    expect(dataLocalSaoPaulo(saidaSemSP)).toBe('2026-07-10');

    const saidaComSP = foraDoArEm(atraso, { uf: 'SP' });
    expect(saidaComSP.toISOString()).toBe('2026-07-13T03:00:00.000Z');
    expect(dataLocalSaoPaulo(saidaComSP)).toBe('2026-07-13');
  });

  it('atraso com feriado estadual do RS (20/09 cai em domingo em 2026)', () => {
    const atraso = instanteSaoPaulo('2026-09-16', '10:00');
    const saidaSemRS = foraDoArEm(atraso);
    const saidaComRS = foraDoArEm(atraso, { uf: 'RS' });
    expect(saidaSemRS.toISOString()).toBe(saidaComRS.toISOString());
  });

  it('atraso com feriado estadual do RS em dia de semana (2029-09-20 e quinta)', () => {
    const atraso = instanteSaoPaulo('2029-09-17', '10:00');
    const saidaSemRS = foraDoArEm(atraso);
    expect(saidaSemRS.toISOString()).toBe('2029-09-21T03:00:00.000Z');

    const saidaComRS = foraDoArEm(atraso, { uf: 'RS' });
    expect(saidaComRS.toISOString()).toBe('2029-09-24T03:00:00.000Z');
  });

  it('atraso em periodo de fim de ano atraves de 25/12 e 01/01', () => {
    const atrasoNatal = instanteSaoPaulo('2026-12-21', '10:00');
    const saidaNatal = foraDoArEm(atrasoNatal);
    expect(saidaNatal.toISOString()).toBe('2026-12-28T03:00:00.000Z');
    expect(dataLocalSaoPaulo(saidaNatal)).toBe('2026-12-28');

    const atrasoAnoNovo = instanteSaoPaulo('2026-12-28', '10:00');
    const saidaAnoNovo = foraDoArEm(atrasoAnoNovo);
    expect(saidaAnoNovo.toISOString()).toBe('2027-01-04T03:00:00.000Z');
    expect(dataLocalSaoPaulo(saidaAnoNovo)).toBe('2027-01-04');
  });

  it('permite parametro customizado de diasUteis', () => {
    const atraso = instanteSaoPaulo('2026-10-14', '10:00');
    const saida1Dia = foraDoArEm(atraso, undefined, 1);
    expect(dataLocalSaoPaulo(saida1Dia)).toBe('2026-10-16');

    const saida5Dias = foraDoArEm(atraso, undefined, 5);
    expect(dataLocalSaoPaulo(saida5Dias)).toBe('2026-10-22');
  });
});
