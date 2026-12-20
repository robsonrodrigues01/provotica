'use client';

import React, { useState } from 'react';
import type { Job3dFila, KpisFila3d } from '@provotica/db';
import { CHECKLIST_QA, ROTULO_ANGULO, rotuloPrazoJob3d, type AnguloFoto, type StatusJob3d } from '@provotica/shared';
import { Visualizador3D } from '../../../(loja)/loja-site/[slug]/p/[id]/visualizador-3d';

interface Fila {
  kpis: KpisFila3d;
  jobs: Job3dFila[];
}

type JobRevisao = Omit<Job3dFila, 'fotos'> & {
  glbUrl: string | null;
  fotos: { posicao: string; url: string }[];
};

const ABAS: { status: StatusJob3d; rotulo: string }[] = [
  { status: 'queued', rotulo: 'Na fila' },
  { status: 'processing', rotulo: 'Em produção' },
  { status: 'review', rotulo: 'Revisão de qualidade' },
  { status: 'failed', rotulo: 'Reprovados' },
];

const KPIS: { chave: keyof KpisFila3d; rotulo: string }[] = [
  { chave: 'naFila', rotulo: 'Na fila' },
  { chave: 'emProducao', rotulo: 'Em produção' },
  { chave: 'aguardandoRevisao', rotulo: 'Aguardando revisão' },
  { chave: 'reprovadosHoje', rotulo: 'Reprovados hoje' },
];

function tempoDesde(iso: string): string {
  const min = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
  if (min < 60) return `há ${min} min`;
  if (min < 1440) return `há ${Math.floor(min / 60)} h`;
  return `há ${Math.floor(min / 1440)} d`;
}

export function FilaCliente({ filaInicial }: { filaInicial: Fila }) {
  const [fila, setFila] = useState(filaInicial);
  const [aba, setAba] = useState<StatusJob3d>('review');
  const [job, setJob] = useState<JobRevisao | null>(null);
  const [marcados, setMarcados] = useState<Record<string, boolean>>({});
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [enviando, setEnviando] = useState(false);

  const jobs = fila.jobs.filter((j) => j.status === aba);
  const completo = CHECKLIST_QA.every((i) => marcados[i.id]);

  async function chamar(caminho: string, opcoes?: RequestInit) {
    const res = await fetch(caminho, opcoes);
    const dados = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(dados.erro || 'Não foi possível concluir. Tente de novo.');
    return dados;
  }

  async function revisar(id: string) {
    setErro('');
    setAviso('');
    setMarcados({});
    setMotivo('');
    setJob(null);
    try {
      setJob((await chamar(`/api/interno/fila/${id}`)).job);
    } catch (e) {
      setErro((e as Error).message);
    }
  }

  async function decidir(decisao: 'aprovar' | 'reprovar') {
    if (!job) return;
    if (decisao === 'reprovar' && !motivo.trim()) {
      setErro('Informe o motivo da reprovação');
      return;
    }
    setErro('');
    setEnviando(true);
    try {
      await chamar(`/api/interno/fila/${job.id}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(decisao === 'aprovar' ? { decisao, checklist: marcados } : { decisao, motivo }),
      });
      setJob(null);
      setAviso(decisao === 'aprovar' ? 'Modelo aprovado e entregue.' : 'Modelo reprovado.');
      setFila(await chamar('/api/interno/fila'));
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <>
      <div className="int-topo">
        <h1>Fila de produção de 3D</h1>
      </div>

      <div className="int-grid-4">
        {KPIS.map((k) => (
          <div key={k.chave} className="int-card" data-kpi={k.chave}>
            <div className="int-sub">{k.rotulo}</div>
            <div className="int-kpi">{fila.kpis[k.chave]}</div>
          </div>
        ))}
      </div>

      <div className="int-tabs" role="group" aria-label="Filtrar jobs">
        {ABAS.map((a) => (
          <button
            key={a.status}
            type="button"
            className={`int-tab ${aba === a.status ? 'on' : ''}`}
            aria-pressed={aba === a.status}
            onClick={() => setAba(a.status)}
          >
            {a.rotulo}
          </button>
        ))}
      </div>

      <div role="status">{aviso}</div>
      {erro && !job && <div role="alert">{erro}</div>}

      <div className="int-card int-card-tabela">
        <table className="int-tabela">
          <thead>
            <tr>
              <th>Armação</th>
              <th>Conta</th>
              <th>Entrada</th>
              <th>Prazo</th>
              <th>Ação</th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((j) => (
              <tr key={j.id} data-job={j.id} className={job?.id === j.id ? 'selecionada' : ''}>
                <td>
                  <strong>{j.nome}</strong>
                  <div className="int-sub">
                    {j.sku}
                    {j.ambiente === 'test' && ' · Teste'}
                  </div>
                </td>
                <td>{j.empresaNome}</td>
                <td suppressHydrationWarning>{tempoDesde(j.criadoEm)}</td>
                <td suppressHydrationWarning>
                  {j.status === 'failed' ? (
                    j.motivoFalha
                  ) : (
                    <span
                      suppressHydrationWarning
                      className={`int-pill ${rotuloPrazoJob3d(j.prazoEm) === 'Atrasado' ? 'int-pill-bad' : 'int-pill-line'}`}
                    >
                      {rotuloPrazoJob3d(j.prazoEm)}
                    </span>
                  )}
                </td>
                <td>
                  {j.status === 'review' && (
                    <button type="button" className="int-tab on" aria-label={`Revisar ${j.nome}`} onClick={() => revisar(j.id)}>
                      Revisar
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {jobs.length === 0 && (
              <tr>
                <td colSpan={5}>Nenhum job nesta aba.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {job && (
        <section className="int-card" aria-label="Revisão de qualidade">
          <h2>
            {job.nome} <span className="int-sub">{job.sku}</span>
          </h2>
          <div className="int-grid-2">
            <div>
              <h3>Fotos enviadas</h3>
              <div className="int-fotos">
                {job.fotos.map((f) => (
                  <figure key={f.posicao}>
                    <img src={f.url} alt={`Foto enviada: ${ROTULO_ANGULO[f.posicao as AnguloFoto] ?? f.posicao}`} />
                    <figcaption className="int-sub">{ROTULO_ANGULO[f.posicao as AnguloFoto] ?? f.posicao}</figcaption>
                  </figure>
                ))}
              </div>
            </div>
            <div>
              <h3>Modelo 3D gerado</h3>
              {job.glbUrl && (
                <div className="int-visor">
                  <Visualizador3D key={job.id} src={job.glbUrl} alt={`Modelo 3D de ${job.nome}`} />
                </div>
              )}
            </div>
          </div>

          <fieldset className="int-checklist">
            <legend>Checklist de qualidade</legend>
            {CHECKLIST_QA.map((i) => (
              <label key={i.id}>
                <input
                  type="checkbox"
                  name={i.id}
                  checked={Boolean(marcados[i.id])}
                  onChange={(e) => setMarcados((m) => ({ ...m, [i.id]: e.target.checked }))}
                />
                {i.rotulo}
              </label>
            ))}
          </fieldset>

          <div className="int-campo">
            <label htmlFor="motivo">Motivo, se reprovar</label>
            <textarea id="motivo" rows={3} maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          </div>

          {erro && <div role="alert">{erro}</div>}

          <div className="int-acoes">
            <button type="button" id="aprovar" className="int-botao" disabled={!completo || enviando} onClick={() => decidir('aprovar')}>
              Aprovar e entregar
            </button>
            <button type="button" id="reprovar" className="int-botao int-botao-perigo" disabled={enviando} onClick={() => decidir('reprovar')}>
              Reprovar
            </button>
          </div>
        </section>
      )}
    </>
  );
}
