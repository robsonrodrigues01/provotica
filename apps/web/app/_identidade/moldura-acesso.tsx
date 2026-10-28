import React from 'react';
import { urlSite } from '@provotica/shared';
import { Armacao, Icone } from './icones';
import { Identidade } from './identidade';

interface MolduraAcessoProps {
  titulo: string;
  texto?: string;
  itens?: string[];
  extra?: React.ReactNode;
  rodape?: React.ReactNode;
  children: React.ReactNode;
}

// Telas de entrar, cadastro e recuperacao: painel azul a esquerda e formulario a direita.
export function MolduraAcesso({ titulo, texto, itens, extra, rodape, children }: MolduraAcessoProps) {
  return (
    <Identidade>
      <div className="split" style={{ minHeight: '100vh' }}>
        <div className="split-l">
          <a href={urlSite('/')} aria-label="Provótica, site" style={{ alignSelf: 'flex-start' }}>
            <img src="/logo-provotica.png" alt="Provótica" width={198} height={34} style={{ height: 34, width: 'auto', display: 'block' }} />
          </a>
          <div className="col" style={{ gap: 24 }}>
            <p className="h1" style={{ fontSize: 'clamp(36px, 5vw, 52px)', lineHeight: 1.02 }}>
              {titulo}
            </p>
            {texto ? <p className="lead">{texto}</p> : null}
            {extra}
            {itens ? (
              <ul className="tick" style={{ color: '#E4E8FF' }}>
                {itens.map((item) => (
                  <li key={item}>
                    <Icone nome="i-check" />
                    {item}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          {rodape ?? <Armacao className="esconder-celular" style={{ width: 200, height: 'auto', color: 'var(--lime)' }} />}
        </div>
        <main className="split-r">{children}</main>
      </div>
    </Identidade>
  );
}
