import React from 'react';
import { Pagina } from '../_site/moldura';

interface PaginaLegalProps {
  titulo: string;
  subtitulo?: string;
  dataAtualizacao?: string;
  children: React.ReactNode;
}

export function PaginaLegal({
  titulo,
  subtitulo,
  dataAtualizacao = 'Outubro de 2026',
  children,
}: PaginaLegalProps) {
  return (
    <Pagina>
      <section className="bg-blue" style={{ padding: '56px 0' }}>
        <div className="wrap col-s">
          <span className="eyebrow">Legal</span>
          <h1 className="h1" style={{ fontSize: 'clamp(36px, 5vw, 48px)', lineHeight: 1.05 }}>
            {titulo}
          </h1>
          {subtitulo ? <p style={{ color: '#E4E8FF' }}>{subtitulo}</p> : null}
          <p style={{ color: '#C9D0F5' }}>Última atualização: {dataAtualizacao}</p>
        </div>
      </section>

      <section className="sec-s" style={{ paddingBottom: 72 }}>
        <div className="narrow col" style={{ maxWidth: 820, gap: 24 }}>
          <div role="note" className="callout" style={{ background: '#FFF0C7', fontWeight: 600 }}>
            Rascunho para revisão jurídica. Este texto ainda não foi revisado por advogado.
          </div>
          <article className="prose">{children}</article>
        </div>
      </section>
    </Pagina>
  );
}

export default PaginaLegal;
