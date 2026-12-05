'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { CREDITOS_BOAS_VINDAS, PLANOS } from '@provotica/billing/planos';
import '../painel-paginas.css';

interface CobrancaDados {
  id: string;
  brCode?: string | null;
  brCodeImagem?: string | null;
  brCodeImagemBase64?: string | null;
  expiraEm?: string | null;
  status: string;
  valorCentavos?: number;
}

interface ContratarClienteProps {
  planoInicialId: string;
  cobrancaInicial: CobrancaDados | null;
  ehModoTeste: boolean;
  nomeLoja: string;
  mostrarCreditos: boolean;
}

function formatarMoeda(centavos: number): string {
  const reais = (centavos / 100).toFixed(2).replace('.', ',');
  return `R$ ${reais}`;
}

export function ContratarCliente({
  planoInicialId,
  cobrancaInicial,
  ehModoTeste,
  nomeLoja,
  mostrarCreditos,
}: ContratarClienteProps) {
  const [planoId, setPlanoId] = useState<'vitrine' | 'vitrine_anual'>(
    planoInicialId === 'vitrine_anual' ? 'vitrine_anual' : 'vitrine'
  );
  const [forma, setForma] = useState<'pix' | 'cartao'>('pix');
  const [cobranca, setCobranca] = useState<CobrancaDados | null>(cobrancaInicial);
  const [carregando, setCarregando] = useState<boolean>(false);
  const [statusPagamento, setStatusPagamento] = useState<string>(
    cobrancaInicial?.status || 'pendente'
  );
  const [copiado, setCopiado] = useState<boolean>(false);
  const [erro, setErro] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);

  const pollingRef = useRef<NodeJS.Timeout | null>(null);

  // Informacoes dos planos
  const planosInfo = {
    vitrine: { ...PLANOS.vitrine, ciclo: 'mês' },
    vitrine_anual: { ...PLANOS.vitrine_anual, ciclo: 'ano' },
  };

  const planoSelecionado = planosInfo[planoId];

  // Polling a cada 3 segundos quando houver cobranca pendente
  useEffect(() => {
    if (!cobranca?.id || statusPagamento === 'paga') {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
        pollingRef.current = null;
      }
      return;
    }

    const verificarStatus = async () => {
      try {
        const res = await fetch(`/api/billing/cobranca/${cobranca.id}`);
        if (!res.ok) return;
        const dados = await res.json();
        const cob = dados.cobranca || dados;

        if (cob.status === 'paga') {
          setStatusPagamento('paga');
          setSucesso('Pagamento confirmado. Liberando seu painel...');
          if (pollingRef.current) {
            clearInterval(pollingRef.current);
            pollingRef.current = null;
          }
          setTimeout(() => {
            window.location.href = '/painel';
          }, 1500);
        }
      } catch {
        // Ignora erros temporarios de conexao durante polling
      }
    };

    pollingRef.current = setInterval(verificarStatus, 3000);

    return () => {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
        pollingRef.current = null;
      }
    };
  }, [cobranca?.id, statusPagamento]);

  const handleGerarOuPagar = async (formaEscolhida: 'pix' | 'cartao') => {
    setCarregando(true);
    setErro(null);

    try {
      const res = await fetch('/api/billing/contratar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planoId,
          forma: formaEscolhida,
        }),
      });

      const dados = await res.json();

      if (!res.ok) {
        setErro(dados.erro || 'Falha ao processar a contratação.');
        setCarregando(false);
        return;
      }

      if (formaEscolhida === 'cartao' && dados.checkoutUrl) {
        window.location.href = dados.checkoutUrl;
        return;
      }

      if (dados.cobranca) {
        setCobranca(dados.cobranca);
        setStatusPagamento(dados.cobranca.status || 'pendente');
      }
    } catch {
      setErro('Erro de conexão ao gerar cobrança.');
    } finally {
      setCarregando(false);
    }
  };

  const handleCopiarPix = async () => {
    if (!cobranca?.brCode) return;
    try {
      await navigator.clipboard.writeText(cobranca.brCode);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 3000);
    } catch {
      // Fallback para navegadores sem API de clipboard
      const input = document.getElementById('codigo-pix-input');
      if (input instanceof HTMLTextAreaElement) {
        input.select();
        document.execCommand('copy');
        setCopiado(true);
        setTimeout(() => setCopiado(false), 3000);
      }
    }
  };

  const handleSimularPagamento = async () => {
    setCarregando(true);
    setErro(null);

    try {
      let idParaSimular = cobranca?.id;

      // Se ainda nao houver cobranca Pix gerada, gera uma primeiro
      if (!idParaSimular) {
        const resContratar = await fetch('/api/billing/contratar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            planoId,
            forma: 'pix',
          }),
        });
        const dadosContratar = await resContratar.json();
        if (!resContratar.ok || !dadosContratar.cobranca) {
          setErro(dadosContratar.erro || 'Não foi possível gerar a cobrança de teste.');
          setCarregando(false);
          return;
        }
        setCobranca(dadosContratar.cobranca);
        idParaSimular = dadosContratar.cobranca.id;
      }

      const resSim = await fetch('/api/billing/dev/simular-pagamento', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cobrancaId: idParaSimular }),
      });

      const dadosSim = await resSim.json();

      if (!resSim.ok) {
        setErro(dadosSim.erro || 'Falha ao simular pagamento.');
        setCarregando(false);
        return;
      }

      setStatusPagamento('paga');
      setSucesso('Pagamento confirmado. Liberando seu painel...');
      setTimeout(() => {
        window.location.href = '/painel';
      }, 1200);
    } catch {
      setErro('Erro ao comunicar com o servidor de simulação.');
    } finally {
      setCarregando(false);
    }
  };

  const imagemQr = cobranca?.brCodeImagemBase64 ?? cobranca?.brCodeImagem;
  const imagemQrSrc = imagemQr && (imagemQr.startsWith('data:') ? imagemQr : `data:image/png;base64,${imagemQr}`);

  const pagamentoConfirmado = statusPagamento === 'paga';
  const formaRotulo = forma === 'pix' ? 'Pix' : 'cartão de crédito';

  return (
    <div className="pn-pagina">
      <header>
        <h1>Contratar plano</h1>
        <p className="text-muted">Escolha como pagar a Vitrine para liberar o catálogo e o painel de {nomeLoja}.</p>
      </header>

      {erro && <div className="alert-error" role="alert">{erro}</div>}
      {sucesso && <div className="alert-success" role="status">{sucesso}</div>}

      <div className="pn-grade pn-grade-cobranca">
        <div className="pn-pilha">
          <fieldset className="card pn-pilha" disabled={carregando || pagamentoConfirmado}>
            <legend>1. Periodicidade</legend>
            <div className="pn-grade pn-grade-dupla">
              {(['vitrine', 'vitrine_anual'] as const).map((id) => {
                const plano = planosInfo[id];
                return (
                  <label key={id} className="pn-opcao">
                    <input
                      type="radio"
                      name="periodicidade"
                      checked={planoId === id}
                      onChange={() => {
                        setCobranca(null);
                        setPlanoId(id);
                      }}
                    />
                    <span>
                      <b>{id === 'vitrine' ? 'Mensal' : 'Anual (12 pelo preço de 10)'}</b>
                      <strong className="pn-valor">{formatarMoeda(plano.precoCentavos)}</strong>
                      <small>por loja, por {plano.ciclo}</small>
                    </span>
                  </label>
                );
              })}
            </div>
            <p className="text-muted">Armações ilimitadas e provador virtual.
              {mostrarCreditos && ` ${CREDITOS_BOAS_VINDAS} créditos de 3D de boas-vindas na primeira cobrança paga.`}</p>
          </fieldset>

          <section className="card pn-pilha">
            <h2>2. Loja</h2>
            <div className="pn-linha pn-espalhar"><strong>{nomeLoja}</strong><span className="pn-selo">1 loja</span></div>
          </section>

          <fieldset className="card pn-pilha" disabled={carregando || pagamentoConfirmado}>
            <legend>3. Forma de pagamento</legend>
            <p className="text-muted">A cobrança é feita pela AbacatePay.</p>
            <div className="pn-grade pn-grade-dupla">
              <label className="pn-opcao">
                <input type="radio" name="forma" checked={forma === 'pix'} onChange={() => setForma('pix')} />
                <span><b>Pix</b><small>Confirmação pelo banco</small></span>
              </label>
              <label className="pn-opcao">
                <input type="radio" name="forma" checked={forma === 'cartao'} onChange={() => setForma('cartao')} />
                <span><b>Cartão de crédito</b><small>Renovação automática</small></span>
              </label>
            </div>
          </fieldset>
        </div>

        <section className="card pn-destaque pn-pilha" aria-labelledby="resumo-contratar">
          <h2 id="resumo-contratar">Resumo</h2>
          <div className="pn-linha pn-espalhar"><span>{planoSelecionado.nome}, 1 loja</span><strong>{formatarMoeda(planoSelecionado.precoCentavos)}</strong></div>
          <div className="pn-linha pn-espalhar"><span>Total hoje</span><strong className="pn-valor">{formatarMoeda(forma === 'pix' && cobranca?.valorCentavos != null ? cobranca.valorCentavos : planoSelecionado.precoCentavos)}</strong></div>
          {!pagamentoConfirmado && (forma !== 'pix' || !cobranca) && (
            <button type="button" className="btn pn-btn-lima btn-block" disabled={carregando} onClick={() => handleGerarOuPagar(forma)}>
              {carregando ? (forma === 'pix' ? 'Gerando Pix...' : 'Redirecionando...') : `Pagar com ${formaRotulo}`}
            </button>
          )}
          <p>Reembolso em até 7 dias, conforme a política de reembolso.</p>
        </section>
      </div>

      {forma === 'pix' && cobranca && !pagamentoConfirmado && (
        <section className="card pn-pilha" aria-labelledby="pagamento-pix">
          <h2 id="pagamento-pix">Pagamento por Pix</h2>
          <p>Escaneie o QR Code ou copie o código Pix para pagar no aplicativo do seu banco.</p>
          {imagemQrSrc && <img className="pn-qr" src={imagemQrSrc} alt="QR Code do Pix" width={200} height={200} />}
          {cobranca.brCode && (
            <div className="form-group">
              <label htmlFor="codigo-pix-input">Código Pix</label>
              <textarea id="codigo-pix-input" readOnly rows={3} value={cobranca.brCode} />
              <button type="button" className="btn btn-secondary" onClick={handleCopiarPix}>
                {copiado ? 'Código Pix copiado!' : 'Copiar código Pix'}
              </button>
            </div>
          )}
          <p className="text-muted">Aguardando confirmação do pagamento. A tela será atualizada automaticamente.</p>
        </section>
      )}

      {ehModoTeste && (
        <section className="card pn-pilha">
          <h2>Ambiente de desenvolvimento</h2>
          <p>Nenhuma cobrança real será emitida.</p>
          <button
            type="button"
            data-teste="simular-pagamento"
            id="btn-simular-pagamento"
            className="btn btn-secondary"
            disabled={carregando || pagamentoConfirmado}
            onClick={handleSimularPagamento}
          >
            {carregando ? 'Processando simulação...' : 'Simular pagamento (modo de teste)'}
          </button>
        </section>
      )}

      <Link href="/painel/plano-e-cobranca">Ver detalhes e histórico de cobranças</Link>
    </div>
  );
}
