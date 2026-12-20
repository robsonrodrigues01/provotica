'use client';

import React, { useEffect, useRef, useState } from 'react';

interface PontoSerie {
  dia: string;
  visitas: number;
  cliques: number;
}

interface GraficoProps {
  serie: PontoSerie[];
}

function formatarDataCurta(dataIso: string): string {
  // '2026-10-19' -> '19/10'
  const partes = dataIso.split('-');
  if (partes.length === 3) {
    return `${partes[2]}/${partes[1]}`;
  }
  return dataIso;
}

function formatarDataCompleta(dataIso: string): string {
  // '2026-10-19' -> '19/10/2026'
  const partes = dataIso.split('-');
  if (partes.length === 3) {
    return `${partes[2]}/${partes[1]}/${partes[0]}`;
  }
  return dataIso;
}

const TECLAS_DE_MOVIMENTO: Record<string, (atual: number, n: number) => number> = {
  ArrowRight: (i, n) => Math.min(i + 1, n - 1),
  ArrowLeft: (i) => Math.max(i - 1, 0),
  Home: () => 0,
  End: (_, n) => n - 1,
};

// Indice do ponto a focar (setas) ou a mostrar (Enter/Espaco); null fecha o detalhe.
export function teclaNoGrafico(tecla: string, atual: number, total: number): number | null | 'ignorar' {
  const mover = TECLAS_DE_MOVIMENTO[tecla];
  if (mover) return mover(atual, total);
  if (tecla === 'Enter' || tecla === ' ') return atual;
  if (tecla === 'Escape') return null;
  return 'ignorar';
}

export function GraficoEvolucao({ serie }: GraficoProps) {
  const [pontoAtivo, setPontoAtivo] = useState<number | null>(null);
  const caixaRef = useRef<HTMLDivElement>(null);
  const pontosRef = useRef<(SVGGElement | null)[]>([]);
  const [larguraCaixa, setLarguraCaixa] = useState(680);
  useEffect(() => {
    const el = caixaRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver((entradas) => {
      const w = entradas[0]?.contentRect.width;
      if (w) setLarguraCaixa(w);
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  if (!serie || serie.length === 0) {
    return (
      <div
        style={{
          padding: '32px 16px',
          textAlign: 'center',
          color: 'var(--muted)',
          fontSize: '0.875rem',
        }}
      >
        Nenhum dado registrado para o período selecionado.
      </div>
    );
  }

  const n = serie.length;

  // Dimensões do viewBox
  const estreito = larguraCaixa < 520;
  const viewBoxWidth = estreito ? 360 : 680;
  const viewBoxHeight = 240;
  const paddingLeft = 44;
  const paddingRight = 20;
  const paddingTop = 24;
  const paddingBottom = 42;
  const chartWidth = viewBoxWidth - paddingLeft - paddingRight;
  const chartHeight = viewBoxHeight - paddingTop - paddingBottom;

  // Valor máximo no eixo Y
  const maxBruto = Math.max(
    ...serie.map((s) => Math.max(Number(s.visitas) || 0, Number(s.cliques) || 0)),
    0
  );
  const maxVal = maxBruto === 0 ? 5 : Math.max(Math.ceil(maxBruto * 1.15), 3);

  // 3 marcas no eixo Y
  const yTicks = [
    { valor: 0, y: paddingTop + chartHeight },
    { valor: Math.round(maxVal / 2), y: paddingTop + chartHeight / 2 },
    { valor: maxVal, y: paddingTop },
  ];

  // Poucas datas no eixo X, igualmente espacadas e sem sobreposicao (3 no celular, 5 no desktop)
  const marcasX = estreito ? 3 : 5;
  const indicesEixoX: number[] = [];
  for (let k = 0; k < marcasX; k++) {
    const idx = Math.round((k * (n - 1)) / (marcasX - 1));
    if (!indicesEixoX.includes(idx)) indicesEixoX.push(idx);
  }

  // Coordenadas dos pontos
  const pontos = serie.map((s, i) => {
    const x = paddingLeft + (i / Math.max(n - 1, 1)) * chartWidth;
    const yVisitas = paddingTop + chartHeight - ((Number(s.visitas) || 0) / maxVal) * chartHeight;
    const yCliques = paddingTop + chartHeight - ((Number(s.cliques) || 0) / maxVal) * chartHeight;
    return { ...s, x, yVisitas, yCliques, index: i };
  });

  const pathVisitas = pontos.reduce(
    (acc, p, i) => `${acc} ${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)},${p.yVisitas.toFixed(1)}`,
    ''
  );

  const pathCliques = pontos.reduce(
    (acc, p, i) => `${acc} ${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)},${p.yCliques.toFixed(1)}`,
    ''
  );

  const pontoSelecionado = pontoAtivo !== null ? pontos[pontoAtivo] : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Legenda visual com distinção por cor e traço */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
          fontSize: '0.8125rem',
          color: 'var(--text)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          {/* Visitas: Linha contínua azul */}
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <span
              style={{
                display: 'inline-block',
                width: 22,
                height: 3,
                backgroundColor: 'var(--action)',
                borderRadius: 2,
              }}
              aria-hidden="true"
            />
            <span>
              <strong>Visitas ao catálogo</strong> (linha cheia)
            </span>
          </div>

          {/* Cliques: Linha tracejada teal escuro */}
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <span
              style={{
                display: 'inline-block',
                width: 22,
                height: 3,
                backgroundImage: 'repeating-linear-gradient(to right, #0F766E 0, #0F766E 5px, transparent 5px, transparent 9px)',
              }}
              aria-hidden="true"
            />
            <span>
              <strong>Cliques em Quero este</strong> (linha tracejada)
            </span>
          </div>
        </div>

        {/* Resumo do ponto em foco/hover; a regiao viva fica sempre montada para o leitor de tela anunciar */}
        <div aria-live="polite">
        {pontoSelecionado ? (
          <div
            style={{
              fontSize: '0.8125rem',
              color: 'var(--text)',
              backgroundColor: 'var(--surface-subtle)',
              padding: '2px 8px',
              borderRadius: 'var(--radius-control)',
            }}
          >
            <strong>{formatarDataCompleta(pontoSelecionado.dia)}:</strong> {pontoSelecionado.visitas} visitas, {pontoSelecionado.cliques} cliques
          </div>
        ) : (
          <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
            Toque, clique ou use as setas nos pontos para ver detalhes
          </div>
        )}
        </div>
      </div>

      {/* SVG próprio responsivo */}
      <div
        ref={caixaRef}
        style={{
          position: 'relative',
          width: '100%',
          backgroundColor: 'var(--surface)',
          borderRadius: 'var(--radius-control)',
          border: '1px solid var(--border)',
          padding: '8px 4px',
          boxSizing: 'border-box',
          overflow: 'hidden',
        }}
      >
        <svg
          viewBox={`0 0 ${viewBoxWidth} ${viewBoxHeight}`}
          width="100%"
          height="auto"
          role="img"
          aria-labelledby="grafico-titulo grafico-desc"
          style={{ display: 'block', maxWidth: '100%', overflow: 'visible' }}
        >
          <title id="grafico-titulo">Evolução diária de visitas e cliques no período</title>
          <desc id="grafico-desc">
            Gráfico de linhas comparando visitas diárias ao catálogo em linha contínua e cliques no botão Quero este em linha tracejada.
          </desc>

          {/* Linhas e rótulos do eixo Y */}
          {yTicks.map((tick, idx) => (
            <g key={`ytick-${idx}`}>
              <line
                x1={paddingLeft}
                y1={tick.y}
                x2={paddingLeft + chartWidth}
                y2={tick.y}
                stroke="var(--border)"
                strokeWidth="1"
                strokeDasharray={tick.valor === 0 ? 'none' : '3 3'}
              />
              <text
                x={paddingLeft - 8}
                y={tick.y + 4}
                textAnchor="end"
                fontSize="11"
                fill="var(--muted)"
                fontFamily="inherit"
              >
                {tick.valor}
              </text>
            </g>
          ))}

          {/* Rótulos do eixo X */}
          {indicesEixoX.map((idx) => {
            const p = pontos[idx];
            if (!p) return null;
            return (
              <text
                key={`xtick-${idx}`}
                x={p.x}
                y={paddingTop + chartHeight + 22}
                textAnchor="middle"
                fontSize="11"
                fill="var(--muted)"
                fontFamily="inherit"
              >
                {formatarDataCurta(p.dia)}
              </text>
            );
          })}

          {/* Linha de Visitas (cheia, cor de ação) */}
          <path
            d={pathVisitas}
            fill="none"
            stroke="var(--action)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Linha de Cliques em Quero este (tracejada, alto contraste) */}
          <path
            d={pathCliques}
            fill="none"
            stroke="#0F766E"
            strokeWidth="2.5"
            strokeDasharray="6 4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Pontos clicáveis / hoveráveis */}
          {pontos.map((p, idx) => {
            const ativo = pontoAtivo === idx;
            return (
              <g
                key={`ponto-${idx}`}
                ref={(el) => { pontosRef.current[idx] = el; }}
                tabIndex={0}
                role="button"
                onClick={() => setPontoAtivo(idx)}
                onKeyDown={(e) => {
                  const destino = teclaNoGrafico(e.key, idx, n);
                  if (destino === 'ignorar') return;
                  e.preventDefault();
                  if (e.key in TECLAS_DE_MOVIMENTO) pontosRef.current[destino ?? idx]?.focus();
                  else setPontoAtivo(destino);
                }}
                aria-label={`${formatarDataCompleta(p.dia)}: ${p.visitas} visitas, ${p.cliques} cliques`}
                onMouseEnter={() => setPontoAtivo(idx)}
                onMouseLeave={() => setPontoAtivo(null)}
                onFocus={() => setPontoAtivo(idx)}
                onBlur={() => setPontoAtivo(null)}
                style={{
                  cursor: 'pointer',
                  outline: ativo ? '2px solid var(--action, #002BFD)' : 'none',
                  outlineOffset: 3,
                }}
              >
                {/* Marcador circular para visitas */}
                <circle
                  cx={p.x}
                  cy={p.yVisitas}
                  r={ativo ? 5.5 : n <= 30 ? 3.5 : 2}
                  fill="var(--action)"
                  stroke="var(--surface)"
                  strokeWidth="1.5"
                />

                {/* Marcador quadrado para cliques (distinção geométrica) */}
                <rect
                  x={p.x - (ativo ? 4.5 : 3)}
                  y={p.yCliques - (ativo ? 4.5 : 3)}
                  width={ativo ? 9 : 6}
                  height={ativo ? 9 : 6}
                  fill="#0F766E"
                  stroke="var(--surface)"
                  strokeWidth="1.5"
                />

                {/* Área de toque acessível para mouse e toque mobile */}
                <rect
                  x={p.x - 12}
                  y={paddingTop}
                  width={24}
                  height={chartHeight}
                  fill="transparent"
                />
              </g>
            );
          })}
        </svg>
      </div>

      {/* Tabela alternativa oculta visualmente para leitor de tela (WCAG) */}
      <div
        style={{
          position: 'fixed',
          left: 0,
          top: 0,
          width: 1,
          height: 1,
          maxWidth: 1,
          maxHeight: 1,
          padding: 0,
          margin: 0,
          overflow: 'hidden',
          clip: 'rect(0, 0, 0, 0)',
          clipPath: 'inset(50%)',
          whiteSpace: 'nowrap',
          border: 0,
        }}
      >
        <table
          style={{
            display: 'block',
            width: 1,
            maxWidth: 1,
            height: 1,
            maxHeight: 1,
            overflow: 'hidden',
          }}
        >
          <caption style={{ display: 'block', width: 1, maxWidth: 1, height: 1, overflow: 'hidden' }}>
            Evolução diária de visitas ao catálogo e cliques em Quero este
          </caption>
          <thead style={{ display: 'block', width: 1, maxWidth: 1, height: 1, overflow: 'hidden' }}>
            <tr style={{ display: 'block', width: 1, maxWidth: 1, height: 1, overflow: 'hidden' }}>
              <th scope="col" style={{ display: 'block', width: 1, maxWidth: 1, height: 1, overflow: 'hidden' }}>Data</th>
              <th scope="col" style={{ display: 'block', width: 1, maxWidth: 1, height: 1, overflow: 'hidden' }}>Visitas ao catálogo</th>
              <th scope="col" style={{ display: 'block', width: 1, maxWidth: 1, height: 1, overflow: 'hidden' }}>Cliques em Quero este</th>
            </tr>
          </thead>
          <tbody style={{ display: 'block', width: 1, maxWidth: 1, height: 1, overflow: 'hidden' }}>
            {serie.map((s) => (
              <tr key={s.dia} style={{ display: 'block', width: 1, maxWidth: 1, height: 1, overflow: 'hidden' }}>
                <td style={{ display: 'block', width: 1, maxWidth: 1, height: 1, overflow: 'hidden' }}>{formatarDataCompleta(s.dia)}</td>
                <td style={{ display: 'block', width: 1, maxWidth: 1, height: 1, overflow: 'hidden' }}>{s.visitas}</td>
                <td style={{ display: 'block', width: 1, maxWidth: 1, height: 1, overflow: 'hidden' }}>{s.cliques}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
