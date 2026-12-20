import React from 'react';
import Link from 'next/link';
import { exigirOperadorInternoPagina } from '@/lib/operador-interno';
import { InternoNav } from './interno-nav';
import { varsFontes } from '../../_identidade/fontes';
import './interno.css';

export default async function InternoLayout({ children }: { children: React.ReactNode }) {
  const { operador } = await exigirOperadorInternoPagina();

  return (
    <div className="int-casca" style={varsFontes}>
      <aside className="int-lado" aria-label="Área interna da Provótica">
        <Link href="/interno/contas" className="int-logo" aria-label="Provótica Interno">
          <img src="/logo-provotica.png" alt="Provótica" width={152} height={26} />
        </Link>
        <div className="int-badge-area">
          <span className="int-pill int-pill-warn">Interno</span>
        </div>
        <InternoNav />
        <div className="int-pe">
          <strong>Equipe Provótica</strong>
          <div>Acesso restrito</div>
          <div style={{ marginTop: 6, opacity: 0.8 }}>{operador.nome}</div>
        </div>
      </aside>
      <main className="int-main">{children}</main>
    </div>
  );
}
