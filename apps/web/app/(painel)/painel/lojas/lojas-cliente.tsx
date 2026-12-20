'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { formatarReais } from '@provotica/shared';

export interface LojaCardItem {
  id: string;
  nome: string;
  slug: string;
  endereco: string;
  urlLoja: string;
  atual: boolean;
  noAr: boolean;
  statusRotulo: string;
  totalArmacoes: number;
  saldoCreditos: number;
}

export interface ResumoCobrancaProps {
  planoId: 'vitrine' | 'vitrine_anual';
  lojasAtivas: number;
  descontoAplicado: boolean;
  percentualDesconto: number;
  totalCentavos: number;
  economiaCentavos: number;
  simulacaoDuasLojasMensalCentavos: number;
  simulacaoDuasLojasAnualCentavos: number;
}

interface LojasClienteProps {
  lojasIniciais: LojaCardItem[];
  cobranca: ResumoCobrancaProps;
  whatsappPadrao: string;
}

export function LojasCliente({
  lojasIniciais,
  cobranca,
  whatsappPadrao,
}: LojasClienteProps) {
  const router = useRouter();
  const [lojas, setLojas] = useState<LojaCardItem[]>(lojasIniciais);
  const [trocandoId, setTrocandoId] = useState<string | null>(null);
  const [mostrarFormulario, setMostrarFormulario] = useState(false);

  const [nome, setNome] = useState('');
  const [slug, setSlug] = useState('');
  const [whatsapp, setWhatsapp] = useState(whatsappPadrao);
  const [criando, setCriando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [mensagemSucesso, setMensagemSucesso] = useState<string | null>(null);

  async function abrirPainelDaLoja(lojaId: string) {
    setErro(null);
    setTrocandoId(lojaId);
    try {
      const res = await fetch('/api/lojas/ativa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lojaId }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErro(json.erro || 'Não foi possível abrir o painel desta Loja.');
        return;
      }
      router.push('/painel');
      router.refresh();
    } catch {
      setErro('Falha de conexão ao trocar de Loja.');
    } finally {
      setTrocandoId(null);
    }
  }

  async function criarNovaLoja(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setMensagemSucesso(null);
    setCriando(true);
    try {
      const res = await fetch('/api/lojas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome: nome.trim(),
          slug: slug.trim().toLowerCase(),
          whatsapp: whatsapp.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErro(json.erro || 'Não foi possível criar a Loja.');
        return;
      }

      const nova: LojaCardItem = {
        id: json.loja.id,
        nome: json.loja.nome,
        slug: json.loja.slug,
        endereco: `${json.loja.slug}.provotica.com.br`,
        urlLoja: `https://${json.loja.slug}.provotica.com.br`,
        atual: false,
        noAr: true,
        statusRotulo: 'No ar',
        totalArmacoes: 0,
        saldoCreditos: json.creditosBoasVindas ?? 10,
      };
      setLojas((prev) => [...prev, nova]);
      setNome('');
      setSlug('');
      setMostrarFormulario(false);
      setMensagemSucesso(
        `Loja "${nova.nome}" criada com ${nova.saldoCreditos} créditos de boas-vindas.`,
      );
      router.refresh();
    } catch {
      setErro('Falha de conexão ao criar a Loja.');
    } finally {
      setCriando(false);
    }
  }

  return (
    <div className="pn-pagina">
      <header className="pn-linha pn-espalhar">
        <div>
          <h1>Minhas lojas</h1>
          <p className="text-muted">Gerencie várias lojas com uma cobrança única.</p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setMostrarFormulario((v) => !v);
            setErro(null);
          }}
        >
          Adicionar loja
        </button>
      </header>

      {mensagemSucesso && (
        <div role="status" className="card lj-ok">
          {mensagemSucesso}
        </div>
      )}

      {erro && (
        <div role="alert" className="card lj-erro">
          {erro}
        </div>
      )}

      {mostrarFormulario && (
        <section className="card pn-pilha" aria-label="Criar nova Loja">
          <h2>Criar nova loja</h2>
          <p className="text-muted">
            A nova Loja nasce com catálogo, endereço e saldo próprios, além de 10 créditos de boas-vindas.
          </p>
          <form onSubmit={criarNovaLoja} className="lj-form">
            <div className="lj-campo">
              <label htmlFor="nova-loja-nome">Nome da loja</label>
              <input
                id="nova-loja-nome"
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex.: Ótica Jardins"
              />
            </div>

            <div className="lj-campo">
              <label htmlFor="nova-loja-slug">Endereço da loja</label>
              <div className="lj-slug-grupo">
                <input
                  id="nova-loja-slug"
                  type="text"
                  required
                  minLength={3}
                  maxLength={40}
                  value={slug}
                  onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                  placeholder="otica-jardins"
                />
                <span className="lj-slug-sufixo">.provotica.com.br</span>
              </div>
            </div>

            <div className="lj-campo">
              <label htmlFor="nova-loja-whatsapp">WhatsApp da loja</label>
              <input
                id="nova-loja-whatsapp"
                type="tel"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="11999998888"
              />
            </div>

            <div className="pn-linha">
              <button type="submit" className="btn btn-primary" disabled={criando}>
                {criando ? 'Criando loja...' : 'Criar loja com 10 créditos'}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setMostrarFormulario(false)}
              >
                Cancelar
              </button>
            </div>
          </form>
        </section>
      )}

      <div className="pn-grade pn-grade-dupla">
        {lojas.map((loja) => (
          <article
            key={loja.id}
            className={`card pn-pilha${loja.atual ? ' lj-card-atual' : ''}`}
          >
            <div className="pn-linha pn-espalhar">
              {loja.atual ? (
                <span className="pn-selo lj-selo-lima">Loja atual</span>
              ) : (
                <span className="pn-selo">Outra loja</span>
              )}
              <span className={`pn-selo${loja.noAr ? ' pn-selo-ok' : ' pn-selo-alerta'}`}>
                {loja.statusRotulo}
              </span>
            </div>

            <div>
              <h2>{loja.nome}</h2>
              <p className="text-muted">{loja.endereco}</p>
            </div>

            <div className="lj-stats">
              <div className="lj-stat">
                <strong>{loja.totalArmacoes}</strong>
                <span>armações</span>
              </div>
              <div className="lj-stat">
                <strong>{loja.saldoCreditos}</strong>
                <span>créditos</span>
              </div>
            </div>

            <div className="pn-linha">
              <button
                type="button"
                className="btn btn-primary"
                disabled={trocandoId === loja.id}
                onClick={() => abrirPainelDaLoja(loja.id)}
              >
                {trocandoId === loja.id ? 'Abrindo...' : 'Abrir painel'}
              </button>
              <a
                href={loja.urlLoja}
                target="_blank"
                rel="noreferrer"
                className="btn btn-secondary"
              >
                Ver loja
              </a>
            </div>
          </article>
        ))}

        <article className="card pn-pilha lj-card-adicionar">
          <h2>Adicionar outra loja</h2>
          <p className="text-muted">
            Cada loja tem catálogo, endereço e créditos próprios. Ganha 10 créditos de boas-vindas.
          </p>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setMostrarFormulario(true);
              setErro(null);
            }}
          >
            Criar nova loja
          </button>
        </article>
      </div>

      <section className="card pn-destaque lj-banner" aria-label="Cobrança consolidada multi-loja">
        <div className="lj-banner-texto">
          <h2>Mais lojas, menos por loja</h2>
          <p>
            A partir de 2 lojas você ganha 10% de desconto em todas, e a cobrança continua única.
          </p>
          {cobranca.descontoAplicado && (
            <p>
              <strong>
                Desconto ativo ({cobranca.percentualDesconto}% off em {cobranca.lojasAtivas} lojas):{' '}
                {formatarReais(cobranca.totalCentavos)}
                {cobranca.planoId === 'vitrine_anual' ? '/ano' : '/mês'}
              </strong>{' '}
              (economia de {formatarReais(cobranca.economiaCentavos)}).
            </p>
          )}
        </div>

        <div className="lj-banner-valores">
          <div className="lj-banner-linha">
            <span>2 lojas, por mês</span>
            <strong>{formatarReais(cobranca.simulacaoDuasLojasMensalCentavos)}</strong>
          </div>
          <div className="lj-banner-linha">
            <span>2 lojas, por ano</span>
            <strong>{formatarReais(cobranca.simulacaoDuasLojasAnualCentavos)}</strong>
          </div>
        </div>

        <Link href="/painel/plano-e-cobranca" className="btn pn-btn-lima">
          Ver plano
        </Link>
      </section>
    </div>
  );
}
