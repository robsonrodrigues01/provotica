'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

interface Pacote {
  quantidade: number;
  preco: string;
  porCredito: string;
  destaque?: string;
}

interface Cobranca {
  id: string;
  brCode?: string | null;
  brCodeImagemBase64?: string | null;
  status?: string;
}

export function ComprarPacote({ pacotes, ehModoTeste }: { pacotes: Pacote[]; ehModoTeste: boolean }) {
  const router = useRouter();
  const [carregando, setCarregando] = useState<number | null>(null);
  const [cobranca, setCobranca] = useState<(Cobranca & { quantidade: number }) | null>(null);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');

  // Pix real: o webhook credita a loja; aqui so acompanhamos ate a cobranca ficar paga.
  const cobrancaId = cobranca?.id;
  useEffect(() => {
    if (!cobrancaId) return;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/billing/cobranca/${cobrancaId}`);
        if (!res.ok) return;
        const dados = await res.json();
        if ((dados.cobranca || dados).status === 'paga') {
          setCobranca(null);
          setAviso('Pagamento aprovado. Os créditos já estão no seu saldo.');
          router.refresh();
        }
      } catch {
        // Tenta de novo no proximo ciclo.
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [cobrancaId, router]);

  const comprar = async (quantidade: number) => {
    setErro('');
    setAviso('');
    setCarregando(quantidade);
    try {
      const res = await fetch('/api/billing/pack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantidade, forma: 'pix' }),
      });
      const dados = await res.json();
      if (!res.ok) {
        setErro(dados.mensagem || 'Não foi possível gerar a cobrança.');
        return;
      }
      setCobranca({ ...dados.cobranca, quantidade });
    } catch {
      setErro('Erro de conexão. Tente de novo em instantes.');
    } finally {
      setCarregando(null);
    }
  };

  const simularPagamento = async () => {
    if (!cobranca) return;
    setErro('');
    const res = await fetch('/api/billing/dev/simular-pagamento', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cobrancaId: cobranca.id }),
    });
    if (!res.ok) {
      setErro('Falha ao simular o pagamento.');
      return;
    }
    setCobranca(null);
    setAviso('Pagamento aprovado. Os créditos já estão no seu saldo.');
    router.refresh();
  };

  const copiar = async () => {
    if (cobranca?.brCode) {
      await navigator.clipboard.writeText(cobranca.brCode);
      setAviso('Código Pix copiado.');
    }
  };

  const imagem = cobranca?.brCodeImagemBase64
    ? cobranca.brCodeImagemBase64.startsWith('data:')
      ? cobranca.brCodeImagemBase64
      : `data:image/png;base64,${cobranca.brCodeImagemBase64}`
    : null;

  return (
    <section className="pc-card" aria-labelledby="titulo-comprar">
      <h2 id="titulo-comprar" className="pc-h2">
        Comprar pacote
      </h2>
      <p className="pc-muted">Pagamento por Pix, pela AbacatePay. O crédito entra assim que o pagamento é aprovado.</p>

      {erro ? (
        <div role="alert" className="pc-alerta pc-erro">
          {erro}
        </div>
      ) : null}
      {aviso ? (
        <div role="status" className="pc-alerta pc-ok">
          {aviso}
        </div>
      ) : null}

      {cobranca ? (
        <div className="pc-pix">
          <h3 className="pc-h3">Pague {cobranca.quantidade} créditos com Pix</h3>
          {imagem ? <img src={imagem} alt="QR Code do Pix" width={200} height={200} /> : null}
          {cobranca.brCode ? (
            <button type="button" className="pc-btn pc-btn-o" onClick={copiar}>
              Copiar código Pix
            </button>
          ) : null}
          {ehModoTeste ? (
            <button type="button" className="pc-btn pc-btn-p" onClick={simularPagamento}>
              Simular pagamento (modo de teste)
            </button>
          ) : null}
          <button type="button" className="pc-link" onClick={() => setCobranca(null)}>
            Escolher outro pacote
          </button>
        </div>
      ) : (
        <ul className="pc-pacotes">
          {pacotes.map((p) => (
            <li key={p.quantidade} className={`pc-pacote${p.destaque ? ' pc-quente' : ''}`}>
              {p.destaque ? <span className="pc-selo">{p.destaque}</span> : null}
              <b>{p.quantidade === 1 ? '1 crédito' : `${p.quantidade} créditos`}</b>
              <span className="pc-preco">{p.preco}</span>
              <span className="pc-muted">{p.porCredito} por crédito</span>
              <button
                type="button"
                className={`pc-btn ${p.destaque ? 'pc-btn-p' : 'pc-btn-o'}`}
                disabled={carregando !== null}
                onClick={() => comprar(p.quantidade)}
                aria-label={`Comprar ${p.quantidade} créditos por ${p.preco}`}
              >
                {carregando === p.quantidade ? 'Gerando...' : 'Comprar'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
