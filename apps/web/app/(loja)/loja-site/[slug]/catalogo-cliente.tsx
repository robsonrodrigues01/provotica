'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import dynamic from 'next/dynamic';
import type { CatalogoPublicoComUrls } from '@/lib/catalogo-publico';
import { useFavoritos } from '@/lib/favoritos';
import {
  rotuloPreco,
  filtrarCatalogo,
  opcoesDeFiltro,
  filtrosParaQuery,
  queryParaFiltros,
  type FiltrosCatalogo,
} from '@/lib/catalogo-filtros';
import {
  filtrarArmacoesCom3D,
  processarModoEmVoce,
  revogarMiniaturas,
  ErroModoEmVoce,
  type ProgressoModoEmVoce,
} from '@/lib/modo-em-voce';
import { BotaoFavorito } from '../components/botao-favorito';
import { PrecoProduto } from '../components/preco-produto';
import { ehFotoTratada } from '@provotica/shared';
import { SeloTresD } from '../components/selo-3d';
import { registrarUmaVezPorAba } from '@/lib/rastreador';
import type { ArmacaoItem } from '../provador/provador-tela-cheia';
import {
  BannerEntradaModoEmVoce,
  BannerAtivoModoEmVoce,
  ModalCapturaModoEmVoce,
  ModalProcessandoModoEmVoce,
} from './modo-em-voce';

const ProvadorTelaCheia = dynamic(
  () =>
    import('../provador/provador-tela-cheia').then(
      (m) => m.ProvadorTelaCheia
    ),
  { ssr: false }
);

interface CatalogoClienteProps {
  catalogo: CatalogoPublicoComUrls;
  prefixo: string;
}

export function CatalogoCliente({ catalogo, prefixo }: CatalogoClienteProps) {
  const { favoritos } = useFavoritos(catalogo.loja.slug);

  const [q, setQ] = useState('');
  const [tipo, setTipo] = useState('');
  const [publico, setPublico] = useState('');
  const [marca, setMarca] = useState('');
  const [precoMin, setPrecoMin] = useState('');
  const [precoMax, setPrecoMax] = useState('');
  const [soFavoritos, setSoFavoritos] = useState(false);
  const [iniciado, setIniciado] = useState(false);
  const [painelAberto, setPainelAberto] = useState(false);

  // Estado do Modo Em Você (100% local em memória)
  const [modalCapturaAberto, setModalCapturaAberto] = useState(false);
  const [processandoEmVoce, setProcessandoEmVoce] = useState(false);
  const [progressoEmVoce, setProgressoEmVoce] = useState<ProgressoModoEmVoce | null>(null);
  const [fotoProcessandoUrl, setFotoProcessandoUrl] = useState<string | null>(null);
  const [erroEmVoce, setErroEmVoce] = useState<string | null>(null);
  const [modoEmVoceAtivo, setModoEmVoceAtivo] = useState(false);
  const [fotoAtivaUrl, setFotoAtivaUrl] = useState<string | null>(null);
  const [miniaturasEmVoce, setMiniaturasEmVoce] = useState<Record<string, string>>({});
  const [aplicadasEmVoce, setAplicadasEmVoce] = useState(0);
  const [provadorArmacaoId, setProvadorArmacaoId] = useState<string | null>(null);

  const abortEmVoceRef = useRef<AbortController | null>(null);
  const urlsAtivasRef = useRef<string[]>([]);

  const armacoesCom3D = useMemo(
    () =>
      filtrarArmacoesCom3D(
        catalogo.produtos.map((p) => ({
          id: p.id,
          nome: p.nome,
          urlGlb: p.urlGlb,
        }))
      ),
    [catalogo.produtos]
  );

  const armacoesProvador = useMemo<ArmacaoItem[]>(
    () =>
      catalogo.produtos
        .filter((p): p is typeof p & { urlGlb: string } => Boolean(p.temGlb && p.urlGlb))
        .map((p) => ({
          id: p.id,
          marca: p.marca,
          nome: p.nome,
          glbUrl: p.urlGlb,
          fotoUrl: p.urlFotoFrente || undefined,
        })),
    [catalogo.produtos]
  );

  useEffect(() => {
    return () => {
      abortEmVoceRef.current?.abort();
      revogarMiniaturas(urlsAtivasRef.current);
      urlsAtivasRef.current = [];
    };
  }, []);

  const abrirModalCaptura = useCallback(() => {
    setErroEmVoce(null);
    setModalCapturaAberto(true);
  }, []);

  const removerFotoEmVoce = useCallback(() => {
    abortEmVoceRef.current?.abort();
    abortEmVoceRef.current = null;
    revogarMiniaturas(urlsAtivasRef.current);
    urlsAtivasRef.current = [];
    setModoEmVoceAtivo(false);
    setFotoAtivaUrl(null);
    setMiniaturasEmVoce({});
    setAplicadasEmVoce(0);
    setErroEmVoce(null);
  }, []);

  const cancelarProcessamentoEmVoce = useCallback(() => {
    abortEmVoceRef.current?.abort();
    abortEmVoceRef.current = null;
    setProcessandoEmVoce(false);
    setProgressoEmVoce(null);
    setFotoProcessandoUrl((prev) => {
      if (prev) revogarMiniaturas([prev]);
      return null;
    });
  }, []);

  const processarFotoEmVoce = useCallback(
    async (arquivo: Blob) => {
      setErroEmVoce(null);
      setModalCapturaAberto(false);

      abortEmVoceRef.current?.abort();
      const controller = new AbortController();
      abortEmVoceRef.current = controller;

      const previaTemporaria = URL.createObjectURL(arquivo);
      setFotoProcessandoUrl(previaTemporaria);
      setProcessandoEmVoce(true);
      setProgressoEmVoce({
        processadas: 0,
        total: armacoesCom3D.length,
        percentual: 0,
      });

      try {
        const resultado = await processarModoEmVoce({
          foto: arquivo,
          armacoes: catalogo.produtos.map((p) => ({
            id: p.id,
            nome: p.nome,
            urlGlb: p.urlGlb,
          })),
          signal: controller.signal,
          aoProgresso: (prog) => {
            if (!controller.signal.aborted) {
              setProgressoEmVoce(prog);
            }
          },
        });

        revogarMiniaturas([previaTemporaria]);
        setFotoProcessandoUrl(null);
        setProcessandoEmVoce(false);
        setProgressoEmVoce(null);

        if (resultado.cancelado || controller.signal.aborted) {
          return;
        }

        // Revoga miniaturas da foto anterior (se era uma troca de foto)
        revogarMiniaturas(urlsAtivasRef.current);
        const novasUrls = [
          ...(resultado.fotoPreviewUrl ? [resultado.fotoPreviewUrl] : []),
          ...Object.values(resultado.miniaturas),
        ];
        urlsAtivasRef.current = novasUrls;

        setFotoAtivaUrl(resultado.fotoPreviewUrl);
        setMiniaturasEmVoce(resultado.miniaturas);
        setAplicadasEmVoce(resultado.aplicadas);
        setModoEmVoceAtivo(true);
      } catch (err) {
        revogarMiniaturas([previaTemporaria]);
        setFotoProcessandoUrl(null);
        setProcessandoEmVoce(false);
        setProgressoEmVoce(null);

        const msg =
          err instanceof ErroModoEmVoce
            ? err.message
            : 'Não foi possível aplicar sua foto. Tente outra imagem de frente e com boa luz.';
        setErroEmVoce(msg);
        setModalCapturaAberto(true);
      }
    },
    [armacoesCom3D.length, catalogo.produtos]
  );

  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth >= 768) {
      setPainelAberto(true);
    }
  }, []);

  // Rastreia visita a home do catalogo uma vez por aba
  useEffect(() => {
    registrarUmaVezPorAba('visita', 'visita');
  }, []);

  // Inicializa estado lendo os parametros da URL no cliente
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const f = queryParaFiltros(params);
    if (f.q) setQ(f.q);
    if (f.tipo) setTipo(f.tipo);
    if (f.publico) setPublico(f.publico);
    if (f.marca) setMarca(f.marca);
    if (f.precoMinCentavos != null) {
      const valorReais =
        f.precoMinCentavos < 1000 &&
        catalogo.produtos.some((p) => (p.precoCentavos ?? 0) > 1000)
          ? f.precoMinCentavos
          : Math.round(f.precoMinCentavos / 100);
      setPrecoMin(String(valorReais));
    }
    if (f.precoMaxCentavos != null) {
      const valorReais =
        f.precoMaxCentavos < 1000 &&
        catalogo.produtos.some((p) => (p.precoCentavos ?? 0) > 1000)
          ? f.precoMaxCentavos
          : Math.round(f.precoMaxCentavos / 100);
      setPrecoMax(String(valorReais));
    }
    if (params.get('favoritos') === 'true') {
      setSoFavoritos(true);
    }
    setIniciado(true);
  }, [catalogo.produtos]);

  // Atualiza a URL com history.replaceState quando os filtros mudam
  useEffect(() => {
    if (!iniciado || typeof window === 'undefined') return;

    const minCent = precoMin ? Math.round(Number(precoMin) * 100) : undefined;
    const maxCent = precoMax ? Math.round(Number(precoMax) * 100) : undefined;

    const filtros: FiltrosCatalogo = {
      q: q.trim() || undefined,
      tipo: tipo || undefined,
      publico: publico || undefined,
      marca: marca || undefined,
      precoMinCentavos: minCent && !isNaN(minCent) ? minCent : undefined,
      precoMaxCentavos: maxCent && !isNaN(maxCent) ? maxCent : undefined,
    };

    const qStr = filtrosParaQuery(filtros);
    const sp = new URLSearchParams(qStr.replace(/^\?/, ''));
    if (soFavoritos) {
      sp.set('favoritos', 'true');
    }
    const search = sp.toString() ? `?${sp.toString()}` : '';
    const novoCaminho = window.location.pathname + search;
    window.history.replaceState(null, '', novoCaminho);
  }, [q, tipo, publico, marca, precoMin, precoMax, soFavoritos, iniciado]);

  // Opcoes de filtros calculadas sobre toda a base de produtos da loja
  const opcoes = useMemo(() => {
    return opcoesDeFiltro(catalogo.produtos, catalogo.config);
  }, [catalogo.produtos, catalogo.config]);

  // Lista de produtos filtrada
  const produtosFiltrados = useMemo(() => {
    const minCent = precoMin ? Math.round(Number(precoMin) * 100) : undefined;
    const maxCent = precoMax ? Math.round(Number(precoMax) * 100) : undefined;

    const filtros: FiltrosCatalogo = {
      q: q.trim() || undefined,
      tipo: tipo || undefined,
      publico: publico || undefined,
      marca: marca || undefined,
      precoMinCentavos: minCent && !isNaN(minCent) ? minCent : undefined,
      precoMaxCentavos: maxCent && !isNaN(maxCent) ? maxCent : undefined,
    };

    let lista = filtrarCatalogo(catalogo.produtos, filtros, catalogo.config);

    if (soFavoritos) {
      lista = lista.filter((p) => favoritos.includes(p.id));
    }

    return lista;
  }, [
    catalogo.produtos,
    catalogo.config,
    q,
    tipo,
    publico,
    marca,
    precoMin,
    precoMax,
    soFavoritos,
    favoritos,
  ]);

  function limparFiltros() {
    setQ('');
    setTipo('');
    setPublico('');
    setMarca('');
    setPrecoMin('');
    setPrecoMax('');
    setSoFavoritos(false);
  }

  const temFiltroAtivo = Boolean(
    q || tipo || publico || marca || precoMin || precoMax || soFavoritos
  );

  const filtrosAtivosPainel = useMemo(() => {
    let count = 0;
    if (tipo) count++;
    if (publico) count++;
    if (marca) count++;
    if (precoMin || precoMax) count++;
    return count;
  }, [tipo, publico, marca, precoMin, precoMax]);

  // Rastreia busca sem resultado: debounce 900ms, termo com 3+ caracteres, 0 cards, 1 vez por termo por aba
  useEffect(() => {
    if (!iniciado) return;
    const termo = q.trim();
    if (termo.length < 3) return;

    const timer = setTimeout(() => {
      if (produtosFiltrados.length === 0) {
        const termoNormalizado = termo.toLowerCase();
        registrarUmaVezPorAba(
          `busca_sem_resultado:${termoNormalizado}`,
          'busca_sem_resultado',
          { termo: termoNormalizado }
        );
      }
    }, 900);

    return () => clearTimeout(timer);
  }, [q, produtosFiltrados.length, iniciado]);

  return (
    <main style={{ width: '100%' }}>
      <h1
        style={{
          position: 'absolute',
          width: 1,
          height: 1,
          margin: -1,
          padding: 0,
          overflow: 'hidden',
          clip: 'rect(0 0 0 0)',
          whiteSpace: 'nowrap',
          border: 0,
        }}
      >
        {`Catálogo de armações de ${catalogo.loja.nome}`}
      </h1>

      {/* Banner do Modo Em Você */}
      {modoEmVoceAtivo && fotoAtivaUrl ? (
        <BannerAtivoModoEmVoce
          fotoPreviewUrl={fotoAtivaUrl}
          aplicadas={aplicadasEmVoce}
          totalCatalogo={catalogo.produtos.length}
          onTrocarFoto={abrirModalCaptura}
          onRemoverFoto={removerFotoEmVoce}
        />
      ) : (
        armacoesCom3D.length > 0 && (
          <BannerEntradaModoEmVoce onAbrirModal={abrirModalCaptura} />
        )
      )}
      {/* Barra de busca */}
      <form
        className="cat-busca"
        role="search"
        onSubmit={(e) => e.preventDefault()}
      >
        <label
          htmlFor="cat-busca-input"
          style={{
            position: 'absolute',
            width: 1,
            height: 1,
            padding: 0,
            margin: -1,
            overflow: 'hidden',
            clip: 'rect(0, 0, 0, 0)',
            border: 0,
          }}
        >
          Buscar armações por marca ou modelo
        </label>
        <input
          id="cat-busca-input"
          type="search"
          className="cat-busca-campo"
          placeholder="Buscar armações por marca ou modelo..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Buscar armações por marca ou modelo"
        />
        <button type="submit" className="cat-busca-botao" aria-label="Buscar">
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
        </button>
      </form>

      {/* Chips horizontais roláveis para tipo de produto */}
      <div
        className="cat-chips-linha"
        role="region"
        aria-label="Filtro rápido por tipo"
      >
        <button
          type="button"
          className="cat-chip"
          aria-pressed={!tipo}
          onClick={() => setTipo('')}
        >
          Todos
        </button>
        {opcoes.tipos.map((t) => (
          <button
            key={t.valor}
            type="button"
            className="cat-chip"
            aria-pressed={tipo === t.valor}
            onClick={() => setTipo(tipo === t.valor ? '' : t.valor)}
          >
            {t.rotulo}
          </button>
        ))}
      </div>

      {/* Barra de filtros: painel details e ações */}
      <div className="cat-barra-filtros">
        <details
          className="cat-filtros-painel"
          open={painelAberto}
          onToggle={(e) => setPainelAberto((e.target as HTMLDetailsElement).open)}
        >
          <summary className="cat-filtros-resumo">
            <span>
              Filtros{filtrosAtivosPainel > 0 ? ` (${filtrosAtivosPainel})` : ''}
            </span>
            <svg
              className="cat-filtros-chevron"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </summary>

          {/* Seletores e inputs de filtros */}
          <section className="cat-filtros" aria-label="Filtros do catálogo">
            {opcoes.tipos.length > 0 && (
              <div className="cat-filtro">
                <label htmlFor="cat-filtro-tipo">Tipo</label>
                <select
                  id="cat-filtro-tipo"
                  className="cat-select"
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value)}
                >
                  <option value="">Todos os tipos</option>
                  {opcoes.tipos.map((t) => (
                    <option key={t.valor} value={t.valor}>
                      {t.rotulo} ({t.qtd})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {opcoes.publicos.length > 0 && (
              <div className="cat-filtro">
                <label htmlFor="cat-filtro-publico">Público</label>
                <select
                  id="cat-filtro-publico"
                  className="cat-select"
                  value={publico}
                  onChange={(e) => setPublico(e.target.value)}
                >
                  <option value="">Todos os públicos</option>
                  {opcoes.publicos.map((p) => (
                    <option key={p.valor} value={p.valor}>
                      {p.rotulo} ({p.qtd})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {opcoes.marcas.length > 0 && (
              <div className="cat-filtro">
                <label htmlFor="cat-filtro-marca">Marca</label>
                <select
                  id="cat-filtro-marca"
                  className="cat-select"
                  value={marca}
                  onChange={(e) => setMarca(e.target.value)}
                >
                  <option value="">Todas as marcas</option>
                  {opcoes.marcas.map((m) => (
                    <option key={m.valor} value={m.valor}>
                      {m.rotulo} ({m.qtd})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {catalogo.config.mostrarPreco && opcoes.faixaPreco !== null && (
              <div className="cat-filtro cat-filtro-faixa">
                <label>Faixa de preço (R$)</label>
                <div className="cat-faixa">
                  <input
                    type="number"
                    min="0"
                    className="cat-campo-num"
                    placeholder="Mín"
                    value={precoMin}
                    onChange={(e) => setPrecoMin(e.target.value)}
                    aria-label="Preço mínimo em reais"
                  />
                  <span style={{ fontSize: '0.875rem', color: 'var(--muted)' }}>
                    até
                  </span>
                  <input
                    type="number"
                    min="0"
                    className="cat-campo-num"
                    placeholder="Máx"
                    value={precoMax}
                    onChange={(e) => setPrecoMax(e.target.value)}
                    aria-label="Preço máximo em reais"
                  />
                </div>
              </div>
            )}
          </section>
        </details>

        {/* Ações de filtro: Favoritos e Limpar */}
        <div className="cat-filtros-acoes">
          <button
            type="button"
            className="cat-chip"
            aria-pressed={soFavoritos}
            onClick={() => setSoFavoritos((prev) => !prev)}
          >
            Favoritos{favoritos.length > 0 ? ` (${favoritos.length})` : ''}
          </button>

          {temFiltroAtivo && (
            <button
              type="button"
              className="cat-chip"
              onClick={limparFiltros}
              style={{ fontWeight: 500 }}
            >
              Limpar filtros
            </button>
          )}
        </div>
      </div>

      {/* Contagem de armacoes */}
      <div className="cat-contagem" aria-live="polite">
        {modoEmVoceAtivo
          ? produtosFiltrados.length === 1
            ? 'Exibindo 1 armação no seu rosto'
            : `Exibindo ${produtosFiltrados.length} armações no seu rosto`
          : produtosFiltrados.length === 1
            ? '1 armação'
            : `${produtosFiltrados.length} armações`}
      </div>

      {/* Grade de cartoes ou estado vazio de busca */}
      {produtosFiltrados.length === 0 ? (
        <section className="cat-vazio">
          <h2>Nenhuma armação encontrada</h2>
          <p>Tente ajustar os termos de busca ou remover alguns filtros.</p>
          {temFiltroAtivo && (
            <button type="button" className="cat-chip" onClick={limparFiltros}>
              Limpar filtros
            </button>
          )}
        </section>
      ) : (
        <ul className="cat-grade">
          {produtosFiltrados.map((prod) => {
            const rotulo = rotuloPreco(prod, catalogo.config);
            const miniaturaAplicada = modoEmVoceAtivo
              ? miniaturasEmVoce[prod.id]
              : undefined;
            const imgSrc = miniaturaAplicada || prod.urlFotoFrente;
            const imgAlt = miniaturaAplicada
              ? `${prod.marca} ${prod.nome} no seu rosto`
              : `${prod.marca} ${prod.nome}`;

            return (
              <li key={prod.id} className="cat-item">
                <article className="cat-card">
                  <div className="cat-card-midia">
                    <a
                      href={`${prefixo}/p/${prod.id}`}
                      className="cat-card-link"
                      aria-label={`Ver detalhes de ${prod.marca} ${prod.nome}`}
                    >
                      <img
                        src={imgSrc}
                        alt={imgAlt}
                        className={ehFotoTratada(imgSrc) ? "cat-card-img foto-tratada" : "cat-card-img"}
                        loading="lazy"
                        width={400}
                        height={300}
                      />
                    </a>
                    {modoEmVoceAtivo ? (
                      prod.temGlb ? (
                        <span className="cat-selo cat-selo-3d">3D pronto</span>
                      ) : (
                        <span className="cat-selo cat-selo-so-fotos">
                          Só fotos, sem prova
                        </span>
                      )
                    ) : (
                      prod.temGlb && <SeloTresD />
                    )}
                    {Boolean(rotulo.desconto && rotulo.desconto > 0) && (
                      <span className="cat-selo cat-selo-desc">
                        -{rotulo.desconto}%
                      </span>
                    )}
                    <BotaoFavorito
                      slug={catalogo.loja.slug}
                      produtoId={prod.id}
                    />
                  </div>

                  <div className="cat-card-corpo">
                    <span className="cat-card-marca">{prod.marca}</span>
                    <h2 className="cat-card-nome">
                      <a
                        href={`${prefixo}/p/${prod.id}`}
                        style={{ textDecoration: 'none', color: 'inherit' }}
                      >
                        {prod.nome}
                      </a>
                    </h2>
                    <PrecoProduto preco={rotulo} />
                    {modoEmVoceAtivo && (
                      <div className="cat-card-acoes">
                        <a
                          href={`${prefixo}/p/${prod.id}`}
                          className="cat-card-btn cat-card-btn-sec"
                        >
                          Ver detalhes
                        </a>
                        {prod.temGlb && prod.urlGlb && (
                          <button
                            type="button"
                            className="cat-card-btn cat-card-btn-pri"
                            onClick={() => setProvadorArmacaoId(prod.id)}
                          >
                            Provar
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      )}

      {modalCapturaAberto && (
        <ModalCapturaModoEmVoce
          erro={erroEmVoce}
          onSelecionarFoto={processarFotoEmVoce}
          onFechar={() => setModalCapturaAberto(false)}
        />
      )}

      {processandoEmVoce && progressoEmVoce && (
        <ModalProcessandoModoEmVoce
          fotoPreviewUrl={fotoProcessandoUrl}
          progresso={progressoEmVoce}
          onCancelar={cancelarProcessamentoEmVoce}
        />
      )}

      {provadorArmacaoId && armacoesProvador.length > 0 && (
        <ProvadorTelaCheia
          armacoes={armacoesProvador}
          armacaoInicialId={provadorArmacaoId}
          aoFechar={() => setProvadorArmacaoId(null)}
        />
      )}
    </main>
  );
}
