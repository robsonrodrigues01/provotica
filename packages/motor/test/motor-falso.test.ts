import { describe, expect, it } from 'vitest';
import { POSICOES_FOTO } from '@provotica/shared';
import { MotorFalso, glbCaixa, type EntradaMotor } from '../src/index';

const png = Buffer.from('89504e470d0a1a0a', 'hex');
const fotos = Object.fromEntries(POSICOES_FOTO.map((p) => [p, png])) as EntradaMotor['fotos'];
const entrada: EntradaMotor = {
  fotos,
  ficha: { marca: 'Ray-Ban', modelo: 'RB3025', material: 'metal', frenteMm: 52, ponteMm: 18, hasteMm: 140 },
};

describe('glbCaixa', () => {
  it('gera um GLB 2.0 valido com o comprimento certo', () => {
    const glb = glbCaixa({ larguraMm: 140, alturaMm: 45, profundidadeMm: 140 });
    expect(glb.subarray(0, 4).toString('ascii')).toBe('glTF');
    expect(glb.readUInt32LE(4)).toBe(2);
    expect(glb.readUInt32LE(8)).toBe(glb.length);
    expect(glb.length % 4).toBe(0);
    const tamanhoJson = glb.readUInt32LE(12);
    const json = JSON.parse(glb.subarray(20, 20 + tamanhoJson).toString('utf8'));
    expect(json.asset.version).toBe('2.0');
    expect(json.meshes).toHaveLength(1);
  });

  it('escala a caixa pelas medidas em milimetros, em metros', () => {
    const glb = glbCaixa({ larguraMm: 140, alturaMm: 45, profundidadeMm: 140 });
    const tamanhoJson = glb.readUInt32LE(12);
    const json = JSON.parse(glb.subarray(20, 20 + tamanhoJson).toString('utf8'));
    expect(json.accessors[0].max[0]).toBeCloseTo(0.07, 5);
    expect(json.accessors[0].min[0]).toBeCloseTo(-0.07, 5);
  });
});

describe('MotorFalso', () => {
  it('devolve o GLB, as 5 fotos tratadas e a descricao da IA', async () => {
    const saida = await new MotorFalso().gerar(entrada);
    expect(saida.glb.subarray(0, 4).toString('ascii')).toBe('glTF');
    expect(Object.keys(saida.tratadas).sort()).toEqual([...POSICOES_FOTO].sort());
    expect(saida.descritor.descricao).toContain('RB3025');
    expect(saida.descritor.corArmacao).toBeTruthy();
    expect(saida.descritor.corLente).toBeTruthy();
  });

  it('recusa quando falta uma foto, dizendo qual', async () => {
    const { cima: _cima, ...semCima } = fotos;
    await expect(new MotorFalso().gerar({ ...entrada, fotos: semCima as EntradaMotor['fotos'] })).rejects.toMatchObject({
      motivo: 'foto_ausente',
      posicao: 'cima',
    });
  });

  it('pode ser forcado a falhar para testar o reembolso do credito', async () => {
    const motor = new MotorFalso({ falharEm: 'frente' });
    await expect(motor.gerar(entrada)).rejects.toMatchObject({ motivo: 'foto_ruim', posicao: 'frente' });
  });
});
