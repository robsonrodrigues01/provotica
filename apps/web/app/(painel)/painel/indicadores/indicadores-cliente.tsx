'use client';

import React, { useState, useEffect, useTransition } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { GraficoEvolucao } from './grafico';
import { BotaoCopiarUrl } from '../botao-copiar-url';
import type { Indicadores, DiasIndicadores } from '@/app/api/indicadores/obter-indicadores';

interface IndicadoresClienteProps {
  dadosIniciais: Indicadores;
  slugLoja: string;
  planoId: string;
  nomePlano: string;
  limiteArmacoes: number | null;
}

const OPCOES_DIAS: DiasIndicadores[] = [7, 30, 90];

export function IndicadoresCliente({
  dadosIniciais,
  slugLoja,
  planoId,
  nomePlano,
  limiteArmacoes,
}: IndicadoresClienteProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [dias, setDias] = useState<DiasIndicadores>(dadosIniciais.dias);
  const [indicadores, setIndicadores] = useState<Indicadores>(dadosIniciais);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Sincroniza estado com query params caso a URL seja acessada diretamente com ?dias=
  useEffect(() => {
    const p = searchParams.get('dias');
    if (p === '7' || p === '30' || p === '90') {
      const val = Number(p) as DiasIndicadores;
      if (val !== dias) {
        mudarPeriodo(val);
      }
    }
  }, [searchParams]);

  const mudarPeriodo = async (novoDias: DiasIndicadores) => {
    setDias(novoDias);
    setCarregando(true);
    setErro(null);

    // Atualiza a URL mantendo histórico limpo
    startTransition(() => {
      router.push(`/painel/indicadores?dias=${novoDias}`, { scroll: false });
    });

    try {
      const res = await fetch(`/api/indicadores?dias=${novoDias}`, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) {
        throw new Error(`Falha ao obter indicadores (${res.status})`);
      }
      const data: Indicadores = await res.json();
      setIndicadores(data);
    } catch (err: any) {
      setErro('Não foi possível carregar os indicadores para este período. Tente novamente.');
    } finally {
      setCarregando(false);
    }
  };

  const totais = indicadores.totais;
  const ehLojaNovaSemEventos =
    totais.visitas === 0 &&
    totais.modelosVistos === 0 &&
    totais.provasCamera === 0 &&
    totais.provasFoto === 0 &&
    totais.cliquesQueroEste === 0;

  const taxaConversaoFormatada = (totais.conversao * 100).toFixed(1).replace('.', ',') + '%';

  // Informações de uso do plano
  const produtosCadastrados = indicadores.uso.produtos;
  const percentualPlano =
    limiteArmacoes && limiteArmacoes > 0
      ? Math.min(100, Math.round((produtosCadastrados / limiteArmacoes) * 100))
      : 100;

  return (
    <div
      style={{
        maxWidth: 1040,
        margin: '0 auto',
        display: 'flex',
        flexDirection: 'column',
        gap: 24,
        boxSizing: 'border-box',
        width: '100%',
      }}
    >
      {/* Cabeçalho com Título e Seletor de Período */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        <div>
          <h1
            style={{
              fontFamily: 'Outfit, sans-serif',
              fontSize: '1.75rem',
              fontWeight: 700,
              letterSpacing: '-0.025em',
              margin: '0 0 6px 0',
              color: 'var(--text)',
            }}
          >
            Indicadores da ótica
          </h1>
          <p
            style={{
              margin: 0,
              fontSize: '0.9375rem',
              color: 'var(--muted)',
            }}
          >
            Acompanhe a exploração do seu catálogo, provador virtual e interesse dos clientes.
          </p>
        </div>

        {/* Seletor de período (botões segmentados acessíveis) */}
        <div
          role="group"
          aria-label="Selecionar período dos indicadores"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            backgroundColor: 'var(--surface-subtle)',
            borderRadius: 'var(--radius-control)',
            padding: 3,
            gap: 2,
            border: '1px solid var(--border)',
          }}
        >
          {OPCOES_DIAS.map((d) => {
            const selecionado = dias === d;
            return (
              <button
                key={d}
                type="button"
                aria-pressed={selecionado}
                onClick={() => mudarPeriodo(d)}
                style={{
                  minHeight: 36,
                  padding: '6px 14px',
                  fontSize: '0.875rem',
                  fontWeight: selecionado ? 700 : 500,
                  color: selecionado ? 'var(--on-action)' : 'var(--text)',
                  backgroundColor: selecionado ? 'var(--action)' : 'transparent',
                  border: 'none',
                  borderRadius: 10,
                  cursor: 'pointer',
                  transition: 'all var(--duration-micro, 120ms) ease',
                }}
              >
                {d} dias
              </button>
            );
          })}
        </div>
      </div>

      {/* Mensagem de Carregamento ou Erro */}
      {carregando && (
        <div
          role="status"
          aria-live="polite"
          style={{
            padding: '12px 16px',
            backgroundColor: 'var(--surface-subtle)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-control)',
            fontSize: '0.875rem',
            color: 'var(--text)',
            textAlign: 'center',
          }}
        >
          Carregando indicadores do período...
        </div>
      )}

      {erro && (
        <div
          role="alert"
          style={{
            padding: '14px 18px',
            backgroundColor: '#FEF2F2',
            border: '1px solid #FCA5A5',
            borderRadius: 'var(--radius-control)',
            fontSize: '0.875rem',
            color: '#991B1B',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <span>{erro}</span>
          <button
            type="button"
            onClick={() => mudarPeriodo(dias)}
            style={{
              padding: '6px 12px',
              fontSize: '0.8125rem',
              fontWeight: 600,
              backgroundColor: '#991B1B',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: 'var(--radius-control)',
              cursor: 'pointer',
            }}
          >
            Tentar novamente
          </button>
        </div>
      )}

      {/* Estado Vazio (Loja nova sem eventos) */}
      {ehLojaNovaSemEventos && !carregando && (
        <section
          aria-label="Aviso de catálogo sem visitas"
          style={{
            backgroundColor: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-panel, 20px)',
            padding: '24px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
            boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <h2
              style={{
                fontFamily: 'Outfit, sans-serif',
                fontSize: '1.25rem',
                fontWeight: 700,
                margin: 0,
                color: 'var(--text)',
              }}
            >
              Seu catálogo ainda está aguardando as primeiras visitas
            </h2>
            <p
              style={{
                margin: 0,
                fontSize: '0.9375rem',
                color: 'var(--muted)',
                lineHeight: 1.5,
              }}
            >
              Assim que os clientes começarem a abrir o seu endereço, explorar armações e usar o provador virtual, os números, gráficos e o ranking aparecerão aqui. Compartilhe o link da sua ótica para começar.
            </p>
          </div>

          <div>
            <BotaoCopiarUrl slug={slugLoja} />
          </div>
        </section>
      )}

      {/* Cartões de KPI */}
      <section aria-label="Métricas do catálogo no período">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: 12,
          }}
        >
          {/* Card 1: Visitas ao catálogo */}
          <article
            style={{
              backgroundColor: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-control)',
              padding: '16px 18px',
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            <span style={{ fontSize: '0.8125rem', color: 'var(--muted)', fontWeight: 500 }}>
              Visitas ao catálogo
            </span>
            <span
              style={{
                fontFamily: 'Outfit, sans-serif',
                fontSize: '1.875rem',
                fontWeight: 700,
                color: 'var(--text)',
                lineHeight: 1.15,
              }}
            >
              {totais.visitas.toLocaleString('pt-BR')}
            </span>
            <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
              Aberturas da página da loja
            </span>
          </article>

          {/* Card 2: Modelos vistos */}
          <article
            style={{
              backgroundColor: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-control)',
              padding: '16px 18px',
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            <span style={{ fontSize: '0.8125rem', color: 'var(--muted)', fontWeight: 500 }}>
              Modelos vistos
            </span>
            <span
              style={{
                fontFamily: 'Outfit, sans-serif',
                fontSize: '1.875rem',
                fontWeight: 700,
                color: 'var(--text)',
                lineHeight: 1.15,
              }}
            >
              {totais.modelosVistos.toLocaleString('pt-BR')}
            </span>
            <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
              Visualizações de produtos
            </span>
          </article>

          {/* Card 3: Provas ao vivo */}
          <article
            style={{
              backgroundColor: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-control)',
              padding: '16px 18px',
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            <span style={{ fontSize: '0.8125rem', color: 'var(--muted)', fontWeight: 500 }}>
              Provas ao vivo
            </span>
            <span
              style={{
                fontFamily: 'Outfit, sans-serif',
                fontSize: '1.875rem',
                fontWeight: 700,
                color: 'var(--text)',
                lineHeight: 1.15,
              }}
            >
              {totais.provasCamera.toLocaleString('pt-BR')}
            </span>
            <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
              Uso do provador com câmera
            </span>
          </article>

          {/* Card 4: Provas por foto */}
          <article
            style={{
              backgroundColor: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-control)',
              padding: '16px 18px',
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            <span style={{ fontSize: '0.8125rem', color: 'var(--muted)', fontWeight: 500 }}>
              Provas por foto
            </span>
            <span
              style={{
                fontFamily: 'Outfit, sans-serif',
                fontSize: '1.875rem',
                fontWeight: 700,
                color: 'var(--text)',
                lineHeight: 1.15,
              }}
            >
              {totais.provasFoto.toLocaleString('pt-BR')}
            </span>
            <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
              Envios de foto para provar
            </span>
          </article>

          {/* Card 5: Cliques em Quero este */}
          <article
            style={{
              backgroundColor: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-control)',
              padding: '16px 18px',
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            <span style={{ fontSize: '0.8125rem', color: 'var(--muted)', fontWeight: 500 }}>
              Cliques em "Quero este"
            </span>
            <span
              style={{
                fontFamily: 'Outfit, sans-serif',
                fontSize: '1.875rem',
                fontWeight: 700,
                color: 'var(--text)',
                lineHeight: 1.15,
              }}
            >
              {totais.cliquesQueroEste.toLocaleString('pt-BR')}
            </span>
            <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
              Contatos diretos iniciados
            </span>
          </article>

          {/* Card 6: Taxa de conversão */}
          <article
            style={{
              backgroundColor: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-control)',
              padding: '16px 18px',
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            <span style={{ fontSize: '0.8125rem', color: 'var(--muted)', fontWeight: 500 }}>
              Taxa de conversão
            </span>
            <span
              style={{
                fontFamily: 'Outfit, sans-serif',
                fontSize: '1.875rem',
                fontWeight: 700,
                color: 'var(--text)',
                lineHeight: 1.15,
              }}
            >
              {taxaConversaoFormatada}
            </span>
            <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
              cliques por visita
            </span>
          </article>

          {/* Card 7: Favoritos */}
          <article
            style={{
              backgroundColor: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-control)',
              padding: '16px 18px',
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            <span style={{ fontSize: '0.8125rem', color: 'var(--muted)', fontWeight: 500 }}>
              Favoritos
            </span>
            <span
              style={{
                fontFamily: 'Outfit, sans-serif',
                fontSize: '1.875rem',
                fontWeight: 700,
                color: 'var(--text)',
                lineHeight: 1.15,
              }}
            >
              {totais.favoritos.toLocaleString('pt-BR')}
            </span>
            <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
              Armações salvas por clientes
            </span>
          </article>

          {/* Card 8: Compartilhamentos */}
          <article
            style={{
              backgroundColor: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-control)',
              padding: '16px 18px',
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            <span style={{ fontSize: '0.8125rem', color: 'var(--muted)', fontWeight: 500 }}>
              Compartilhamentos
            </span>
            <span
              style={{
                fontFamily: 'Outfit, sans-serif',
                fontSize: '1.875rem',
                fontWeight: 700,
                color: 'var(--text)',
                lineHeight: 1.15,
              }}
            >
              {totais.compartilhamentos.toLocaleString('pt-BR')}
            </span>
            <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
              Links compartilhados
            </span>
          </article>
        </div>
      </section>

      {/* Gráfico de Linhas: Visitas e Cliques por dia */}
      <section
        style={{
          backgroundColor: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-panel, 20px)',
          padding: '20px 24px',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        <div>
          <h2
            style={{
              fontFamily: 'Outfit, sans-serif',
              fontSize: '1.1875rem',
              fontWeight: 700,
              margin: '0 0 4px 0',
              color: 'var(--text)',
            }}
          >
            Evolução de visitas e cliques
          </h2>
          <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--muted)' }}>
            Comparativo diário de público acessando o catálogo e demonstrando intenção de compra.
          </p>
        </div>

        <GraficoEvolucao serie={indicadores.serie} />
      </section>

      {/* Ranking de Modelos */}
      <section
        style={{
          backgroundColor: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-panel, 20px)',
          padding: '20px 24px',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        <div>
          <h2
            style={{
              fontFamily: 'Outfit, sans-serif',
              fontSize: '1.1875rem',
              fontWeight: 700,
              margin: '0 0 4px 0',
              color: 'var(--text)',
            }}
          >
            Ranking de modelos mais explorados
          </h2>
          <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--muted)' }}>
            Ordenado por interesse comercial: cliques no WhatsApp, provas no provador e visualizações.
          </p>
        </div>

        {indicadores.ranking.length === 0 ? (
          <div
            style={{
              padding: '24px 16px',
              textAlign: 'center',
              color: 'var(--muted)',
              fontSize: '0.875rem',
            }}
          >
            Nenhum modelo teve interações no período selecionado.
          </div>
        ) : (
          <div style={{ width: '100%', overflowX: 'hidden' }}>
            {/* Tabela para telas médias e grandes */}
            <table
              className="tabela-desktop"
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                textAlign: 'left',
                fontSize: '0.875rem',
              }}
            >
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)' }}>
                  <th style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--muted)' }}>
                    Modelo
                  </th>
                  <th style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--muted)', textAlign: 'right' }}>
                    Vistas
                  </th>
                  <th style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--muted)', textAlign: 'right' }}>
                    Provas
                  </th>
                  <th style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--muted)', textAlign: 'right' }}>
                    Cliques
                  </th>
                </tr>
              </thead>
              <tbody>
                {indicadores.ranking.map((item, idx) => (
                  <tr
                    key={item.produtoId}
                    style={{
                      borderBottom: idx === indicadores.ranking.length - 1 ? 'none' : '1px solid var(--border)',
                    }}
                  >
                    <td style={{ padding: '12px', color: 'var(--text)', fontWeight: 600 }}>
                      {item.nome}
                    </td>
                    <td style={{ padding: '12px', color: 'var(--muted)', textAlign: 'right' }}>
                      {item.vistas.toLocaleString('pt-BR')}
                    </td>
                    <td style={{ padding: '12px', color: 'var(--muted)', textAlign: 'right' }}>
                      {item.provas.toLocaleString('pt-BR')}
                    </td>
                    <td style={{ padding: '12px', color: 'var(--text)', fontWeight: 700, textAlign: 'right' }}>
                      {item.cliques.toLocaleString('pt-BR')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Lista empilhada para celular (390px sem rolagem horizontal) */}
            <div
              className="lista-mobile"
              style={{
                display: 'none',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              {indicadores.ranking.map((item) => (
                <div
                  key={`mobile-${item.produtoId}`}
                  style={{
                    backgroundColor: 'var(--surface-subtle)',
                    borderRadius: 'var(--radius-control)',
                    padding: '12px 14px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <span style={{ fontWeight: 700, color: 'var(--text)', fontSize: '0.9375rem' }}>
                    {item.nome}
                  </span>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontSize: '0.8125rem',
                      color: 'var(--muted)',
                      flexWrap: 'wrap',
                      gap: 8,
                    }}
                  >
                    <span>Vistas: <strong style={{ color: 'var(--text)' }}>{item.vistas}</strong></span>
                    <span>Provas: <strong style={{ color: 'var(--text)' }}>{item.provas}</strong></span>
                    <span>Cliques: <strong style={{ color: 'var(--action)' }}>{item.cliques}</strong></span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Grid com Blocos: Armações sem visita & O que os visitantes procuraram */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
          gap: 20,
        }}
      >
        {/* Bloco: Armações sem nenhuma visita */}
        <section
          style={{
            backgroundColor: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-panel, 20px)',
            padding: '20px 24px',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <div>
            <h2
              style={{
                fontFamily: 'Outfit, sans-serif',
                fontSize: '1.125rem',
                fontWeight: 700,
                margin: '0 0 4px 0',
                color: 'var(--text)',
              }}
            >
              Armações sem nenhuma visita
            </h2>
            <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--muted)' }}>
              Modelos que ainda não foram visualizados pelos visitantes neste período.
            </p>
          </div>

          {indicadores.semVisita.length === 0 ? (
            <div
              style={{
                padding: '20px 12px',
                textAlign: 'center',
                color: 'var(--muted)',
                fontSize: '0.875rem',
                backgroundColor: 'var(--surface-subtle)',
                borderRadius: 'var(--radius-control)',
              }}
            >
              Todas as suas armações cadastradas receberam visitas no período.
            </div>
          ) : (
            <ul
              style={{
                listStyle: 'none',
                padding: 0,
                margin: 0,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                maxHeight: 280,
                overflowY: 'auto',
              }}
            >
              {indicadores.semVisita.map((item) => (
                <li
                  key={item.produtoId}
                  style={{
                    padding: '8px 12px',
                    backgroundColor: 'var(--surface-subtle)',
                    borderRadius: 'var(--radius-control)',
                    fontSize: '0.875rem',
                    color: 'var(--text)',
                    fontWeight: 500,
                  }}
                >
                  {item.nome}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Bloco: O que os visitantes procuraram e você não tem */}
        <section
          style={{
            backgroundColor: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-panel, 20px)',
            padding: '20px 24px',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <div>
            <h2
              style={{
                fontFamily: 'Outfit, sans-serif',
                fontSize: '1.125rem',
                fontWeight: 700,
                margin: '0 0 4px 0',
                color: 'var(--text)',
              }}
            >
              O que os visitantes procuraram e você não tem
            </h2>
            <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--muted)' }}>
              Termos digitados na busca do catálogo que não retornaram nenhuma armação.
            </p>
          </div>

          {indicadores.buscasSemResultado.length === 0 ? (
            <div
              style={{
                padding: '20px 12px',
                textAlign: 'center',
                color: 'var(--muted)',
                fontSize: '0.875rem',
                backgroundColor: 'var(--surface-subtle)',
                borderRadius: 'var(--radius-control)',
              }}
            >
              Nenhuma busca sem resultado registrada no período.
            </div>
          ) : (
            <ul
              style={{
                listStyle: 'none',
                padding: 0,
                margin: 0,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                maxHeight: 280,
                overflowY: 'auto',
              }}
            >
              {indicadores.buscasSemResultado.map((item, idx) => (
                <li
                  key={`busca-${idx}`}
                  style={{
                    padding: '8px 12px',
                    backgroundColor: 'var(--surface-subtle)',
                    borderRadius: 'var(--radius-control)',
                    fontSize: '0.875rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                  }}
                >
                  <span style={{ color: 'var(--text)', fontWeight: 600 }}>
                    "{item.termo}"
                  </span>
                  <span style={{ color: 'var(--muted)', fontSize: '0.8125rem' }}>
                    {item.quantidade} {item.quantidade === 1 ? 'busca' : 'buscas'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Bloco: Uso do plano */}
      <section
        style={{
          backgroundColor: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-panel, 20px)',
          padding: '20px 24px',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        <div>
          <h2
            style={{
              fontFamily: 'Outfit, sans-serif',
              fontSize: '1.1875rem',
              fontWeight: 700,
              margin: '0 0 4px 0',
              color: 'var(--text)',
            }}
          >
            Uso do plano
          </h2>
          <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--muted)' }}>
            Acompanhe o limite de armações cadastradas no seu plano e seus créditos para o provador virtual.
          </p>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
          }}
        >
          {/* Armações cadastradas contra o limite */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 8,
                fontSize: '0.875rem',
              }}
            >
              <span style={{ color: 'var(--text)', fontWeight: 600 }}>
                {limiteArmacoes !== null ? (
                  <>
                    {produtosCadastrados} de {limiteArmacoes} armações cadastradas ({nomePlano})
                  </>
                ) : (
                  <>
                    {produtosCadastrados} armações cadastradas (Plano {nomePlano})
                  </>
                )}
              </span>

              {limiteArmacoes !== null && (
                <span style={{ color: 'var(--muted)', fontSize: '0.8125rem' }}>
                  {percentualPlano}% utilizado
                </span>
              )}
            </div>

            {/* Barra de progresso acessível */}
            <div
              role="progressbar"
              aria-valuenow={produtosCadastrados}
              aria-valuemin={0}
              aria-valuemax={limiteArmacoes !== null ? limiteArmacoes : Math.max(produtosCadastrados, 1)}
              aria-label="Armações cadastradas no plano"
              style={{
                width: '100%',
                height: 10,
                backgroundColor: 'var(--surface-subtle)',
                borderRadius: 9999,
                overflow: 'hidden',
                border: '1px solid var(--border)',
              }}
            >
              <div
                style={{
                  width: `${limiteArmacoes !== null ? percentualPlano : 100}%`,
                  height: '100%',
                  backgroundColor: limiteArmacoes !== null && percentualPlano >= 100 ? '#DC2626' : 'var(--action)',
                  borderRadius: 9999,
                  transition: 'width var(--duration-state, 200ms) ease',
                }}
              />
            </div>
          </div>

          {/* Saldo de Créditos e Link para Plano e Cobrança */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12,
              paddingTop: 12,
              borderTop: '1px solid var(--border)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
              <span style={{ fontSize: '0.875rem', color: 'var(--muted)' }}>
                Saldo de créditos para provador:
              </span>
              <strong style={{ fontSize: '1.125rem', color: 'var(--text)' }}>
                {indicadores.uso.saldoCreditos}
              </strong>
            </div>

            <Link
              href="/painel/plano-e-cobranca"
              style={{
                fontSize: '0.875rem',
                fontWeight: 600,
                color: 'var(--action)',
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
              }}
            >
              Gerenciar plano e recargas <span aria-hidden="true">&rarr;</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Rodapé com Aviso de Privacidade */}
      <footer
        style={{
          marginTop: 8,
          padding: '16px 8px',
          textAlign: 'center',
          fontSize: '0.8125rem',
          color: 'var(--muted)',
          borderTop: '1px solid var(--border)',
        }}
      >
        Os números são anônimos: não guardamos IP, rosto, vídeo nem dados pessoais de quem visita.
      </footer>

      {/* CSS responsivo para o ranking em mobile 390px */}
      <style jsx>{`
        @media (max-width: 640px) {
          .tabela-desktop {
            display: none !important;
          }
          .lista-mobile {
            display: flex !important;
          }
        }
      `}</style>
    </div>
  );
}
