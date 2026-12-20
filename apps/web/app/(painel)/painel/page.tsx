import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { exigirSessao } from '@/lib/sessao';
import { resolverLojaAtivaDoUsuario } from '@/lib/loja-da-sessao';
import { indicadoresDaLoja, listarProdutos, listarCadastros } from '@provotica/db';
import { primeirosPassos, urlCatalogo } from '@provotica/shared';
import { obterAcessoDaLoja } from '@/lib/billing';
import { gerar3dHabilitado } from '@/lib/gerar-3d';
import { PrimeirosPassos } from './primeiros-passos';
import { PLANOS } from '@provotica/billing';
import { obterArmazenamento, formatarProdutoResumo } from '@/lib/produtos-api';
import { ProdutosLista } from './produtos-lista';
import './painel-paginas.css';

export default async function PainelPage() {
  const sessao = await exigirSessao();
  const loja = await resolverLojaAtivaDoUsuario(sessao.usuario.id);
  if (!loja) redirect('/cadastro');

  const [produtos, cadastros, { acesso }, indicadores] = await Promise.all([
    listarProdutos(loja.id),
    listarCadastros(loja.id),
    obterAcessoDaLoja(loja.id),
    indicadoresDaLoja(loja.id, 7),
  ]);
  const plano = PLANOS[loja.plano ?? 'vitrine'] ?? PLANOS.vitrine;
  const gerar3d = gerar3dHabilitado();
  const passos = primeirosPassos({ planoAtivo: acesso === 'liberado', gerar3d, cadastros });
  const com3d = produtos.filter((produto) => produto.temGlb).length;
  const { provasCamera, provasFoto, cliquesQueroEste } = indicadores.totais;
  const catalogo = urlCatalogo(loja.slug);
  const armazenamento = obterArmazenamento();

  const numeros = [
    ...(gerar3d ? [{ rotulo: 'Saldo de créditos de 3D', valor: indicadores.uso.saldoCreditos, detalhe: '1 crédito por armação' }] : []),
    { rotulo: 'Armações na loja', valor: produtos.length, detalhe: gerar3d ? `${com3d} com 3D, ${produtos.length - com3d} sem 3D` : null },
    { rotulo: 'Provas virtuais', valor: provasCamera + provasFoto, detalhe: 'Últimos 7 dias' },
    { rotulo: 'Cliques no WhatsApp', valor: cliquesQueroEste, detalhe: 'Últimos 7 dias' },
  ];

  return (
    <div className="pn-pagina">
      <header className="pn-linha pn-espalhar">
        <div>
          <h1>Olá, {loja.nome}</h1>
          <p className="text-muted">Veja como está sua loja hoje.</p>
        </div>
        <div className="pn-linha">
          <a href={catalogo} target="_blank" rel="noreferrer" className="btn btn-secondary">Ver minha loja</a>
          <Link href="/painel/armacoes" className="btn btn-primary">Cadastrar armação</Link>
        </div>
      </header>

      <dl className="pn-grade pn-grade-numeros">
        {numeros.map(({ rotulo, valor, detalhe }) => (
          <div key={rotulo} className="card pn-numero">
            <dt>{rotulo}</dt>
            <dd>{valor.toLocaleString('pt-BR')}</dd>
            {detalhe && <small>{detalhe}</small>}
          </div>
        ))}
      </dl>

      <div className={passos.completo ? undefined : 'pn-grade pn-grade-dupla'}>
        {!passos.completo && <PrimeirosPassos resultado={passos} />}
        <div className={passos.completo ? 'pn-grade pn-grade-dupla' : 'pn-pilha'}>
          {gerar3d && (
            <section className="card pn-destaque pn-pilha">
              <h2>Créditos de 3D</h2>
              <p>Cada armação gerada em 3D usa 1 crédito.</p>
              <Link href="/painel/creditos" className="btn pn-btn-lima">Ver créditos</Link>
            </section>
          )}
          <section className="card pn-pilha">
            <h2>Plano {plano.nome}</h2>
            <p className="text-muted">Armações ilimitadas e provador virtual incluído.</p>
            <Link href="/painel/plano-e-cobranca" className="btn btn-primary">Ver plano e cobrança</Link>
          </section>
        </div>
      </div>

      <ProdutosLista produtosIniciais={produtos.map((produto) => {
        const { id, marca, nome, precoCentavos, urlFotoFrente, temGlb } = formatarProdutoResumo(produto, armazenamento);
        return { id, marca, nome, precoCentavos, urlFotoFrente, temGlb };
      })} />
    </div>
  );
}
