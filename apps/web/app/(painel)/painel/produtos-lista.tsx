'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { formatarReais } from '@provotica/shared';

export interface ProdutoItem {
  id: string;
  marca: string;
  nome: string;
  tipo: string | null;
  publico: string | null;
  precoCentavos: number | null;
  urlFotoFrente: string | null;
  temGlb: boolean;
  criadoEm?: Date | string;
}

interface ProdutosListaProps {
  produtosIniciais: ProdutoItem[];
  limite: number | null;
  contagemInicial?: number;
}

export function ProdutosLista({
  produtosIniciais,
  limite,
  contagemInicial,
}: ProdutosListaProps) {
  const router = useRouter();
  const [produtos, setProdutos] = useState<ProdutoItem[]>(produtosIniciais);
  const [total, setTotal] = useState<number>(contagemInicial ?? produtosIniciais.length);
  const [removendoId, setRemovendoId] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const limiteAtingido = limite !== null && total >= limite;
  const textoArmacoes =
    limite === null
      ? `${total} armações`
      : `${total} de ${limite} armações`;

  async function handleRemover(id: string, nomeProduto: string) {
    const confirmou = window.confirm(
      `Deseja realmente remover o modelo "${nomeProduto}"? Esta ação não pode ser desfeita.`
    );
    if (!confirmou) {
      return;
    }

    setRemovendoId(id);
    setErro(null);

    try {
      const res = await fetch(`/api/produtos/${id}`, {
        method: 'DELETE',
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.erro || 'Falha ao remover produto');
      }

      setProdutos((atuais) => atuais.filter((p) => p.id !== id));
      setTotal((t) => Math.max(0, t - 1));
      router.refresh();
    } catch (err: any) {
      setErro(err?.message || 'Erro ao remover produto');
    } finally {
      setRemovendoId(null);
    }
  }

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Barra de Acoes e Contagem */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: '1.35rem' }}>Armações e Óculos</h2>
          <p
            className="text-muted"
            style={{ margin: '4px 0 0 0', fontSize: '0.9375rem', fontWeight: 600 }}
          >
            {textoArmacoes}
          </p>
        </div>

        <div>
          {limiteAtingido ? (
            <div
              style={{
                display: 'inline-flex',
                flexDirection: 'column',
                alignItems: 'flex-end',
                gap: 6,
              }}
            >
              <button
                type="button"
                disabled
                className="btn btn-primary"
                style={{ opacity: 0.6, cursor: 'not-allowed' }}
                title="Limite do plano atingido"
              >
                Adicionar óculos
              </button>
              <span
                className="text-warning"
                style={{ fontSize: '0.875rem', fontWeight: 700 }}
              >
                Limite do plano atingido
              </span>
            </div>
          ) : (
            <Link href="/painel/produtos/novo" className="btn btn-primary">
              Adicionar óculos
            </Link>
          )}
        </div>
      </div>

      {erro && (
        <div className="alert-error" role="alert">
          {erro}
        </div>
      )}

      {/* Lista de Produtos ou Estado Vazio */}
      {produtos.length === 0 ? (
        <div
          className="card"
          style={{
            textAlign: 'center',
            padding: '48px 20px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: '50%',
              backgroundColor: 'var(--surface-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--muted)',
              fontSize: '1rem',
              fontWeight: 700,
            }}
          >
            [Óculos]
          </div>
          <h3 style={{ margin: 0 }}>Nenhum óculos cadastrado</h3>
          <p
            className="text-muted"
            style={{ margin: 0, maxWidth: 420, fontSize: '0.9375rem' }}
          >
            Adicione sua primeira armação para começar a montar o catálogo digital
            da sua ótica com fotos e visualização 3D.
          </p>
          {!limiteAtingido && (
            <div style={{ marginTop: 8 }}>
              <Link href="/painel/produtos/novo" className="btn btn-primary">
                Adicionar óculos
              </Link>
            </div>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {produtos.map((p) => (
            <div
              key={p.id}
              className="card"
              style={{
                padding: '16px 20px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 16,
                flexWrap: 'wrap',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 16,
                  minWidth: 0,
                  flex: 1,
                }}
              >
                {/* Miniatura da foto de frente */}
                <div
                  style={{
                    width: 72,
                    height: 72,
                    borderRadius: 'var(--radius-control)',
                    border: '1px solid var(--border)',
                    backgroundColor: 'var(--surface-subtle)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'hidden',
                    flexShrink: 0,
                  }}
                >
                  {p.urlFotoFrente ? (
                    <img
                      src={p.urlFotoFrente}
                      alt={p.nome}
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'contain',
                      }}
                    />
                  ) : (
                    <span
                      className="text-muted"
                      style={{ fontSize: '0.75rem', fontWeight: 600 }}
                    >
                      Sem foto
                    </span>
                  )}
                </div>

                {/* Detalhes: Marca, Modelo, Selo 3D e Preco */}
                <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span
                    className="text-muted"
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                    }}
                  >
                    {p.marca}
                  </span>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      flexWrap: 'wrap',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '1.1rem',
                        fontWeight: 700,
                        color: 'var(--text)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {p.nome}
                    </span>

                    {p.temGlb && <span className="badge-3d">3D</span>}
                  </div>

                  {p.precoCentavos !== null && p.precoCentavos !== undefined && (
                    <span
                      style={{
                        fontSize: '0.9375rem',
                        fontWeight: 700,
                        color: 'var(--action)',
                      }}
                    >
                      {formatarReais(p.precoCentavos, true)}
                    </span>
                  )}
                </div>
              </div>

              {/* Acoes: Editar e Remover */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  flexShrink: 0,
                }}
              >
                <Link
                  href={`/painel/produtos/${p.id}/editar`}
                  className="btn btn-secondary"
                  style={{
                    minHeight: 40,
                    padding: '8px 16px',
                    fontSize: '0.875rem',
                  }}
                >
                  Editar
                </Link>

                <button
                  type="button"
                  onClick={() => handleRemover(p.id, p.nome)}
                  disabled={removendoId === p.id}
                  className="btn btn-secondary text-error"
                  style={{
                    minHeight: 40,
                    padding: '8px 16px',
                    fontSize: '0.875rem',
                  }}
                >
                  {removendoId === p.id ? 'Removendo...' : 'Remover'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
