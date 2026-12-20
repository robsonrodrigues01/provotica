import React, { cache } from 'react';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { obterProdutoPublicoPorSlug } from '@provotica/db';
import {
  rotuloPreco,
  urlProduto,
  TIPOS_PRODUTO,
  larguraDaFrenteMm,
} from '@provotica/shared';
import { criarArmazenamento } from '@provotica/storage';
import { BotaoFavorito } from '../../../components/botao-favorito';
import { BotaoCompartilhar } from '../../../components/botao-compartilhar';
import { PrecoProduto } from '../../../components/preco-produto';
import { Visualizador3D } from './visualizador-3d';
import { Galeria, type ItemFotoGaleria } from './galeria';
import { BotaoQueroEste } from './botao-quero-este';
import { VerEmVoce } from './ver-em-voce';
import { whatsappDaLoja } from '@/lib/loja-demo';
import { prefixoDoCatalogo } from '@/lib/catalogo-endereco';
import { carregarCatalogo, verificarDisponibilidadeLoja } from '@/lib/catalogo-publico';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ slug: string; id: string }> | { slug: string; id: string };
}

const carregarDadosProduto = cache(async (slug: string, id: string) => {
  return await obterProdutoPublicoPorSlug(slug, id);
});

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const resolved = await params;
  const disp = await verificarDisponibilidadeLoja(resolved.slug);
  if (!disp.disponivel) {
    return {
      title: 'Loja indisponível',
      description: 'Esta loja está temporariamente indisponível.',
    };
  }

  const dados = await carregarDadosProduto(resolved.slug, resolved.id);

  if (!dados) {
    return {
      title: 'Produto não encontrado',
    };
  }

  const { loja, produto } = dados;
  const titulo = `${produto.marca} ${produto.nome} | ${loja.nome}`;
  const chamada = produto.glbChave ? 'Experimente em 3D e compre pelo WhatsApp.' : 'Fale com a loja pelo WhatsApp.';
  const descricao = produto.descricao
    ? produto.descricao.slice(0, 160)
    : `${produto.marca} ${produto.nome} na ${loja.nome}. ${chamada}`;

  const arm = criarArmazenamento();
  const urlFotoFrente = produto.fotoFrenteChave
    ? arm.urlPublica(produto.fotoFrenteChave)
    : undefined;

  return {
    title: titulo,
    description: descricao,
    openGraph: {
      title: titulo,
      description: descricao,
      images: urlFotoFrente ? [{ url: urlFotoFrente }] : [],
    },
  };
}

export default async function ProdutoPage({ params }: PageProps) {
  const resolved = await params;
  const disp = await verificarDisponibilidadeLoja(resolved.slug);
  if (!disp.disponivel) {
    return null;
  }

  const dados = await carregarDadosProduto(resolved.slug, resolved.id);

  if (!dados) {
    notFound();
  }

  const { loja, config, produto } = dados;
  const arm = criarArmazenamento();

  const urlFotoFrente = produto.fotoFrenteChave
    ? arm.urlPublica(produto.fotoFrenteChave)
    : '';
  const urlFotoLado = produto.fotoLadoChave
    ? arm.urlPublica(produto.fotoLadoChave)
    : null;
  const urlGlb = produto.glbChave ? arm.urlPublica(produto.glbChave) : null;
  const fotosExtras = (produto.fotosExtras || []).map((f) => ({
    chave: f.chave,
    ordem: f.ordem,
    url: arm.urlPublica(f.chave),
  }));

  // Monta lista de fotos para a galeria
  const fotosGaleria: ItemFotoGaleria[] = [];
  if (urlFotoFrente) {
    fotosGaleria.push({
      id: 'frente',
      url: urlFotoFrente,
      rotulo: 'Foto de frente',
    });
  }
  if (urlFotoLado) {
    fotosGaleria.push({
      id: 'lado',
      url: urlFotoLado,
      rotulo: 'Foto lateral',
    });
  }
  fotosExtras.forEach((foto, i) => {
    fotosGaleria.push({
      id: `extra-${foto.chave}-${i}`,
      url: foto.url,
      rotulo: `Foto adicional ${i + 1}`,
    });
  });

  const precoCalculado = rotuloPreco(produto, config);
  const linkProduto = urlProduto(loja.slug, produto.id);
  const inicioDaLoja = (await prefixoDoCatalogo(loja.slug)) || '/';

  // Calcula lista de armacoes que possuem modelo 3D GLB
  const catalogo = await carregarCatalogo(loja.slug);
  const armacoes = (catalogo?.produtos || [])
    .filter((p) => Boolean(p.glbChave && p.urlGlb))
    .map((p) => ({
      id: p.id,
      marca: p.marca,
      nome: p.nome,
      glbUrl: p.urlGlb!,
      fotoUrl: p.urlFotoFrente || undefined,
      larguraMm:
        larguraDaFrenteMm({ frenteMm: p.medidaFrenteMm, ponteMm: p.medidaPonteMm }) ?? undefined,
    }));
  const temGlb = Boolean(produto.glbChave && urlGlb);

  // Mapeamento de rotulos amigaveis
  const tipoEncontrado = TIPOS_PRODUTO.find((t) => t.id === produto.tipo);
  const rotuloTipo = tipoEncontrado ? tipoEncontrado.rotulo : produto.tipo;

  const rotulosPublico: Record<string, string> = {
    masculino: 'Masculino',
    feminino: 'Feminino',
    unissex: 'Unissex',
  };
  const rotuloPublico = produto.publico
    ? rotulosPublico[produto.publico.toLowerCase()] || produto.publico
    : null;

  const temEspecificacoes = Boolean(
    produto.corArmacao ||
      produto.corLente ||
      produto.material ||
      produto.tipo ||
      produto.publico ||
      produto.medidaFrenteMm !== null ||
      produto.medidaHasteMm !== null ||
      produto.medidaPonteMm !== null
  );

  return (
    <>
      <style>{`
        .prod-fav-pos {
          position: static !important;
          inset: auto !important;
          width: 44px !important;
          height: 44px !important;
        }
        .prod-acoes .btn-compartilhar {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          min-height: 44px;
          padding: 0 16px;
          border-radius: var(--radius-control, 12px);
          border: 1px solid var(--border, #D8DCE6);
          background-color: var(--surface, #FFFFFF);
          color: var(--text, #11131B);
          font-family: inherit;
          font-size: 0.9375rem;
          font-weight: 600;
          cursor: pointer;
          transition: border-color var(--duration-micro, 120ms) var(--ease, cubic-bezier(.2,.8,.2,1));
        }
        .prod-acoes .btn-compartilhar:hover {
          border-color: var(--control-border, #737A8C);
        }
        .prod-acoes .btn-compartilhar:focus-visible {
          outline: 3px solid var(--focus, var(--loja-cor, #002BFD));
          outline-offset: 2px;
        }
        .prod-acoes .prod-ver-em-voce {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          min-height: 44px;
          padding: 0 16px;
          border-radius: var(--radius-control, 12px);
          border: 1px solid var(--loja-cor, #002BFD);
          background-color: var(--loja-cor, #002BFD);
          color: var(--loja-cor-texto, #FAFAF6);
          font-family: inherit;
          font-size: 0.9375rem;
          font-weight: 700;
          cursor: pointer;
          transition: opacity var(--duration-micro, 120ms) var(--ease, cubic-bezier(.2,.8,.2,1)),
                      transform var(--duration-micro, 120ms) var(--ease, cubic-bezier(.2,.8,.2,1));
        }
        .prod-acoes .prod-ver-em-voce:hover {
          opacity: 0.92;
          transform: translateY(-1px);
        }
        .prod-acoes .prod-ver-em-voce:active {
          transform: scale(0.98);
        }
        .prod-acoes .prod-ver-em-voce:focus-visible {
          outline: 3px solid var(--focus, var(--loja-cor, #002BFD));
          outline-offset: 2px;
        }
      `}</style>

      <article className="prod">
        {/* Link para voltar ao catalogo */}
        <a href={inicioDaLoja} className="prod-voltar">
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polyline points="15 18 9 12 15 6" />
          </svg>
          <span>Voltar ao catálogo</span>
        </a>

        {/* Midia do produto: Visualizador 3D se houver GLB, ou Galeria de fotos */}
        <div className="prod-midia">
          {urlGlb ? (
            <>
              <Visualizador3D src={urlGlb} alt={produto.nome} />
              {fotosGaleria.length > 0 && (
                <Galeria
                  fotos={fotosGaleria}
                  altModelo={produto.nome}
                  produtoId={produto.id}
                />
              )}
            </>
          ) : (
            <Galeria
              fotos={fotosGaleria}
              altModelo={produto.nome}
              produtoId={produto.id}
            />
          )}
          {Boolean(precoCalculado.desconto && precoCalculado.desconto > 0) && (
            <span className="cat-selo cat-selo-desc">
              -{precoCalculado.desconto}%
            </span>
          )}
        </div>

        {/* Informacoes do modelo */}
        <div className="prod-info">
          <span className="prod-marca">{produto.marca}</span>
          <h1 className="prod-nome">{produto.nome}</h1>

          <PrecoProduto
            preco={precoCalculado}
            className="prod-preco"
            mostrarSeloDesconto={false}
          />

          {/* Botoes de acao: favorito e compartilhar */}
          <div className="prod-acoes">
            <div style={{ position: 'relative', display: 'inline-flex', width: 44, height: 44 }}>
              <BotaoFavorito
                slug={loja.slug}
                produtoId={produto.id}
                className="prod-fav-pos"
              />
            </div>
            <BotaoCompartilhar
              titulo={`${produto.marca} ${produto.nome} | ${loja.nome}`}
              texto={`Confira o modelo ${produto.marca} ${produto.nome} na ${loja.nome}`}
              url={linkProduto}
              produtoId={produto.id}
            />
            {temGlb && (
              <VerEmVoce
                armacoes={armacoes}
                armacaoInicialId={produto.id}
              />
            )}
          </div>

          {/* Descricao opcional */}
          {produto.descricao && (
            <div className="prod-descricao">{produto.descricao}</div>
          )}

          {/* Especificacoes tecnicas */}
          {temEspecificacoes && (
            <dl className="prod-specs">
              {produto.corArmacao && (
                <>
                  <dt>Cor da armação</dt>
                  <dd>{produto.corArmacao}</dd>
                </>
              )}
              {produto.corLente && (
                <>
                  <dt>Cor da lente</dt>
                  <dd>{produto.corLente}</dd>
                </>
              )}
              {produto.material && (
                <>
                  <dt>Material</dt>
                  <dd>{produto.material}</dd>
                </>
              )}
              {rotuloTipo && (
                <>
                  <dt>Tipo</dt>
                  <dd>{rotuloTipo}</dd>
                </>
              )}
              {rotuloPublico && (
                <>
                  <dt>Público</dt>
                  <dd>{rotuloPublico}</dd>
                </>
              )}
              {produto.medidaFrenteMm !== null && produto.medidaFrenteMm !== undefined && (
                <>
                  <dt>Frente</dt>
                  <dd>{produto.medidaFrenteMm} mm</dd>
                </>
              )}
              {produto.medidaHasteMm !== null && produto.medidaHasteMm !== undefined && (
                <>
                  <dt>Haste</dt>
                  <dd>{produto.medidaHasteMm} mm</dd>
                </>
              )}
              {produto.medidaPonteMm !== null && produto.medidaPonteMm !== undefined && (
                <>
                  <dt>Ponte</dt>
                  <dd>{produto.medidaPonteMm} mm</dd>
                </>
              )}
            </dl>
          )}
        </div>

        {/* Barra fixa inferior com botao Quero este */}
        <BotaoQueroEste
          whatsapp={whatsappDaLoja(loja.slug, loja.whatsapp)}
          nomeModelo={produto.nome}
          linkProduto={linkProduto}
          produtoId={produto.id}
          mensagemTemplate={config.mensagemQueroEste}
        />
      </article>
    </>
  );
}
