'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';

interface CobrancaDados {
  id: string;
  brCode?: string | null;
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
}: ContratarClienteProps) {
  const [planoId, setPlanoId] = useState<'essencial' | 'profissional'>(
    planoInicialId === 'profissional' ? 'profissional' : 'essencial'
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
    essencial: {
      nome: 'Essencial',
      precoCentavos: 19900,
      creditosInclusos: 20,
      limiteArmacoes: 20,
      descricao: 'Ideal para óticas que estão iniciando no digital.',
    },
    profissional: {
      nome: 'Profissional',
      precoCentavos: 29900,
      creditosInclusos: 60,
      limiteArmacoes: 60,
      descricao: 'Para óticas com catálogo amplo e alto volume de clientes.',
    },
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
      const input = document.getElementById('codigo-pix-input') as HTMLInputElement | null;
      if (input) {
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

  const imagemQrSrc = cobranca?.brCodeImagemBase64
    ? cobranca.brCodeImagemBase64.startsWith('data:')
      ? cobranca.brCodeImagemBase64
      : `data:image/png;base64,${cobranca.brCodeImagemBase64}`
    : null;

  return (
    <div
      style={{
        width: '100%',
        maxWidth: 560,
        margin: '0 auto',
        padding: '16px 0',
        boxSizing: 'border-box',
      }}
    >
      <div style={{ marginBottom: 24, textAlign: 'center' }}>
        <h1 style={{ fontSize: '1.75rem', marginBottom: 8 }}>
          Ative sua assinatura
        </h1>
        <p className="text-muted" style={{ margin: 0, fontSize: '1rem' }}>
          Finalize o pagamento para liberar o catálogo e o painel de {nomeLoja}.
        </p>
      </div>

      {erro && (
        <div className="alert-error" role="alert">
          {erro}
        </div>
      )}

      {sucesso && (
        <div className="alert-success" role="status">
          {sucesso}
        </div>
      )}

      {/* Resumo do Plano */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h2 style={{ fontSize: '1.25rem', margin: 0 }}>Plano selecionado</h2>
          <span style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--action)' }}>
            {formatarMoeda(planoSelecionado.precoCentavos)}/mês
          </span>
        </div>

        {/* Seletor rapido de plano caso queira alterar antes de pagar */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 8,
            marginBottom: 16,
          }}
        >
          <button
            type="button"
            className={planoId === 'essencial' ? 'btn btn-primary' : 'btn btn-secondary'}
            style={{ fontSize: '0.875rem', padding: '8px 12px', minHeight: 38 }}
            onClick={() => {
              if (cobranca && statusPagamento !== 'paga') setCobranca(null);
              setPlanoId('essencial');
            }}
          >
            Essencial
          </button>
          <button
            type="button"
            className={planoId === 'profissional' ? 'btn btn-primary' : 'btn btn-secondary'}
            style={{ fontSize: '0.875rem', padding: '8px 12px', minHeight: 38 }}
            onClick={() => {
              if (cobranca && statusPagamento !== 'paga') setCobranca(null);
              setPlanoId('profissional');
            }}
          >
            Profissional
          </button>
        </div>

        <ul style={{ margin: 0, paddingLeft: 20, fontSize: '0.9375rem', color: 'var(--text)' }}>
          <li style={{ marginBottom: 4 }}>
            <strong>{planoSelecionado.creditosInclusos} créditos 3D</strong> inclusos no primeiro ciclo
          </li>
          <li style={{ marginBottom: 4 }}>
            Catálogo digital com até <strong>{planoSelecionado.limiteArmacoes} armações</strong>
          </li>
          <li>Provador virtual 3D ativo para todos os clientes</li>
        </ul>
      </div>

      {/* Escolha da Forma de Pagamento */}
      <div className="card" style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: '1.25rem', marginBottom: 16 }}>Forma de pagamento</h2>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 12,
            marginBottom: 20,
          }}
        >
          <button
            type="button"
            style={{
              padding: '12px 8px',
              border: forma === 'pix' ? '2px solid var(--action)' : '1px solid var(--border)',
              borderRadius: 'var(--radius-control)',
              backgroundColor: forma === 'pix' ? 'var(--surface-subtle)' : 'var(--surface)',
              fontWeight: 700,
              fontSize: '1rem',
              color: 'var(--text)',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 4,
            }}
            onClick={() => setForma('pix')}
          >
            <span>Pix</span>
            <span style={{ fontSize: '0.75rem', fontWeight: 400, color: 'var(--muted)' }}>
              Liberação imediata
            </span>
          </button>

          <button
            type="button"
            style={{
              padding: '12px 8px',
              border: forma === 'cartao' ? '2px solid var(--action)' : '1px solid var(--border)',
              borderRadius: 'var(--radius-control)',
              backgroundColor: forma === 'cartao' ? 'var(--surface-subtle)' : 'var(--surface)',
              fontWeight: 700,
              fontSize: '1rem',
              color: 'var(--text)',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 4,
            }}
            onClick={() => setForma('cartao')}
          >
            <span>Cartão de crédito</span>
            <span style={{ fontSize: '0.75rem', fontWeight: 400, color: 'var(--muted)' }}>
              Assinatura mensal
            </span>
          </button>
        </div>

        {/* Detalhes para Cartao */}
        {forma === 'cartao' && (
          <div>
            <p style={{ fontSize: '0.9375rem', color: 'var(--muted)', marginBottom: 16 }}>
              A cobrança será renovada mensalmente de forma automática. Você pode cancelar a qualquer momento diretamente pelo painel.
            </p>
            <button
              type="button"
              className="btn btn-primary btn-block"
              disabled={carregando || statusPagamento === 'paga'}
              onClick={() => handleGerarOuPagar('cartao')}
            >
              {carregando ? 'Redirecionando...' : 'Pagar com cartão de crédito'}
            </button>
          </div>
        )}

        {/* Detalhes para Pix */}
        {forma === 'pix' && (
          <div>
            {!cobranca ? (
              <div>
                <p style={{ fontSize: '0.9375rem', color: 'var(--muted)', marginBottom: 16 }}>
                  Pague com Pix para ter acesso imediato ao painel. O código gerado é válido para o primeiro ciclo da sua assinatura.
                </p>
                <button
                  type="button"
                  className="btn btn-primary btn-block"
                  disabled={carregando}
                  onClick={() => handleGerarOuPagar('pix')}
                >
                  {carregando ? 'Gerando Pix...' : 'Pagar com Pix'}
                </button>
              </div>
            ) : (
              <div>
                {statusPagamento === 'paga' ? (
                  <div className="alert-success" style={{ textAlign: 'center', margin: '12px 0' }}>
                    Pagamento confirmado. Liberando seu painel...
                  </div>
                ) : (
                  <>
                    <p style={{ fontSize: '0.875rem', color: 'var(--muted)', textAlign: 'center', marginBottom: 16 }}>
                      Abra o aplicativo do seu banco, escolha <strong>Pagar com Pix</strong> e aponte a câmera para o QR Code abaixo.
                    </p>

                    {imagemQrSrc && (
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'center',
                          marginBottom: 16,
                          background: '#FFFFFF',
                          padding: 12,
                          borderRadius: 'var(--radius-control)',
                          border: '1px solid var(--border)',
                          maxWidth: 220,
                          margin: '0 auto 16px auto',
                        }}
                      >
                        <img
                          src={imagemQrSrc}
                          alt="QR Code do Pix"
                          width={200}
                          height={200}
                          style={{
                            maxWidth: '100%',
                            height: 'auto',
                            display: 'block',
                          }}
                        />
                      </div>
                    )}

                    {cobranca.brCode && (
                      <div style={{ marginBottom: 16 }}>
                        <label
                          htmlFor="codigo-pix-input"
                          style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, marginBottom: 6 }}
                        >
                          Ou copie o código Pix:
                        </label>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          <textarea
                            id="codigo-pix-input"
                            readOnly
                            rows={3}
                            value={cobranca.brCode}
                            style={{
                              width: '100%',
                              fontSize: '0.8125rem',
                              fontFamily: 'monospace',
                              wordBreak: 'break-all',
                              padding: 8,
                              resize: 'none',
                              minHeight: 64,
                            }}
                          />
                          <button
                            type="button"
                            className="btn btn-secondary btn-block"
                            onClick={handleCopiarPix}
                          >
                            {copiado ? 'Código Pix copiado!' : 'Copiar código Pix'}
                          </button>
                        </div>
                      </div>
                    )}

                    <div
                      style={{
                        padding: '10px 14px',
                        backgroundColor: 'var(--surface-subtle)',
                        borderRadius: 'var(--radius-control)',
                        fontSize: '0.8125rem',
                        color: 'var(--muted)',
                        textAlign: 'center',
                      }}
                    >
                      Aguardando confirmação do pagamento pelo banco. A tela será atualizada automaticamente.
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Botao de Simulacao em Modo de Teste */}
      {ehModoTeste && (
        <div
          className="card"
          style={{
            border: '1px dashed var(--action)',
            backgroundColor: 'var(--surface-subtle)',
            marginBottom: 20,
          }}
        >
          <div style={{ marginBottom: 12 }}>
            <span
              style={{
                display: 'inline-block',
                fontSize: '0.75rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                color: 'var(--action)',
                marginBottom: 4,
              }}
            >
              Ambiente de desenvolvimento
            </span>
            <p style={{ fontSize: '0.875rem', margin: 0, color: 'var(--text)' }}>
              O sistema está em modo de teste com gateway simulado. Nenhuma cobrança real será emitida.
            </p>
          </div>

          <button
            type="button"
            data-teste="simular-pagamento"
            id="btn-simular-pagamento"
            className="btn btn-secondary btn-block"
            disabled={carregando || statusPagamento === 'paga'}
            onClick={handleSimularPagamento}
          >
            {carregando ? 'Processando simulação...' : 'Simular pagamento (modo de teste)'}
          </button>
        </div>
      )}

      <div style={{ textAlign: 'center', marginTop: 12 }}>
        <Link
          href="/painel/plano-e-cobranca"
          style={{ fontSize: '0.875rem', color: 'var(--muted)', textDecoration: 'none' }}
        >
          Ver detalhes e histórico de cobranças
        </Link>
      </div>
    </div>
  );
}
