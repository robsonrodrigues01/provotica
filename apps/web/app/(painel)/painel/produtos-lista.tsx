'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { formatarReais } from '@provotica/shared';

export interface ProdutoItem {
  id: string;
  marca: string;
  nome: string;
  precoCentavos: number | null;
  urlFotoFrente: string | null;
  temGlb: boolean;
}

export function ProdutosLista({ produtosIniciais }: { produtosIniciais: ProdutoItem[] }) {
  const router = useRouter();
  const [produtos, setProdutos] = useState<ProdutoItem[]>(produtosIniciais);
  const [removendoId, setRemovendoId] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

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
      router.refresh();
    } catch (err: any) {
      setErro(err?.message || 'Erro ao remover produto');
    } finally {
      setRemovendoId(null);
    }
  }

  return (
    <section className="card pn-pilha" aria-labelledby="armacoes-inicio">
      <div className="pn-linha pn-espalhar">
        <h2 id="armacoes-inicio">Armações</h2>
        <Link href="/painel/armacoes" className="btn btn-secondary">Ver todas</Link>
      </div>
      {erro && <div className="alert-error" role="alert">{erro}</div>}
      {produtos.length === 0 ? (
        <p className="text-muted">Nenhuma armação publicada. Use o cadastro guiado para começar.</p>
      ) : (
        <div className="pn-tabela-rolar" role="region" tabIndex={0} aria-label="Armações publicadas">
          <table className="pn-tabela">
            <thead><tr><th scope="col">Armação</th><th scope="col">Preço</th><th scope="col">3D</th><th scope="col">Situação</th><th scope="col">Ações</th></tr></thead>
            <tbody>{produtos.map((p) => (
              <tr key={p.id}>
                <td>
                  <div className="pn-linha">
                    {p.urlFotoFrente && <img className="pn-miniatura" src={p.urlFotoFrente} alt="" width={64} height={44} loading="lazy" />}
                    <strong>{[p.marca, p.nome].filter(Boolean).join(' ') || 'Armação sem nome'}</strong>
                  </div>
                </td>
                <td>{p.precoCentavos == null ? 'Sem preço' : formatarReais(p.precoCentavos, true)}</td>
                <td><span className={`pn-selo${p.temGlb ? ' pn-selo-ok' : ''}`}>{p.temGlb ? 'Pronto' : 'Sem 3D'}</span></td>
                <td>Publicada</td>
                <td>
                  <div className="pn-linha">
                    <Link href={`/painel/produtos/${p.id}/editar`} className="btn btn-secondary">Editar</Link>
                    <button
                      type="button"
                      onClick={() => handleRemover(p.id, p.nome)}
                      disabled={removendoId === p.id}
                      className="btn btn-secondary btn-cancelar"
                    >
                      {removendoId === p.id ? 'Removendo...' : 'Remover'}
                    </button>
                  </div>
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}
