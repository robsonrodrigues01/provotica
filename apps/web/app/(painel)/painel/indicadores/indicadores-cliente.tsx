'use client';

import React, { useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { GraficoEvolucao } from './grafico';
import { BotaoCopiarUrl } from '../botao-copiar-url';
import type { Indicadores, DiasIndicadores } from '@/app/api/indicadores/obter-indicadores';

const PERIODOS: DiasIndicadores[] = [7, 30, 90];
const numero = new Intl.NumberFormat('pt-BR');

export function IndicadoresCliente({ dados, slugLoja, nomePlano, limiteArmacoes, mostrarCreditos }: {
  dados: Indicadores;
  slugLoja: string;
  nomePlano: string;
  limiteArmacoes: number | null;
  mostrarCreditos: boolean;
}) {
  const router = useRouter();
  const [carregando, iniciarTransicao] = useTransition();
  const { dias, totais, uso, ranking, semVisita, buscasSemResultado } = dados;
  const provas = totais.provasCamera + totais.provasFoto;
  const vazio = !totais.visitas && !totais.modelosVistos && !provas && !totais.cliquesQueroEste;
  const metricas = [
    ['Visitas ao catálogo', numero.format(totais.visitas), `${numero.format(totais.modelosVistos)} Armações vistas`],
    ['Provas no provador', numero.format(provas), `${numero.format(totais.provasCamera)} Provas ao vivo · ${numero.format(totais.provasFoto)} Provas por foto`],
    ['Cliques em "Quero este"', numero.format(totais.cliquesQueroEste), 'Cliques no botão do WhatsApp'],
    ['Taxa de conversão', totais.conversao.toLocaleString('pt-BR', { style: 'percent', maximumFractionDigits: 1 }), 'Cliques em relação às visitas'],
  ];

  return (
    <div className="pn-pagina pn-indicadores" aria-busy={carregando}>
      <header className="pn-linha pn-espalhar">
        <div>
          <h1>Indicadores</h1>
          <p className="text-muted">Acompanhe as visitas, provas e cliques no WhatsApp da loja.</p>
        </div>
        <div className="pn-linha pn-periodos" role="group" aria-label="Selecionar período dos indicadores">
          {PERIODOS.map((periodo) => (
            <button key={periodo} type="button" className={`btn ${periodo === dias ? 'btn-primary' : 'btn-secondary'}`} aria-pressed={periodo === dias}
              onClick={() => iniciarTransicao(() => router.push(`/painel/indicadores?dias=${periodo}`, { scroll: false }))}>
              {periodo} dias
            </button>
          ))}
        </div>
      </header>
      {carregando && <p role="status" className="text-muted">Carregando indicadores do período...</p>}

      {vazio && (
        <section className="card pn-pilha">
          <h2>Seu catálogo ainda está aguardando as primeiras visitas</h2>
          <p className="text-muted">Compartilhe o link da loja para começar a acompanhar os resultados.</p>
          <BotaoCopiarUrl slug={slugLoja} />
        </section>
      )}

      <dl className="pn-grade pn-grade-numeros" aria-label="Métricas do catálogo no período">
        {metricas.map(([rotulo, valor, detalhe]) => (
          <div key={rotulo} className="card pn-numero">
            <dt>{rotulo}</dt><dd>{valor}</dd><small>{detalhe}</small>
          </div>
        ))}
      </dl>

      <section className="card pn-pilha">
        <div className="pn-linha pn-espalhar">
          <h2>Evolução de visitas e cliques</h2>
          <span className="pn-selo">Últimos {dias} dias</span>
        </div>
        <GraficoEvolucao serie={dados.serie} />
      </section>

      <section className="card pn-pilha">
        <h2>Armações mais provadas</h2>
        {ranking.length === 0 ? <p className="text-muted">Ainda não há armações no ranking deste período.</p> : (
          <table className="pn-tabela pn-ranking">
            <thead>
              <tr><th scope="col">Armação</th><th scope="col">Vistas</th><th scope="col">Provas</th><th scope="col">Cliques</th></tr>
            </thead>
            <tbody>{[...ranking].sort((a, b) => b.provas - a.provas || b.cliques - a.cliques || b.vistas - a.vistas).map((item) => (
              <tr key={item.produtoId}><th scope="row">{item.nome}</th><td>{numero.format(item.vistas)}</td><td>{numero.format(item.provas)}</td><td>{numero.format(item.cliques)}</td></tr>
            ))}</tbody>
          </table>
        )}
      </section>

      <div className="pn-grade pn-grade-dupla">
        <section className="card pn-pilha">
          <h2 id="armacoes-sem-visitas">Armações sem visitas</h2>
          {semVisita.length ? (
            <ul className="pn-lista-indicadores" tabIndex={0} aria-labelledby="armacoes-sem-visitas">
              {semVisita.map((item) => <li key={item.produtoId}>{item.nome}</li>)}
            </ul>
          ) : <p className="text-muted">Nenhuma armação sem visitas no período.</p>}
        </section>
        <section className="card pn-pilha">
          <h2 id="buscas-sem-resultado">Buscas sem resultado</h2>
          {buscasSemResultado.length ? (
            <ul className="pn-lista-indicadores" tabIndex={0} aria-labelledby="buscas-sem-resultado">
              {buscasSemResultado.map(({ termo, quantidade }) => <li key={termo}>{termo} ({numero.format(quantidade)})</li>)}
            </ul>
          ) : <p className="text-muted">Nenhuma busca sem resultado no período.</p>}
        </section>
      </div>

      <section className="card pn-pilha">
        <h2>Interações com o catálogo</h2>
        <p>{numero.format(totais.favoritos)} Favoritos · {numero.format(totais.compartilhamentos)} Compartilhamentos</p>
      </section>

      <section className="card pn-pilha">
        <h2>Uso do plano</h2>
        <p>{numero.format(uso.produtos)} {uso.produtos === 1 ? 'armação cadastrada' : 'armações cadastradas'} no plano {nomePlano}{limiteArmacoes === null ? ', sem limite.' : `, de ${limiteArmacoes} permitidas.`}</p>
        {limiteArmacoes !== null && <progress aria-label="Armações cadastradas no plano" value={uso.produtos} max={limiteArmacoes} />}
        {mostrarCreditos && <p>Saldo de créditos de 3D: <strong>{numero.format(uso.saldoCreditos)}</strong></p>}
        <Link href="/painel/plano-e-cobranca" className="btn btn-secondary">Ver plano e cobrança</Link>
      </section>

      <footer className="text-muted">
        Os números são anônimos: não guardamos IP, rosto, vídeo nem dados pessoais de quem visita.
      </footer>
    </div>
  );
}
