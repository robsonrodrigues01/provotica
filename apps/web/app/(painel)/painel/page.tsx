import React from 'react';
import Link from 'next/link';
import { obterSessao } from '@/lib/sessao';
import { lojaDoUsuario, contarProdutos, listarProdutos, listarCadastros } from '@provotica/db';
import { primeirosPassos, type ResultadoPrimeirosPassos } from '@provotica/shared';
import { obterAcessoDaLoja } from '@/lib/billing';
import { PrimeirosPassos } from './primeiros-passos';
import { limiteArmacoes } from '@provotica/billing';
import { obterArmazenamento, formatarProdutoResumo } from '@/lib/produtos-api';
import { ProdutosLista, ProdutoItem } from './produtos-lista';

export default async function PainelPage() {
  const sessao = await obterSessao();
  if (!sessao) {
    return null;
  }
  const loja = await lojaDoUsuario(sessao.usuario.id);

  let produtosFormatados: ProdutoItem[] = [];
  let limite: number | null = 20;
  let totalProdutos = 0;
  let passos: ResultadoPrimeirosPassos | null = null;

  if (loja) {
    const planoId = loja.plano || 'vitrine';
    limite = limiteArmacoes(planoId);

    const [total, lista, cadastros, { acesso }] = await Promise.all([
      contarProdutos(loja.id),
      listarProdutos(loja.id),
      listarCadastros(loja.id),
      obterAcessoDaLoja(loja.id),
    ]);
    totalProdutos = total;
    passos = primeirosPassos({ planoAtivo: acesso === 'liberado', cadastros });

    const armazenamento = obterArmazenamento();
    produtosFormatados = lista.map((p) => {
      const f = formatarProdutoResumo(p, armazenamento);
      return {
        id: f.id,
        marca: f.marca,
        nome: f.nome,
        tipo: f.tipo,
        publico: f.publico,
        precoCentavos: f.precoCentavos ?? (p as any).preco_centavos ?? null,
        urlFotoFrente: f.urlFotoFrente ?? null,
        temGlb: Boolean(f.temGlb ?? (p as any).tem_glb),
        criadoEm: f.criadoEm ?? (p as any).criado_em,
      };
    });
  }

  return (
    <div style={{ maxWidth: 1040, margin: '0 auto', width: '100%' }}>

      {!loja ? (
        <section className="card" style={{ textAlign: 'center', padding: '36px 20px' }}>
          <h2>Nenhuma ótica cadastrada</h2>
          <p className="text-muted" style={{ marginBottom: 24 }}>
            Esta conta ainda não possui uma ótica vinculada.
          </p>
          <Link href="/cadastro" className="btn btn-primary">
            Cadastrar Ótica
          </Link>
        </section>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 32 }}>
          {passos && !passos.completo ? <PrimeirosPassos resultado={passos} /> : null}
          {/* Card com Informacoes da Loja (mantido do original) */}
          <section className="card form-stack">
            <div>
              <span
                className="text-muted"
                style={{
                  fontSize: '0.8125rem',
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  fontWeight: 700,
                }}
              >
                Nome da Ótica
              </span>
              <h1 style={{ fontSize: '1.35rem', fontWeight: 700, margin: '4px 0 0 0' }}>
                {loja.nome}
              </h1>
            </div>

            <div>
              <span
                className="text-muted"
                style={{
                  fontSize: '0.8125rem',
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  fontWeight: 700,
                }}
              >
                Endereço do Catálogo
              </span>
              <div
                style={{
                  marginTop: 4,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <a
                  href={`http://${loja.slug}.localhost:3000`}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    fontWeight: 600,
                    fontSize: '1.05rem',
                    wordBreak: 'break-all',
                  }}
                >
                  http://{loja.slug}.localhost:3000
                </a>
                <Link
                  href="/painel/endereco"
                  className="text-muted"
                  style={{ fontSize: '0.875rem' }}
                >
                  Trocar endereço
                </Link>
              </div>
            </div>

            <div>
              <span
                className="text-muted"
                style={{
                  fontSize: '0.8125rem',
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  fontWeight: 700,
                }}
              >
                Plano Atual
              </span>
              <div style={{ fontSize: '1.05rem', fontWeight: 600, marginTop: 4 }}>
                Plano {loja.plano ? loja.plano.charAt(0).toUpperCase() + loja.plano.slice(1) : 'Essencial'}
              </div>
            </div>
          </section>

          {/* Secao de Produtos com Lista, Contagem e Botao Adicionar oculos */}
          <ProdutosLista
            produtosIniciais={produtosFormatados}
            limite={limite}
            contagemInicial={totalProdutos}
          />
        </div>
      )}
    </div>
  );
}
