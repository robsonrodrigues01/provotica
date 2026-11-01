import React from 'react';
import { urlSite } from '@provotica/shared';
import { Armacao } from './icones';
import { Identidade } from './identidade';

interface PaginaErroProps {
  /** O destaque grande no topo (ex.: "4 óculos 4"). */
  destaque?: React.ReactNode;
  titulo: string;
  texto: string;
  detalhe?: string;
  children: React.ReactNode;
}

/** Tela cheia azul para 404 e erros inesperados, com o logo e as ações da página. */
export function PaginaErro({ destaque, titulo, texto, detalhe, children }: PaginaErroProps) {
  return (
    <Identidade>
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--blue)', color: 'var(--s1)' }}>
        <header className="wrap nav-in" style={{ width: '100%' }}>
          <a href={urlSite('/')} aria-label="Provótica, início">
            <img src="/logo-provotica.png" alt="Provótica" width={175} height={30} style={{ height: 30, width: 'auto', display: 'block' }} />
          </a>
        </header>
        <main style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '32px 0 72px' }}>
          <div className="wrap center col" style={{ alignItems: 'center', gap: 20, maxWidth: 700 }}>
            {destaque}
            <h1 className="h2">{titulo}</h1>
            <p className="lead" style={{ color: '#E4E8FF' }}>
              {texto}
            </p>
            {detalhe ? <p className="small" style={{ color: '#C9D0F5' }}>{detalhe}</p> : null}
            <div className="row" style={{ justifyContent: 'center' }}>{children}</div>
          </div>
        </main>
      </div>
    </Identidade>
  );
}

/** "4 [óculos] 4" do design da página não encontrada. */
export function Destaque404() {
  return (
    <div
      aria-hidden="true"
      style={{ display: 'flex', alignItems: 'center', gap: 8, fontFamily: 'var(--ff-d)', fontWeight: 900, fontStyle: 'italic', fontSize: 'clamp(80px, 22vw, 160px)', lineHeight: 1 }}
    >
      4
      <Armacao style={{ width: 'clamp(100px, 28vw, 200px)', height: 'auto', color: 'var(--lime)' }} />4
    </div>
  );
}
