'use client';

import React, { useState } from 'react';

interface Ciclo {
  uma: string;
  varias: string;
  unidade: string;
  notaUma: string;
  notaVarias: string;
}

interface SeletorPlanosProps {
  mensal: Ciclo;
  anual: Ciclo;
  linkCadastro: string;
  linkContato: string;
  mostrarCreditos: boolean;
}

const ITENS_PLANO = [
  'Armações ilimitadas',
  'Provador virtual incluído',
  'Catálogo com 10 layouts',
  'Cobrança por Pix ou cartão',
];

const ITENS_VARIAS = [
  '10% de desconto em todas as lojas',
  'Uma cobrança única',
  'Soma com o desconto do anual',
  'Gerencie tudo em um só painel',
];

function Lista({ itens }: { itens: string[] }) {
  return (
    <ul className="tick tick-b">
      {itens.map((item) => (
        <li key={item}>
          <svg className="ic" aria-hidden="true">
            <use href="#i-check" />
          </svg>
          {item}
        </li>
      ))}
    </ul>
  );
}

export function SeletorPlanos({ mensal, anual, linkCadastro, linkContato, mostrarCreditos }: SeletorPlanosProps) {
  const [ehAnual, setEhAnual] = useState(true);
  const ciclo = ehAnual ? anual : mensal;

  return (
    <>
      <div className="row" style={{ justifyContent: 'center' }}>
        <div className="seg" role="group" aria-label="Periodicidade da cobrança">
          <button type="button" className={`seg-b${ehAnual ? '' : ' on'}`} aria-pressed={!ehAnual} onClick={() => setEhAnual(false)}>
            Mensal
          </button>
          <button type="button" className={`seg-b${ehAnual ? ' on' : ''}`} aria-pressed={ehAnual} onClick={() => setEhAnual(true)}>
            Anual <span className="pill pill-lime">2 meses grátis</span>
          </button>
        </div>
      </div>

      <div className="grid g2" style={{ alignItems: 'stretch' }} aria-live="polite">
        <div className="card plan hot">
          <div className="col-s">
            <span className="pill pill-lime" style={{ alignSelf: 'flex-start' }}>
              Plano Vitrine
            </span>
            <span className="price" style={{ marginTop: 8 }}>
              {ciclo.uma}
            </span>
            <span className="muted">{ciclo.unidade}</span>
            <span className="small muted">{ciclo.notaUma}</span>
          </div>
          <hr className="divider" />
          <Lista itens={mostrarCreditos ? [...ITENS_PLANO, '10 créditos de 3D de boas-vindas'] : ITENS_PLANO} />
          <a className="btn btn-p btn-lg btn-block" style={{ marginTop: 'auto' }} href={linkCadastro}>
            Criar minha loja
          </a>
        </div>
        <div className="card card-w plan">
          <div className="col-s">
            <span className="pill" style={{ alignSelf: 'flex-start' }}>
              2 lojas ou mais
            </span>
            <span className="price" style={{ marginTop: 8 }}>
              {ciclo.varias}
            </span>
            <span className="muted">{ciclo.unidade}, em cada loja</span>
            <span className="small muted">{ciclo.notaVarias}</span>
          </div>
          <hr className="divider" />
          <Lista itens={ITENS_VARIAS} />
          <a className="btn btn-o btn-lg btn-block" style={{ marginTop: 'auto' }} href={linkContato}>
            Falar com vendas
          </a>
        </div>
      </div>
    </>
  );
}
