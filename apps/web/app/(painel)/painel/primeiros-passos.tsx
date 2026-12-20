import React from 'react';
import Link from 'next/link';
import type { ResultadoPrimeirosPassos } from '@provotica/shared';

/** O que falta para a loja ficar no ar. Some quando os 4 passos estão feitos. */
export function PrimeirosPassos({ resultado }: { resultado: ResultadoPrimeirosPassos }) {
  const { passos, concluidos, total, atual } = resultado;
  const percentual = Math.round((concluidos / total) * 100);

  return (
    <section className="pp" aria-labelledby="titulo-primeiros-passos">
      <div className="pp-topo">
        <span className="pp-eyebrow">Primeiros passos</span>
        <h2 id="titulo-primeiros-passos">Vamos colocar sua loja no ar</h2>
        <p className="pp-muted">
          {concluidos === 0 ? `São ${total} passos rápidos.` : `${concluidos} de ${total} passos concluídos.`} Você pode voltar aqui quando quiser.
        </p>
        <div className="pp-barra" role="progressbar" aria-label="Primeiros passos" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentual}>
          <i style={{ width: `${percentual}%` }} />
        </div>
      </div>
      <ol className="pp-lista">
        {passos.map((p, i) => {
          const ehAtual = atual?.chave === p.chave;
          return (
            <li key={p.chave} className={`pp-passo${p.feito ? ' feito' : ''}${ehAtual ? ' atual' : ''}`} aria-current={ehAtual ? 'step' : undefined}>
              <span className="pp-num" aria-hidden="true">
                {p.feito ? (
                  <svg viewBox="0 0 24 24">
                    <path d="M5 12l5 5 9-10" />
                  </svg>
                ) : (
                  i + 1
                )}
              </span>
              <span className="pp-texto">
                <b>{p.titulo}</b>
                <span>{p.feito ? 'Concluído' : p.descricao}</span>
              </span>
              {ehAtual ? (
                <Link href={p.href} className="pp-acao">
                  Continuar
                </Link>
              ) : null}
            </li>
          );
        })}
      </ol>
      <Link href="/painel/onboarding" className="pp-acao">
        Configurar endereço, aparência e publicação
      </Link>
    </section>
  );
}
