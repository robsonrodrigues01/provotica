import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { exigirSessao } from '@/lib/sessao';
import { resolverLojaAtivaDoUsuario } from '@/lib/loja-da-sessao';
import { listarCadastros, type CadastroResumo } from '@provotica/db';
import { criarArmazenamento } from '@provotica/storage';
import { gerar3dHabilitado } from '@/lib/gerar-3d';
import { NovaArmacao } from './nova-armacao';
import './armacoes.css';

export const metadata: Metadata = { title: 'Armações' };
export const dynamic = 'force-dynamic';

const ROTULO: Record<string, { texto: string; classe: string }> = {
  rascunho: { texto: 'Rascunho', classe: '' },
  fotos_ok: { texto: 'Fotos ok', classe: 'ar-pill-azul' },
  gerando: { texto: 'Gerando', classe: 'ar-pill-alerta' },
  refazer_foto: { texto: 'Refazer foto', classe: 'ar-pill-ruim' },
  pronta: { texto: 'Pronta', classe: 'ar-pill-ok' },
  publicada: { texto: 'Publicada', classe: 'ar-pill-ok' },
};

const FILTROS: { chave: string; rotulo: string; casa: (c: CadastroResumo) => boolean }[] = [
  { chave: 'todas', rotulo: 'Todas', casa: () => true },
  { chave: 'rascunho', rotulo: 'Rascunho', casa: (c) => c.status === 'rascunho' || c.status === 'fotos_ok' },
  { chave: 'gerando', rotulo: 'Gerando', casa: (c) => c.status === 'gerando' },
  { chave: 'prontas', rotulo: 'Prontas', casa: (c) => c.status === 'pronta' },
  { chave: 'publicadas', rotulo: 'Publicadas', casa: (c) => c.status === 'publicada' },
];

export default async function ArmacoesPage({ searchParams }: { searchParams: Promise<{ filtro?: string }> }) {
  const sessao = await exigirSessao();
  const loja = await resolverLojaAtivaDoUsuario(sessao.usuario.id);
  if (!loja) redirect('/cadastro');

  const { filtro: filtroParam } = await searchParams;
  const filtro = FILTROS.find((f) => f.chave === filtroParam) ?? FILTROS[0];

  const todas = await listarCadastros(loja.id);
  const lista = todas.filter(filtro.casa);
  const arm = criarArmazenamento();
  const gerar3d = gerar3dHabilitado();

  return (
    <div className="ar">
      <div className="ar-topo">
        <div>
          <h1>Armações</h1>
          <p className="ar-muted">
            {todas.length === 1 ? '1 armação' : `${todas.length} armações`}. Cadastre pelo celular: a câmera guia as fotos.
          </p>
        </div>
        <NovaArmacao />
      </div>

      <nav className="ar-abas" aria-label="Filtrar armações">
        {FILTROS.map((f) => (
          <Link
            key={f.chave}
            className="ar-aba"
            href={f.chave === 'todas' ? '/painel/armacoes' : `/painel/armacoes?filtro=${f.chave}`}
            aria-current={f.chave === filtro.chave ? 'page' : undefined}
          >
            {f.rotulo}
          </Link>
        ))}
      </nav>

      {lista.length === 0 ? (
        <section className="ar-card ar-vazio">
          <h2>{todas.length === 0 ? 'Nenhuma armação ainda' : 'Nada por aqui'}</h2>
          <p className="ar-muted">
            {todas.length === 0
              ? (gerar3d ? 'Comece pela primeira: leva uns minutos e o 3D sai pronto.' : 'Comece pela primeira: tire as fotos e preencha a ficha.')
              : 'Nenhuma armação neste filtro.'}
          </p>
          {todas.length === 0 ? <NovaArmacao rotulo="Cadastrar a primeira armação" /> : null}
        </section>
      ) : (
        <ul className="ar-lista">
          {lista.map((c) => {
            const rotulo = ROTULO[c.status] ?? ROTULO.rascunho;
            const nome = [c.marca, c.nome].filter(Boolean).join(' ') || 'Armação sem nome';
            const antigo = c.fotosCapturadas === 0 && c.status === 'publicada';
            return (
              <li key={c.id}>
                <Link href={antigo ? `/painel/produtos/${c.id}/editar` : `/painel/armacoes/${c.id}`} className="ar-item">
                  {c.fotoFrenteChave ? (
                    <img src={arm.urlPublica(c.fotoFrenteChave)} alt="" width={72} height={54} />
                  ) : (
                    <span className="ar-sem-foto" aria-hidden="true">
                      {c.fotosCapturadas}/5
                    </span>
                  )}
                  <span>
                    <b>{nome}</b>
                    <span className="ar-sub">
                      {c.status === 'rascunho'
                        ? `${c.fotosCapturadas} de 5 fotos`
                        : c.temGlb
                          ? 'Pronta para provar'
                          : antigo
                            ? 'Cadastro anterior'
                            : `${c.fotosCapturadas} de 5 fotos`}
                    </span>
                  </span>
                  <span className={`ar-pill ${rotulo.classe}`}>{rotulo.texto}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
