import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LAYOUTS } from '@provotica/shared';
import {
  LAYOUTS_VISUAIS,
  obterLayoutVisual,
  corTextoSobre,
  contrasteWcag,
} from '../src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('layouts', () => {
  it('deve ter os ids de LAYOUTS_VISUAIS exatamente iguais a LAYOUTS de @provotica/shared', () => {
    const idsVisuais = LAYOUTS_VISUAIS.map((l) => l.id);
    expect(idsVisuais).toEqual([...LAYOUTS]);
  });

  it('deve retornar layout classico como fallback para id desconhecido ou nulo', () => {
    const padrao = obterLayoutVisual('classico');
    expect(obterLayoutVisual('desconhecido')).toEqual(padrao);
    expect(obterLayoutVisual('')).toEqual(padrao);
    expect(obterLayoutVisual(null)).toEqual(padrao);
    expect(obterLayoutVisual(undefined)).toEqual(padrao);
  });

  it('deve possuir arquivo css existente e escopado com [data-layout="<id>"] para cada id', () => {
    for (const layout of LAYOUTS_VISUAIS) {
      const caminhoCss = path.join(__dirname, `../src/layouts/${layout.id}.css`);
      expect(fs.existsSync(caminhoCss)).toBe(true);

      const conteudo = fs.readFileSync(caminhoCss, 'utf-8');
      expect(conteudo).toContain(`[data-layout="${layout.id}"]`);
    }
  });

  it('deve garantir contraste >= 4.5 para 20 cores variadas', () => {
    const coresVariadas = [
      '#FFFF00',
      '#002BFD',
      '#000000',
      '#FFFFFF',
      '#FF5722',
      '#4CAF50',
      '#9C27B0',
      '#E5FF00',
      '#12151E',
      '#FAFAF6',
      '#00BCD4',
      '#3F51B5',
      '#D8DCE6',
      '#673AB7',
      '#009688',
      '#8BC34A',
      '#CDDC39',
      '#FFC107',
      '#FF9800',
      '#795548',
    ];

    expect(coresVariadas.length).toBe(20);

    for (const cor of coresVariadas) {
      const corTexto = corTextoSobre(cor);
      expect(['#11131B', '#FAFAF6']).toContain(corTexto);

      const ratio = contrasteWcag(cor, corTexto);
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('deve conter todas as classes do contrato em catalogo-base.css', () => {
    const caminhoBase = path.join(__dirname, '../src/catalogo-base.css');
    expect(fs.existsSync(caminhoBase)).toBe(true);
    const css = fs.readFileSync(caminhoBase, 'utf-8');

    const classesContrato = [
      'cat',
      'cat-cabecalho',
      'cat-logo',
      'cat-nome',
      'cat-acoes',
      'cat-frete',
      'cat-frete-texto',
      'cat-frete-regiao',
      'cat-busca',
      'cat-busca-campo',
      'cat-filtros',
      'cat-filtro',
      'cat-select',
      'cat-faixa',
      'cat-campo-num',
      'cat-chip',
      'cat-contagem',
      'cat-grade',
      'cat-item',
      'cat-card',
      'cat-card-midia',
      'cat-card-link',
      'cat-card-img',
      'cat-selo',
      'cat-selo-3d',
      'cat-selo-desc',
      'cat-fav',
      'cat-card-corpo',
      'cat-card-marca',
      'cat-card-nome',
      'cat-card-preco',
      'cat-preco-original',
      'cat-preco-final',
      'cat-preco-consulte',
      'cat-vazio',
      'cat-rodape',
      'prod',
      'prod-voltar',
      'prod-midia',
      'prod-visualizador',
      'prod-galeria',
      'prod-galeria-principal',
      'prod-galeria-miniaturas',
      'prod-miniatura',
      'prod-info',
      'prod-marca',
      'prod-nome',
      'prod-preco',
      'prod-acoes',
      'prod-descricao',
      'prod-specs',
      'prod-quero',
      'prod-quero-botao',
    ];

    for (const classe of classesContrato) {
      const regex = new RegExp(`\\.${classe}(?:[^a-zA-Z0-9_-]|$)`);
      const presente = regex.test(css);
      expect(presente, `Classe .${classe} deve estar presente no catalogo-base.css`).toBe(true);
    }
  });
});
