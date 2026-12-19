/**
 * @provotica/tryon - test/render/oclusao-cabelo.test.ts
 *
 * Cabelo na frente da armacao: so a franja (acima da linha dos olhos e dentro da
 * largura do rosto) cobre a frente dos oculos; cabelo ao lado do rosto nao pode
 * cobrir as hastes.
 * Regras: sem travessao e sem emoji.
 */

import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  CLASSE_CABELO,
  binarizarCabelo,
  caixaDeRecorte,
  misturarMascara,
  zonaDaFranja,
} from '../../src/render/oclusao-cabelo';
import { CamadaCabelo } from '../../src/render/camada-cabelo';

function rosto(): Float32Array {
  const p = new Float32Array(478 * 3);
  const poe = (i: number, x: number, y: number) => {
    p[i * 3] = x;
    p[i * 3 + 1] = y;
  };
  poe(168, 0.5, 0.4); // ponte
  poe(234, 0.4, 0.45); // borda esquerda do rosto
  poe(454, 0.6, 0.45); // borda direita
  poe(10, 0.5, 0.25); // topo da testa
  poe(152, 0.5, 0.65); // queixo
  poe(33, 0.44, 0.41);
  poe(133, 0.48, 0.41);
  poe(362, 0.52, 0.41);
  poe(263, 0.56, 0.41);
  return p;
}

describe('binarizarCabelo', () => {
  it('marca 255 so onde a classe e cabelo', () => {
    const categorias = new Uint8Array([0, 1, 2, 3, 1, 5]);
    expect(Array.from(binarizarCabelo(categorias))).toEqual([0, 255, 0, 0, 255, 0]);
    expect(CLASSE_CABELO).toBe(1);
  });
});

describe('misturarMascara', () => {
  it('anda so uma fracao em direcao a nova mascara', () => {
    const anterior = new Uint8Array([0, 0, 255]);
    const nova = new Uint8Array([255, 0, 0]);
    expect(Array.from(misturarMascara(anterior, nova, 0.5))).toEqual([128, 0, 128]);
  });
  it('sem mascara anterior ou com tamanho diferente usa a nova', () => {
    const nova = new Uint8Array([10, 20]);
    expect(misturarMascara(null, nova, 0.5)).toBe(nova);
    expect(misturarMascara(new Uint8Array(3), nova, 0.5)).toBe(nova);
  });
});

describe('caixaDeRecorte', () => {
  it('envolve o rosto com margem e fica dentro do quadro', () => {
    const c = caixaDeRecorte(rosto())!;
    expect(c.x).toBeLessThan(0.4);
    expect(c.x + c.w).toBeGreaterThan(0.6);
    expect(c.y).toBeLessThanOrEqual(0.25);
    expect(c.y + c.h).toBeGreaterThan(0.65);
    expect(c.x).toBeGreaterThanOrEqual(0);
    expect(c.y).toBeGreaterThanOrEqual(0);
    expect(c.x + c.w).toBeLessThanOrEqual(1);
    expect(c.y + c.h).toBeLessThanOrEqual(1);
  });
  it('devolve null sem pontos suficientes', () => {
    expect(caixaDeRecorte(new Float32Array(30))).toBeNull();
  });
});

describe('zonaDaFranja', () => {
  it('cobre acima da linha dos olhos e dentro da largura do rosto', () => {
    const z = zonaDaFranja(rosto())!;
    expect(z.yBase).toBeCloseTo(0.41, 2);
    expect(z.yTopo).toBeLessThan(0.25);
    // um pouco alem das bordas do rosto, mas bem menos que as hastes
    expect(z.x0).toBeLessThan(0.4);
    expect(z.x0).toBeGreaterThan(0.3);
    expect(z.x1).toBeGreaterThan(0.6);
    expect(z.x1).toBeLessThan(0.7);
  });
  it('a zona nao inclui o lado da cabeca onde ficam as hastes', () => {
    const z = zonaDaFranja(rosto())!;
    const larguraRosto = 0.2;
    expect(0.5 - z.x0).toBeLessThan(larguraRosto * 0.7);
  });
  it('devolve null sem pontos suficientes', () => {
    expect(zonaDaFranja(new Float32Array(30))).toBeNull();
  });
});

describe('CamadaCabelo', () => {
  it('marca uVideoSrgb = 1 para VideoTexture sRGB (evita duplo gama) e 0 para textura comum', () => {
    const geo = new THREE.PlaneGeometry(1, 1);
    const camada = new CamadaCabelo(geo);
    const mat = camada.mesh.material as THREE.ShaderMaterial;

    const texVideo = new THREE.Texture();
    (texVideo as any).isVideoTexture = true;
    texVideo.colorSpace = THREE.SRGBColorSpace;
    camada.definirVideo(texVideo);
    expect(mat.uniforms.uVideoSrgb.value).toBe(1);

    const texFoto = new THREE.Texture();
    texFoto.colorSpace = THREE.SRGBColorSpace;
    camada.definirVideo(texFoto);
    expect(mat.uniforms.uVideoSrgb.value).toBe(0);

    camada.dispose();
    geo.dispose();
  });
});
