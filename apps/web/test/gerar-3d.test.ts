import { describe, it, expect } from 'vitest';
import { gerar3dHabilitado } from '../lib/gerar-3d';

describe('gerar3dHabilitado', () => {
  it('em produção fica desligado por padrão', () => {
    expect(gerar3dHabilitado({ NODE_ENV: 'production' })).toBe(false);
  });

  it('em desenvolvimento e testes fica ligado por padrão', () => {
    expect(gerar3dHabilitado({ NODE_ENV: 'development' })).toBe(true);
    expect(gerar3dHabilitado({})).toBe(true);
  });

  it('a flag explícita vale em qualquer ambiente', () => {
    expect(gerar3dHabilitado({ NODE_ENV: 'production', GERAR_3D_HABILITADO: 'sim' })).toBe(true);
    expect(gerar3dHabilitado({ NODE_ENV: 'production', GERAR_3D_HABILITADO: '1' })).toBe(true);
    expect(gerar3dHabilitado({ NODE_ENV: 'development', GERAR_3D_HABILITADO: 'nao' })).toBe(false);
    expect(gerar3dHabilitado({ NODE_ENV: 'production', GERAR_3D_HABILITADO: 'qualquer' })).toBe(false);
  });
});
