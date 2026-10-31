import { describe, expect, it } from 'vitest';
import { POSICOES_FOTO } from '@provotica/shared';
import { MotorFalso, descreverCadastro, gerarArmacao, type CadastroParaMotor, type PortasGeracao } from '../src/index';

const png = Buffer.from('89504e470d0a1a0a', 'hex');

function cadastroCompleto(extra: Partial<CadastroParaMotor> = {}): CadastroParaMotor {
  return {
    id: 'prod-1',
    lojaId: 'loja-1',
    status: 'fotos_ok',
    marca: 'Ray-Ban',
    nome: 'RB3025',
    material: 'metal',
    medidaFrenteMm: 52,
    medidaPonteMm: 18,
    medidaHasteMm: 140,
    descricao: null,
    geracaoTentativa: 0,
    capturas: POSICOES_FOTO.map((posicao) => ({ posicao, chave: `lojas/loja-1/captura/${posicao}.jpg` })),
    ...extra,
  };
}

function portasFalsas(cadastro: CadastroParaMotor, saldo = 5) {
  const chamadas: string[] = [];
  const estado = { cadastro, saldo, resultado: null as any, estadoFinal: null as any, descricaoIA: null as any };
  const portas: PortasGeracao = {
    obterCadastro: async () => estado.cadastro,
    lerArquivo: async () => png,
    armazenar: async (finalidade, _buf, ext) => {
      chamadas.push(`armazenar:${finalidade}`);
      return `lojas/loja-1/${finalidade}/x.${ext}`;
    },
    debitar: async (chave) => {
      chamadas.push(`debitar:${chave}`);
      if (estado.saldo < 1) return false;
      estado.saldo -= 1;
      return true;
    },
    devolver: async (chave) => {
      chamadas.push(`devolver:${chave}`);
      estado.saldo += 1;
    },
    definirEstado: async (e) => {
      chamadas.push(`estado:${e.status}`);
      estado.estadoFinal = e;
    },
    salvarResultado: async (r) => {
      chamadas.push('resultado');
      estado.resultado = r;
    },
    salvarDescricao: async (d) => {
      chamadas.push('descricao');
      estado.descricaoIA = d;
    },
  };
  return { portas, chamadas, estado };
}

describe('gerarArmacao', () => {
  it('debita 1 credito, gera, guarda os arquivos e deixa pronta', async () => {
    const { portas, chamadas, estado } = portasFalsas(cadastroCompleto());
    const r = await gerarArmacao(portas, new MotorFalso(), 'prod-1');
    expect(r).toEqual({ ok: true });
    expect(estado.saldo).toBe(4);
    expect(chamadas[0]).toBe('debitar:gerar3d:prod-1:1');
    expect(chamadas).toContain('estado:gerando');
    expect(chamadas.filter((c) => c === 'armazenar:tratadas')).toHaveLength(5);
    expect(chamadas).toContain('armazenar:glb');
    expect(chamadas.at(-1)).toBe('resultado');
    expect(estado.resultado.glbChave).toMatch(/\.glb$/);
    expect(estado.resultado.fotoFrenteChave).toMatch(/tratadas/);
    expect(estado.resultado.tratadas.cima).toBeTruthy();
  });

  it('nao sobrescreve a descricao que o lojista ja editou', async () => {
    const { portas, estado } = portasFalsas(cadastroCompleto({ descricao: 'Meu texto' }));
    await gerarArmacao(portas, new MotorFalso(), 'prod-1');
    expect(estado.resultado.descricao).toBeNull();
  });

  it('recusa sem as 5 fotos, sem mexer em credito', async () => {
    const { portas, chamadas } = portasFalsas(cadastroCompleto({ capturas: [{ posicao: 'frente', chave: 'k' }], status: 'rascunho' }));
    const r = await gerarArmacao(portas, new MotorFalso(), 'prod-1');
    expect(r).toMatchObject({ ok: false, erro: 'fotos_incompletas' });
    expect(chamadas).toEqual([]);
  });

  it('recusa ficha incompleta', async () => {
    const { portas, chamadas } = portasFalsas(cadastroCompleto({ medidaHasteMm: null }));
    const r = await gerarArmacao(portas, new MotorFalso(), 'prod-1');
    expect(r).toMatchObject({ ok: false, erro: 'ficha_incompleta' });
    expect(chamadas).toEqual([]);
  });

  it('recusa quando ja esta gerando, pronta ou publicada', async () => {
    for (const status of ['gerando', 'pronta', 'publicada'] as const) {
      const { portas } = portasFalsas(cadastroCompleto({ status }));
      expect(await gerarArmacao(portas, new MotorFalso(), 'prod-1')).toMatchObject({ ok: false, erro: 'estado_invalido' });
    }
  });

  it('sem saldo nao gera nada', async () => {
    const { portas, chamadas } = portasFalsas(cadastroCompleto(), 0);
    expect(await gerarArmacao(portas, new MotorFalso(), 'prod-1')).toMatchObject({ ok: false, erro: 'saldo_insuficiente' });
    expect(chamadas).toEqual(['debitar:gerar3d:prod-1:1']);
  });

  it('foto ruim devolve o credito e pede para refazer aquela foto', async () => {
    const { portas, chamadas, estado } = portasFalsas(cadastroCompleto());
    const r = await gerarArmacao(portas, new MotorFalso({ falharEm: 'frente' }), 'prod-1');
    expect(r).toMatchObject({ ok: false, erro: 'foto_ruim', posicao: 'frente' });
    expect(estado.saldo).toBe(5);
    expect(chamadas).toContain('devolver:gerar3d:prod-1:1');
    expect(estado.estadoFinal).toMatchObject({ status: 'refazer_foto' });
    expect(estado.estadoFinal.erro).toContain('Frente');
  });

  it('motor fora do ar devolve o credito e volta para fotos_ok', async () => {
    const { portas, estado } = portasFalsas(cadastroCompleto());
    const quebrado = { descrever: async () => { throw new Error('x'); }, gerar: async () => { throw new Error('conexao'); } };
    const r = await gerarArmacao(portas, quebrado, 'prod-1');
    expect(r).toMatchObject({ ok: false, erro: 'motor_indisponivel' });
    expect(estado.saldo).toBe(5);
    expect(estado.estadoFinal).toMatchObject({ status: 'fotos_ok' });
  });

  it('a nova tentativa usa outra chave de debito', async () => {
    const { portas, chamadas } = portasFalsas(cadastroCompleto({ status: 'refazer_foto', geracaoTentativa: 1 }));
    await gerarArmacao(portas, new MotorFalso(), 'prod-1');
    expect(chamadas[0]).toBe('debitar:gerar3d:prod-1:2');
  });
});

describe('descreverCadastro', () => {
  it('a IA escreve a descricao e as cores a partir das 5 fotos, sem gastar credito', async () => {
    const { portas, chamadas, estado } = portasFalsas(cadastroCompleto({ status: 'rascunho' }));
    const r = await descreverCadastro(portas, new MotorFalso(), 'prod-1');
    expect(r.ok).toBe(true);
    expect(chamadas.some((c) => c.startsWith('debitar'))).toBe(false);
    expect(estado.descricaoIA.descricao).toContain('RB3025');
    expect(estado.descricaoIA.corArmacao).toBeTruthy();
  });

  it('precisa das 5 fotos e das medidas e do material', async () => {
    const { portas } = portasFalsas(cadastroCompleto({ capturas: [], status: 'rascunho' }));
    expect(await descreverCadastro(portas, new MotorFalso(), 'prod-1')).toMatchObject({ ok: false, erro: 'fotos_incompletas' });
  });
});
