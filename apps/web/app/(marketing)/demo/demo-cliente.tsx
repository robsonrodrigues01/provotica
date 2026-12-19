'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import { ehFotoTratada } from '@provotica/shared';
import { Icone } from '../../_identidade/icones';
import type { ArmacaoItem } from '../../(loja)/loja-site/provador/provador-tela-cheia';

const ProvadorTelaCheia = dynamic(
  () => import('../../(loja)/loja-site/provador/provador-tela-cheia').then((m) => m.ProvadorTelaCheia),
  { ssr: false }
);

export type ArmacaoDemo = ArmacaoItem;

const botaoArmacao: React.CSSProperties = {
  flex: 'none',
  width: 92,
  minHeight: 64,
  borderRadius: 12,
  background: '#fff',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  borderWidth: 3,
  borderStyle: 'solid',
  cursor: 'pointer',
  padding: 4,
};

export function DemoCliente({ armacoes }: { armacoes: ArmacaoDemo[] }) {
  const [indice, setIndice] = useState(0);
  const [provando, setProvando] = useState(false);

  if (armacoes.length === 0) {
    return (
      <div className="card col" style={{ flex: '0 1 420px', gap: 12 }}>
        <h2 className="h3">A demonstração volta em instantes</h2>
        <p className="muted">
          As armações da loja de exemplo estão sendo preparadas. Enquanto isso, veja como funciona ou crie a sua loja.
        </p>
      </div>
    );
  }

  const atual = armacoes[Math.min(indice, armacoes.length - 1)];
  const nomeAtual = [atual.marca, atual.nome].filter(Boolean).join(' ');
  const tratada = ehFotoTratada(atual.fotoUrl);

  return (
    <>
      <div className="col" style={{ flex: '0 1 380px', gap: 12 }}>
        <div className="v3d" style={{ aspectRatio: '4/5', width: '100%' }}>
          {tratada && <span className="sh" />}
          {atual.fotoUrl && (
            <img
              src={atual.fotoUrl}
              alt={`Armação ${nomeAtual}`}
              className={tratada ? 'v3s' : undefined}
              style={{ width: '82%', height: '70%', objectFit: 'contain' }}
            />
          )}
        </div>
        <div className="center">
          <b>{nomeAtual}</b>
          <div className="small muted">Prove no seu rosto para ver como fica</div>
        </div>

        <div
          role="group"
          aria-label="Escolha uma armação"
          style={{ display: 'flex', gap: 8, overflowX: 'auto', padding: 12, background: 'var(--blue)', borderRadius: 14 }}
        >
          {armacoes.map((a, i) => {
            const nome = [a.marca, a.nome].filter(Boolean).join(' ');
            return (
              <button
                key={a.id}
                type="button"
                aria-label={nome}
                aria-pressed={i === indice}
                onClick={() => setIndice(i)}
                style={{ ...botaoArmacao, borderColor: i === indice ? '#D8FB26' : 'transparent' }}
              >
                {a.fotoUrl ? (
                  <img src={a.fotoUrl} alt="" style={{ width: 76, height: 52, objectFit: 'contain' }} />
                ) : (
                  <span className="small">{a.nome}</span>
                )}
              </button>
            );
          })}
        </div>

        <button type="button" className="btn btn-p btn-lg btn-block" onClick={() => setProvando(true)} aria-haspopup="dialog">
          <Icone nome="i-cam" />
          Provar no meu rosto
        </button>
      </div>

      {provando && (
        <ProvadorTelaCheia armacoes={armacoes} armacaoInicialId={atual.id} aoFechar={() => setProvando(false)} />
      )}
    </>
  );
}
