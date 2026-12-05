import { describe, expect, it } from 'vitest';
import { POSICOES_FOTO } from '@provotica/shared';
import { MotorFalso, descreverCadastro, gerarArmacao, type CadastroParaMotor, type PortasGeracao } from '../src/index';

const png = Buffer.from('89504e470d0a1a0a', 'hex');

function sinal() {
  let liberar!: () => void;
  const promessa = new Promise<void>((resolve) => { liberar = resolve; });
  return { promessa, liberar };
}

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
  const estado = { cadastro, saldo, resultado: null as any, estadoFinal: null as any, descricaoIA: null as any, reservadas: new Set<number>(), debitos: new Set<string>(), devolvidos: new Set<string>(), falhaEm: null as null | 'reservar' };
  const portas: PortasGeracao = {
    obterCadastro: async () => estado.cadastro,
    lerArquivo: async () => png,
    armazenar: async (finalidade, _buf, ext) => {
      chamadas.push(`armazenar:${finalidade}`);
      return `lojas/loja-1/${finalidade}/x.${ext}`;
    },
    debitar: async (chave) => {
      chamadas.push(`debitar:${chave}`);
      if (estado.debitos.has(chave)) return true; // mesma chave: nao cobra de novo
      if (estado.saldo < 1) return false;
      estado.saldo -= 1;
      estado.debitos.add(chave);
      return true;
    },
    reservarTentativa: async (tentativa) => {
      chamadas.push(`reservar:${tentativa}`);
      if (estado.falhaEm === 'reservar') throw new Error('banco fora do ar');
      if (estado.reservadas.has(tentativa)) return false;
      estado.reservadas.add(tentativa);
      return true;
    },
    devolver: async (chave) => {
      chamadas.push(`devolver:${chave}`);
      if (estado.debitos.has(chave) && !estado.devolvidos.has(chave)) {
        estado.devolvidos.add(chave);
        estado.saldo += 1;
      }
    },
    liberarReserva: async (_tentativa, e) => {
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
    expect(chamadas.slice(0, 2)).toEqual(['reservar:1', 'debitar:gerar3d:prod-1:1']);
    expect(chamadas).toContain('reservar:1');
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
    const { portas, chamadas, estado } = portasFalsas(cadastroCompleto(), 0);
    expect(await gerarArmacao(portas, new MotorFalso(), 'prod-1')).toMatchObject({ ok: false, erro: 'saldo_insuficiente' });
    expect(estado.estadoFinal).toMatchObject({ status: 'fotos_ok' });
    expect(estado.debitos.size).toBe(0);
    expect(chamadas).not.toContain('resultado');
    expect(chamadas).not.toContain('devolver:gerar3d:prod-1:1');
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
    expect(chamadas).toContain('debitar:gerar3d:prod-1:2');
  });
});

describe('gerarArmacao: falhas e concorrencia', () => {
  it('se a reserva falha, não debita nem compensa', async () => {
    const { portas, estado, chamadas } = portasFalsas(cadastroCompleto());
    estado.falhaEm = 'reservar';
    await expect(gerarArmacao(portas, new MotorFalso(), 'prod-1')).rejects.toThrow('banco fora do ar');
    expect(estado.saldo).toBe(5);
    expect(chamadas.filter((chamada) => /^(debitar|devolver):/.test(chamada))).toEqual([]);
  });

  it.each(['publicação', 'geração'] as const)('a %s ganha a corrida antes de qualquer débito', async (primeira) => {
    const { portas, estado, chamadas } = portasFalsas(cadastroCompleto());
    const prosseguir = sinal();
    const iniciou = sinal();
    const publicar = () => {
      if (estado.cadastro.status !== 'fotos_ok') return false;
      estado.cadastro = { ...estado.cadastro, status: 'publicada' };
      return true;
    };
    const reservar = portas.reservarTentativa;
    portas.reservarTentativa = async (tentativa) => {
      if (primeira === 'publicação') {
        iniciou.liberar();
        await prosseguir.promessa;
      }
      if (estado.cadastro.status !== 'fotos_ok' || !(await reservar(tentativa))) return false;
      estado.cadastro = { ...estado.cadastro, status: 'gerando', geracaoTentativa: tentativa };
      return true;
    };
    const debitar = portas.debitar;
    portas.debitar = async (chave) => {
      if (primeira === 'geração') {
        iniciou.liberar();
        await prosseguir.promessa;
      }
      return debitar(chave);
    };

    const geracao = gerarArmacao(portas, new MotorFalso(), 'prod-1');
    await iniciou.promessa;
    const publicou = publicar();
    prosseguir.liberar();
    const resultado = await geracao;
    expect(publicou).toBe(primeira === 'publicação');
    expect(estado.saldo).toBe(primeira === 'publicação' ? 5 : 4);
    expect([...estado.debitos]).toEqual(primeira === 'publicação' ? [] : ['gerar3d:prod-1:1']);
    expect(resultado).toEqual(primeira === 'publicação' ? { ok: false, erro: 'estado_invalido' } : { ok: true });
    expect(chamadas.some((chamada) => chamada.startsWith('devolver:'))).toBe(false);
  });

  it.each([false, true])('libera a tentativa após falha do débito, commit confirmado no extrato: %s', async (houveDebito) => {
    const { portas, estado } = portasFalsas(cadastroCompleto());
    const debitar = portas.debitar;
    portas.debitar = async (chave) => {
      if (houveDebito) await debitar(chave);
      throw new Error('sem resposta do banco');
    };

    await expect(gerarArmacao(portas, new MotorFalso(), 'prod-1')).resolves.toEqual({ ok: false, erro: 'motor_indisponivel' });
    expect(estado.estadoFinal).toMatchObject({ status: 'fotos_ok' });
    expect(estado.saldo).toBe(5);
    expect(estado.resultado).toBeNull();
    expect([...estado.devolvidos]).toEqual(houveDebito ? ['gerar3d:prod-1:1'] : []);
  });

  it('se a resposta da reserva se perde, libera a tentativa identificada sem debitar', async () => {
    const { portas, estado, chamadas } = portasFalsas(cadastroCompleto({ status: 'refazer_foto', geracaoErro: 'Repetir frente' }));
    const reservar = portas.reservarTentativa;
    portas.reservarTentativa = async (tentativa) => {
      await reservar(tentativa);
      estado.cadastro = { ...estado.cadastro, status: 'gerando', geracaoTentativa: tentativa };
      throw new Error('confirmação da reserva perdida');
    };
    const liberar = portas.liberarReserva;
    portas.liberarReserva = async (tentativa, anterior) => {
      expect(tentativa).toBe(1);
      await liberar(tentativa, anterior);
      estado.cadastro = { ...estado.cadastro, status: anterior.status };
    };
    await expect(gerarArmacao(portas, new MotorFalso(), 'prod-1')).rejects.toThrow('confirmação da reserva perdida');
    expect(chamadas.filter((chamada) => /^(debitar|devolver):/.test(chamada))).toEqual([]);
    expect(estado.estadoFinal).toEqual({ status: 'refazer_foto', erro: 'Repetir frente' });
    expect(estado.cadastro.status).toBe('refazer_foto');
  });

  it('mantém a cobrança se perdeu a resposta, mas o resultado foi gravado', async () => {
    const { portas, estado } = portasFalsas(cadastroCompleto());
    const salvar = portas.salvarResultado;
    portas.salvarResultado = async (resultado, tentativa) => {
      await salvar(resultado, tentativa);
      estado.cadastro = { ...estado.cadastro, status: 'pronta', geracaoTentativa: tentativa, glbChave: resultado.glbChave };
      throw new Error('confirmação do resultado perdida');
    };

    await expect(gerarArmacao(portas, new MotorFalso(), 'prod-1')).resolves.toEqual({ ok: true });
    expect(estado.saldo).toBe(4);
    expect(estado.devolvidos.size).toBe(0);
    expect(estado.estadoFinal).toBeNull();
  });

  it('não confirma nem estorna se a leitura da mesma tentativa aponta para outro resultado', async () => {
    const { portas, estado } = portasFalsas(cadastroCompleto());
    portas.salvarResultado = async () => {
      estado.cadastro = { ...estado.cadastro, status: 'publicada', geracaoTentativa: 1, glbChave: 'outro.glb' };
      throw new Error('resultado sem confirmação');
    };

    await expect(gerarArmacao(portas, new MotorFalso(), 'prod-1')).rejects.toThrow('resultado sem confirmação');
    expect(estado.devolvidos.size).toBe(0);
    expect(estado.estadoFinal).toBeNull();
  });

  it('duas chamadas ao mesmo tempo: so uma roda o motor e o credito e cobrado uma vez', async () => {
    const { portas, estado } = portasFalsas(cadastroCompleto());
    let execucoes = 0;
    const contador = {
      descrever: new MotorFalso().descrever.bind(new MotorFalso()),
      gerar: async (e: any) => {
        execucoes++;
        await new Promise((r) => setTimeout(r, 20));
        return new MotorFalso().gerar(e);
      },
    };
    const [a, b] = await Promise.all([gerarArmacao(portas, contador, 'prod-1'), gerarArmacao(portas, contador, 'prod-1')]);
    expect([a.ok, b.ok].sort()).toEqual([false, true]);
    expect([a, b].find((r) => !r.ok)).toMatchObject({ erro: 'estado_invalido' });
    expect(execucoes).toBe(1);
    expect(estado.saldo).toBe(4);
    expect(estado.resultado).toBeTruthy();
  });

  it('quem perde a corrida nao devolve o credito de quem ganhou nem mexe no estado', async () => {
    const { portas, estado, chamadas } = portasFalsas(cadastroCompleto());
    estado.reservadas.add(1); // outra chamada ja reservou a tentativa 1
    const r = await gerarArmacao(portas, new MotorFalso(), 'prod-1');
    expect(r).toMatchObject({ ok: false, erro: 'estado_invalido' });
    expect(chamadas.some((c) => c.startsWith('devolver'))).toBe(false);
    expect(estado.estadoFinal).toBeNull();
    expect(estado.debitos.size).toBe(0);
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
