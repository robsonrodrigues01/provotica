import { describe, it, expect } from 'vitest';
import {
  OneEuroFilter,
  FiltroQuaternion,
  FiltroPose,
  LIVE_TRANSLATION_CONFIG,
  LIVE_ROTATION_CONFIG,
  LIVE_SCALE_CONFIG,
} from '../../src/motor/filtros';
import { eulerParaQuaternion } from '../../src/motor/pose';
import type { PoseCabeca } from '../../src/tipos';

describe('Filtros temporais (packages/tryon/src/motor/filtros.ts)', () => {
  it('entrada constante converge sem overshoot', () => {
    const filtro = new OneEuroFilter(LIVE_TRANSLATION_CONFIG);
    const alvo = 100.0;

    // Inicia com valor 0
    filtro.filter(0, 1000);

    let anterior = 0;
    // Degrau para 100
    for (let i = 1; i <= 60; i++) {
      const t = 1000 + i * 33;
      const saida = filtro.filter(alvo, t);

      // Nunca ultrapassa o valor alvo (sem overshoot)
      expect(saida).toBeLessThanOrEqual(alvo + 1e-9);
      // Sempre avanca monotonicamente em direcao ao alvo
      expect(saida).toBeGreaterThanOrEqual(anterior);
      anterior = saida;
    }

    // Apos 60 quadros, converge para o alvo dentro de tolerancia desprezivel
    expect(anterior).toBeCloseTo(alvo, 3);
  });

  it('ruido gaussiano com semente fixa tem desvio padrao de saida menor que o da entrada em pelo menos 50 por cento', () => {
    // Gerador pseudo-aleatorio LCG com semente fixa
    let seed = 42;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    // Box-Muller para ruido gaussiano
    const gaussian = () => {
      const u1 = Math.max(1e-10, rand());
      const u2 = rand();
      return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
    };

    const filtro = new OneEuroFilter(LIVE_SCALE_CONFIG);
    const valorBase = 150.0;
    const entradas: number[] = [];
    const saidas: number[] = [];

    for (let i = 0; i < 250; i++) {
      const t = 1000 + i * 33;
      const ruido = gaussian() * 0.5;
      const valor = valorBase + ruido;
      const filtrado = filtro.filter(valor, t);

      entradas.push(valor);
      saidas.push(filtrado);
    }


    // Descarta transiente inicial (primeiros 30 quadros)
    const amostrasIn = entradas.slice(30);
    const amostrasOut = saidas.slice(30);

    const calcDesvioPadrao = (arr: number[]) => {
      const media = arr.reduce((a, b) => a + b, 0) / arr.length;
      const variancia = arr.reduce((acc, v) => acc + (v - media) ** 2, 0) / arr.length;
      return Math.sqrt(variancia);
    };

    const stdIn = calcDesvioPadrao(amostrasIn);
    const stdOut = calcDesvioPadrao(amostrasOut);

    // O desvio padrao filtrado deve ser pelo menos 50% menor que o desvio da entrada
    expect(stdOut).toBeLessThan(stdIn * 0.5);
  });

  it('salto grande de rotacao e seguido sem atraso acima de N quadros', () => {
    const filtro = new FiltroQuaternion(LIVE_ROTATION_CONFIG);
    const qInicial = eulerParaQuaternion({ yaw: 0, pitch: 0, roll: 0 });
    const qFinal = eulerParaQuaternion({ yaw: Math.PI / 4, pitch: 0, roll: 0 }); // Salto de 45 graus

    // Estabiliza na orientacao inicial
    for (let i = 0; i < 10; i++) {
      filtro.filter(qInicial, 1000 + i * 33);
    }

    // Salto para qFinal
    let quadrosAteAtingir = 0;
    for (let i = 1; i <= 20; i++) {
      const t = 1330 + i * 33;
      const qOut = filtro.filter(qFinal, t);

      // Produto escalar com qFinal mede proximidade (1.0 = identico)
      const dot = Math.abs(
        qOut[0] * qFinal[0] +
        qOut[1] * qFinal[1] +
        qOut[2] * qFinal[2] +
        qOut[3] * qFinal[3]
      );

      // Considera atingido quando alcancar 98% de alinhamento
      if (dot >= 0.98 && quadrosAteAtingir === 0) {
        quadrosAteAtingir = i;
      }
    }

    // O salto deve ser seguido rapidamente (menos de 8 quadros a 30 fps) devido ao beta adaptativo
    expect(quadrosAteAtingir).toBeGreaterThan(0);
    expect(quadrosAteAtingir).toBeLessThanOrEqual(8);
  });

  it('quaternion sem flip de sinal quando hemisferio inverte', () => {
    const filtro = new FiltroQuaternion(LIVE_ROTATION_CONFIG);
    const q1: [number, number, number, number] = [0, 0, 0, 1];
    // -q1 representa exatamente a mesma rotacao no espaco 3D
    const q2: [number, number, number, number] = [0, 0, 0, -1];

    filtro.filter(q1, 1000);
    const out2 = filtro.filter(q2, 1033);

    // O filtro deve manter a continuidade de sinal: out2[3] permanece positivo
    expect(out2[3]).toBeCloseTo(1, 4);
    expect(out2[0]).toBeCloseTo(0, 4);
    expect(out2[1]).toBeCloseTo(0, 4);
    expect(out2[2]).toBeCloseTo(0, 4);
  });

  it('os 3 filtros sao independentes: mudar a escala nao altera posicao filtrada', () => {
    const filtroA = new FiltroPose();
    const filtroB = new FiltroPose();

    for (let i = 0; i < 30; i++) {
      const t = 1000 + i * 33;
      const poseA: PoseCabeca = {
        posicao: [120 + i * 2, 240 - i, 5],
        rotacao: [0, 0, 0, 1],
        escala: 1.0,
        instanteMs: t,
      };

      const poseB: PoseCabeca = {
        posicao: [120 + i * 2, 240 - i, 5],
        rotacao: [0, 0, 0, 1],
        escala: 5.0 * (i + 1), // Escala completamente diferente e variante
        instanteMs: t,
      };

      const saidaA = filtroA.filtrar(poseA);
      const saidaB = filtroB.filtrar(poseB);

      // As posicoes filtradas devem ser estritamente identicas
      expect(saidaA.posicao[0]).toBeCloseTo(saidaB.posicao[0], 8);
      expect(saidaA.posicao[1]).toBeCloseTo(saidaB.posicao[1], 8);
      expect(saidaA.posicao[2]).toBeCloseTo(saidaB.posicao[2], 8);
    }
  });

  it('NENHUMA previsao: com entrada em rampa linear a saida nunca ultrapassa a entrada atual', () => {
    const filtro = new OneEuroFilter(LIVE_TRANSLATION_CONFIG);

    // Rampa linear crescente x(t) = 5 * t
    for (let i = 0; i < 100; i++) {
      const t = 1000 + i * 33;
      const entrada = 50 + i * 5;
      const saida = filtro.filter(entrada, t);

      // Regra de seguranca inegociavel: a saida filtrada NUNCA pode ultrapassar a entrada atual
      expect(saida).toBeLessThanOrEqual(entrada);
    }
  });

  it('reset limpa o historico e reinicia o estado sem memoria residual', () => {
    const filtro = new OneEuroFilter(LIVE_TRANSLATION_CONFIG);

    filtro.filter(500, 1000);
    filtro.filter(500, 1033);

    filtro.reset();

    // Apos reset, o primeiro valor vira o novo baseline imediatamente
    const novaSaida = filtro.filter(10, 2000);
    expect(novaSaida).toBe(10);
  });
});
