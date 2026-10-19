import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LAYOUTS } from '@provotica/shared';
import {
  LAYOUTS_VISUAIS,
  obterLayoutVisual,
  type LayoutId,
} from '../src/index';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('layouts10 - Validação dos 10 layouts visuais', () => {
  it('existem exatamente 10 ids únicos em LAYOUTS_VISUAIS e coincidem com @provotica/shared', () => {
    expect(LAYOUTS_VISUAIS.length).toBe(10);
    const ids = LAYOUTS_VISUAIS.map((l) => l.id);
    const idsUnicos = new Set(ids);
    expect(idsUnicos.size).toBe(10);
    expect(ids).toEqual([...LAYOUTS]);
  });

  it('cada layout possui nome, descrição, colunas >= 1 e estiloCard', () => {
    for (const layout of LAYOUTS_VISUAIS) {
      expect(layout.id).toBeTruthy();
      expect(typeof layout.nome).toBe('string');
      expect(layout.nome.trim().length).toBeGreaterThan(0);

      expect(typeof layout.descricao).toBe('string');
      expect(layout.descricao.trim().length).toBeGreaterThan(0);

      expect(layout.colunas).toBeDefined();
      expect(layout.colunas.celular).toBeGreaterThanOrEqual(1);
      expect(layout.colunas.tablet).toBeGreaterThanOrEqual(1);
      expect(layout.colunas.desktop).toBeGreaterThanOrEqual(1);

      expect(typeof layout.estiloCard).toBe('string');
      expect(layout.estiloCard.trim().length).toBeGreaterThan(0);
    }
  });

  it('obterLayoutVisual devolve o objeto correto para cada id e faz fallback para classico', () => {
    for (const layout of LAYOUTS_VISUAIS) {
      const obtido = obterLayoutVisual(layout.id);
      expect(obtido).toBeDefined();
      expect(obtido.id).toBe(layout.id);
      expect(obtido.nome).toBe(layout.nome);
    }

    const padrao = obterLayoutVisual('classico');
    expect(obterLayoutVisual('invalido_xyz')).toEqual(padrao);
    expect(obterLayoutVisual('')).toEqual(padrao);
    expect(obterLayoutVisual(null)).toEqual(padrao);
    expect(obterLayoutVisual(undefined)).toEqual(padrao);
  });

  it('package.json de @provotica/themes exporta todos os 10 arquivos css de layouts', () => {
    const pkgPath = path.join(__dirname, '../package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
    expect(pkg.exports).toBeDefined();

    for (const id of LAYOUTS) {
      const chaveExport = `./layouts/${id}.css`;
      expect(pkg.exports[chaveExport]).toBe(`./src/layouts/${id}.css`);
    }
  });

  it('cada id tem arquivo CSS nao vazio que so usa seletores prefixados por .cat[data-layout="<id>"]', () => {
    const erros: string[] = [];

    for (const layout of LAYOUTS_VISUAIS) {
      const id = layout.id;
      const caminhoCss = path.join(__dirname, `../src/layouts/${id}.css`);

      expect(fs.existsSync(caminhoCss), `Arquivo ${caminhoCss} deve existir`).toBe(true);

      const conteudo = fs.readFileSync(caminhoCss, 'utf-8');
      expect(conteudo.trim().length, `Arquivo ${caminhoCss} não pode ser vazio`).toBeGreaterThan(0);

      const prefixoEsperado = `.cat[data-layout="${id}"]`;

      // Remove comentários preservando quebras de linha para manter números de linha fiéis
      const semComentarios = conteudo.replace(/\/\*[\s\S]*?\*\//g, (match) => {
        return '\n'.repeat((match.match(/\n/g) || []).length);
      });

      const linhas = semComentarios.split('\n');
      let profundidadeBloco = 0;
      let acumulado = '';
      let linhaInicio = 1;
      let dentroDeKeyframes = false;
      let profundidadeKeyframes = 0;

      for (let i = 0; i < linhas.length; i++) {
        const linhaOriginal = linhas[i];
        const numLinha = i + 1;

        for (let j = 0; j < linhaOriginal.length; j++) {
          const ch = linhaOriginal[j];

          if (ch === '{') {
            const candidatoSeletor = acumulado.trim();
            acumulado = '';
            profundidadeBloco++;

            if (candidatoSeletor.startsWith('@keyframes')) {
              dentroDeKeyframes = true;
              profundidadeKeyframes = profundidadeBloco;
              continue;
            }

            if (dentroDeKeyframes) {
              continue;
            }

            if (
              candidatoSeletor.startsWith('@media') ||
              candidatoSeletor.startsWith('@supports') ||
              candidatoSeletor.startsWith('@container') ||
              candidatoSeletor.startsWith('@layer')
            ) {
              continue;
            }

            if (candidatoSeletor.length > 0) {
              const seletores = candidatoSeletor
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean);

              for (const sel of seletores) {
                if (!sel.startsWith(prefixoEsperado)) {
                  erros.push(
                    `${caminhoCss}:${linhaInicio}: Seletor não prefixado por "${prefixoEsperado}": "${sel}"`
                  );
                }
              }
            }

            linhaInicio = numLinha;
          } else if (ch === '}') {
            if (dentroDeKeyframes && profundidadeBloco === profundidadeKeyframes) {
              dentroDeKeyframes = false;
            }
            profundidadeBloco--;
            acumulado = '';
            linhaInicio = numLinha;
          } else if (!dentroDeKeyframes && (profundidadeBloco === 0 || profundidadeBloco === 1)) {
            if (acumulado === '') {
              linhaInicio = numLinha;
            }
            acumulado += ch;
          }
        }
      }
    }

    expect(erros, `Seletores inválidos encontrados:\n${erros.join('\n')}`).toEqual([]);
  });
});
