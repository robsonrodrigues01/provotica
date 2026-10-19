/**
 * @provotica/tryon - test/render/lentes.test.ts
 *
 * Testes unitarios de material de lentes, reflexos e mapa de ambiente.
 * Regras: sem travessao e sem emoji.
 */

import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  createGlassMaterial,
  glintForPose,
  reflectionEnvironmentData,
  LENS_OPACITY,
  SUN_LENS_OPACITY,
} from '../../src/render/lentes';

describe('lentes e reflexos', () => {
  it('createGlassMaterial cria material fisico com propriedades opticas corretas', () => {
    const dummyTex = new THREE.Texture();
    const mat = createGlassMaterial(dummyTex, 0.2);

    expect(mat.isMeshPhysicalMaterial).toBe(true);
    expect(mat.metalness).toBe(0);
    expect(mat.roughness).toBeCloseTo(0.065);
    expect(mat.ior).toBe(1.5);
    expect(mat.transmission).toBe(0);
    expect(mat.transparent).toBe(true);
    expect(mat.depthWrite).toBe(false);
    expect(mat.opacity).toBeCloseTo(0.2);
    expect(mat.envMap).toBe(dummyTex);
  });

  it('createGlassMaterial limita opacidade entre 0 e 1', () => {
    expect(createGlassMaterial(null, -0.5).opacity).toBe(0);
    expect(createGlassMaterial(null, 1.5).opacity).toBe(1);
  });

  it('reflectionEnvironmentData gera textura HDR procedural com paineis de luz', () => {
    const data = reflectionEnvironmentData(128, 64);
    expect(data.length).toBe(128 * 64 * 4);

    let maxVal = 0;
    let minVal = Infinity;

    for (let i = 0; i < data.length; i += 4) {
      expect(data[i + 3]).toBe(1); // Canal alfa sempre 1
      for (let j = 0; j < 3; j++) {
        const val = data[i + j];
        expect(Number.isFinite(val)).toBe(true);
        maxVal = Math.max(maxVal, val);
        minVal = Math.min(minVal, val);
      }
    }

    expect(maxVal).toBeGreaterThan(3.0);
    expect(minVal).toBeLessThan(0.15);
  });

  it('glintForPose calcula deslocamento e intensidade do reflexo com Fresnel', () => {
    const deFrente = glintForPose({ yaw: 0, pitch: 0, roll: 0 });
    expect(deFrente.shiftX).toBeCloseTo(0);
    expect(deFrente.shiftY).toBeCloseTo(0);
    expect(deFrente.strength).toBeCloseTo(0.35);

    const virado = glintForPose({ yaw: 0.5, pitch: 0.2, roll: 0 });
    expect(virado.shiftX).toBeLessThan(0);
    expect(virado.shiftY).toBeGreaterThan(0);
    expect(virado.strength).toBeGreaterThan(0.35);
  });

  it('constantes de opacidade padrao de grau e sol estao definidas', () => {
    expect(LENS_OPACITY).toBe(0.9);
    expect(SUN_LENS_OPACITY).toBe(0.9);
  });
});
