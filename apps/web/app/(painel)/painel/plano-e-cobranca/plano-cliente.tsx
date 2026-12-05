'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { LISTA_PACKS_CREDITOS, PLANOS } from '@provotica/billing/planos';
import '../painel-paginas.css';

interface CobrancaItem {
  id: string;
  tipo: string;
  status: string;
  valorCentavos: number;
  criadaEm: string | Date;
}

interface PedidoReembolsoItem {
  id: string;
  status: string;
  motivo: string;
  criadoEm: string | Date;
}

interface MovimentoCreditoItem {
  id: number | string;
  origem: string;
  tipo: string;
  quantidade: number;
  referencia: string | null;
  criadoEm: string | Date;
}

interface EstadoPlanoProps {
  assinatura: {
    id: string;
    status: string;
    planoId: string;
    formaPagamento?: string | null;
    planoPendenteId?: string | null;
  } | null;
  planoId: string | null;
  status: string;
  acesso: string;
  proximaCobrancaEm: string | null;
  saldo: {
    boasVindas: number;
    pack: number;
    total: number;
  };
  cobrancas: CobrancaItem[];
  pedidosReembolso: PedidoReembolsoItem[];
  extrato: MovimentoCreditoItem[];
  urlReembolso: string;
  reembolsoElegivel: boolean;
  textoPoliticaReembolso: string;
  ehModoTeste: boolean;
  gerar3d: boolean;
}

const ROTULO_COBRANCA: Record<string, string> = { paga: 'Paga', pendente: 'Pendente', expirada: 'Expirada', estornada: 'Estornada', reembolsada: 'Reembolsada', falhou: 'Falhou' };
const ROTULO_REEMBOLSO: Record<string, string> = { pendente: 'Em análise', feito: 'Concluído', negado: 'Negado' };
const ROTULO_MOVIMENTO: Record<string, string> = { boas_vindas: 'Boas-vindas', compra_pack: 'Compra de pacote', consumo: 'Geração de 3D', devolucao: 'Devolução', expiracao: 'Vencimento' };

function cicloDoPlano(planoId: string): string {
  return planoId === 'vitrine_anual' ? 'ano' : 'mês';
}

function formatarMoeda(centavos: number): string {
  const reais = (centavos / 100).toFixed(2).replace('.', ',');
  return `R$ ${reais}`;
}

function formatarData(data: string | Date | null | undefined): string {
  if (!data) return '';
  const d = typeof data === 'string' ? new Date(data) : data;
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

export function PlanoCliente(props: EstadoPlanoProps) {
  const [saldo, setSaldo] = useState(props.saldo);
  const [statusAssinatura, setStatusAssinatura] = useState(props.status);
  const [planoPendenteId, setPlanoPendenteId] = useState(props.assinatura?.planoPendenteId);
  const planoAtualId = props.planoId || 'vitrine';
  const [cobrancas, setCobrancas] = useState<CobrancaItem[]>(props.cobrancas);
  const [pedidosReembolso, setPedidosReembolso] = useState<PedidoReembolsoItem[]>(
    props.pedidosReembolso
  );
  const [reembolsoElegivel, setReembolsoElegivel] = useState(props.reembolsoElegivel);

  const [aviso, setAviso] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null);
  const [carregando, setCarregando] = useState(false);

  // Estado de compra de pack
  const [packSelecionado, setPackSelecionado] = useState<number>(10);
  const [cobrancaPack, setCobrancaPack] = useState<{
    id: string;
    brCode?: string | null;
    brCodeImagemBase64?: string | null;
    status: string;
  } | null>(null);
  const [copiadoPack, setCopiadoPack] = useState(false);
  const pollingPackRef = useRef<NodeJS.Timeout | null>(null);

  // Estado de solicitacao de reembolso
  const [mostrarModalReembolso, setMostrarModalReembolso] = useState(false);
  const [motivoReembolso, setMotivoReembolso] = useState('');

  // Polling de pagamento de pack
  useEffect(() => {
    if (!cobrancaPack?.id || cobrancaPack.status === 'paga') {
      if (pollingPackRef.current) {
        clearInterval(pollingPackRef.current);
        pollingPackRef.current = null;
      }
      return;
    }

    const checarPack = async () => {
      try {
        const res = await fetch(`/api/billing/cobranca/${cobrancaPack.id}`);
        if (!res.ok) return;
        const dados = await res.json();
        const cob = dados.cobranca || dados;

        if (cob.status === 'paga') {
          setCobrancaPack((prev) => (prev ? { ...prev, status: 'paga' } : null));
          setAviso({
            tipo: 'sucesso',
            texto: 'Pagamento do pack confirmado. Seus créditos foram adicionados com sucesso.',
          });
          // Atualiza dados
          const resEstado = await fetch('/api/billing/estado');
          if (resEstado.ok) {
            const estadoNovo = await resEstado.json();
            setSaldo(estadoNovo.saldo);
            setCobrancas(estadoNovo.cobrancas);
          }
        }
      } catch {}
    };

    pollingPackRef.current = setInterval(checarPack, 3000);

    return () => {
      if (pollingPackRef.current) {
        clearInterval(pollingPackRef.current);
        pollingPackRef.current = null;
      }
    };
  }, [cobrancaPack?.id, cobrancaPack?.status]);

  const planoAtual =
    PLANOS[planoAtualId] ?? PLANOS.vitrine;

  const handleTrocarPlano = async (novoPlanoId: string) => {
    if (novoPlanoId === planoAtualId) return;
    const confirmou = window.confirm(
      `Deseja realmente alterar sua assinatura para o plano ${
        PLANOS[novoPlanoId]?.nome
      }?`
    );
    if (!confirmou) return;

    setCarregando(true);
    setAviso(null);

    try {
      const res = await fetch('/api/billing/trocar-plano', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ novoPlanoId }),
      });
      const dados = await res.json();
      if (!res.ok) {
        setAviso({ tipo: 'erro', texto: dados.erro || 'Falha ao trocar de plano.' });
        setCarregando(false);
        return;
      }

      setPlanoPendenteId(novoPlanoId);
      setAviso({
        tipo: 'sucesso',
        texto: 'Alteração agendada para o próximo ciclo.',
      });
    } catch {
      setAviso({ tipo: 'erro', texto: 'Erro de conexão ao solicitar troca de plano.' });
    } finally {
      setCarregando(false);
    }
  };

  const handleCancelar = async () => {
    const confirmou = window.confirm(
      'Tem certeza de que deseja cancelar sua assinatura no fim do ciclo atual? Você continuará com acesso até a data de término.'
    );
    if (!confirmou) return;

    setCarregando(true);
    setAviso(null);

    try {
      const res = await fetch('/api/billing/cancelar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const dados = await res.json();
      if (!res.ok) {
        setAviso({ tipo: 'erro', texto: dados.erro || 'Falha ao agendar cancelamento.' });
        setCarregando(false);
        return;
      }

      setStatusAssinatura('cancelamento_agendado');
      setAviso({
        tipo: 'sucesso',
        texto: 'Cancelamento agendado para o fim do ciclo atual. Seu acesso continua garantido até lá.',
      });
    } catch {
      setAviso({ tipo: 'erro', texto: 'Erro de conexão ao solicitar cancelamento.' });
    } finally {
      setCarregando(false);
    }
  };

  const handleReativar = async () => {
    setCarregando(true);
    setAviso(null);

    try {
      const res = await fetch('/api/billing/reativar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const dados = await res.json();
      if (!res.ok) {
        setAviso({ tipo: 'erro', texto: dados.erro || 'Falha ao reativar assinatura.' });
        setCarregando(false);
        return;
      }

      setStatusAssinatura('ativa');
      setAviso({ tipo: 'sucesso', texto: 'Assinatura reativada com sucesso.' });
    } catch {
      setAviso({ tipo: 'erro', texto: 'Erro de conexão ao reativar assinatura.' });
    } finally {
      setCarregando(false);
    }
  };

  const handleComprarPack = async () => {
    setCarregando(true);
    setAviso(null);

    try {
      const res = await fetch('/api/billing/pack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantidade: packSelecionado, forma: 'pix' }),
      });
      const dados = await res.json();
      if (!res.ok) {
        setAviso({ tipo: 'erro', texto: dados.erro || 'Falha ao gerar cobrança do pack.' });
        setCarregando(false);
        return;
      }

      setCobrancaPack({
        ...dados.cobranca,
        brCodeImagemBase64: dados.cobranca.brCodeImagemBase64 ?? dados.cobranca.brCodeImagem,
      });
    } catch {
      setAviso({ tipo: 'erro', texto: 'Erro de conexão ao comprar pack.' });
    } finally {
      setCarregando(false);
    }
  };

  const handleSimularPagamentoPack = async () => {
    if (!cobrancaPack?.id) return;
    setCarregando(true);

    try {
      const res = await fetch('/api/billing/dev/simular-pagamento', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cobrancaId: cobrancaPack.id }),
      });
      const dados = await res.json();
      if (!res.ok) {
        setAviso({ tipo: 'erro', texto: dados.erro || 'Falha ao simular pagamento do pack.' });
        setCarregando(false);
        return;
      }

      setCobrancaPack((prev) => (prev ? { ...prev, status: 'paga' } : null));
      setAviso({
        tipo: 'sucesso',
        texto: 'Pagamento simulado com sucesso. Créditos adicionados ao saldo.',
      });

      const resEstado = await fetch('/api/billing/estado');
      if (resEstado.ok) {
        const estadoNovo = await resEstado.json();
        setSaldo(estadoNovo.saldo);
        setCobrancas(estadoNovo.cobrancas);
      }
    } catch {
      setAviso({ tipo: 'erro', texto: 'Erro ao simular pagamento do pack.' });
    } finally {
      setCarregando(false);
    }
  };

  const handlePedirReembolso = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!motivoReembolso.trim()) {
      setAviso({ tipo: 'erro', texto: 'Informe o motivo do pedido de reembolso.' });
      return;
    }

    setCarregando(true);
    setAviso(null);

    try {
      const res = await fetch('/api/billing/reembolso', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ motivo: motivoReembolso.trim() }),
      });
      const dados = await res.json();
      if (!res.ok) {
        setAviso({ tipo: 'erro', texto: dados.erro || 'Não foi possível registrar o pedido.' });
        setCarregando(false);
        return;
      }

      setMostrarModalReembolso(false);
      setReembolsoElegivel(false);
      setMotivoReembolso('');
      setAviso({
        tipo: 'sucesso',
        texto: 'Pedido de reembolso registrado com sucesso. Nossa equipe entrará em contato.',
      });

      const resEstado = await fetch('/api/billing/estado');
      if (resEstado.ok) {
        const estadoNovo = await resEstado.json();
        setPedidosReembolso(estadoNovo.pedidosReembolso);
      }
    } catch {
      setAviso({ tipo: 'erro', texto: 'Erro de conexão ao solicitar reembolso.' });
    } finally {
      setCarregando(false);
    }
  };

  const getRotuloStatus = (st: string) => {
    switch (st) {
      case 'ativa':
        return { texto: 'Ativa', cor: '#176843', fundo: '#E8F5EE' };
      case 'aguardando_pagamento':
        return { texto: 'Aguardando pagamento', cor: '#855600', fundo: '#FFF4DC' };
      case 'em_atraso':
        return { texto: 'Em atraso', cor: '#B42338', fundo: '#FDECEF' };
      case 'cancelamento_agendado':
        return { texto: 'Cancelamento agendado', cor: '#855600', fundo: '#FFF4DC' };
      case 'cancelada':
        return { texto: 'Cancelada', cor: '#555555', fundo: '#EEEEEE' };
      default:
        return { texto: st, cor: '#555555', fundo: '#EEEEEE' };
    }
  };

  const rotuloAtual = getRotuloStatus(statusAssinatura);

  const cicloAlternativo = planoAtual.id === 'vitrine_anual' ? PLANOS.vitrine : PLANOS.vitrine_anual;
  const nomePlano = (id: string) => id === 'vitrine' ? 'Vitrine mensal' : PLANOS[id]?.nome ?? id;
  const podeAlterar = statusAssinatura === 'ativa' || statusAssinatura === 'em_atraso';
  const proximaCobranca = podeAlterar ? props.proximaCobrancaEm : null;

  return (
    <div className="pn-pagina">
      <header>
        <h1>Plano e cobrança</h1>
        <p className="text-muted">Veja seu plano, a próxima cobrança e as faturas.</p>
      </header>
      {aviso && <div className={aviso.tipo === 'sucesso' ? 'alert-success' : 'alert-error'} role={aviso.tipo === 'sucesso' ? 'status' : 'alert'}>{aviso.texto}</div>}

      <div className="pn-grade pn-grade-cobranca pn-grade-plano">
        <section className="card pn-destaque pn-pilha">
          <div className="pn-linha pn-espalhar">
            <span className="pn-selo">{props.assinatura ? 'Plano atual' : 'Seu plano'}</span>
            <span className="pn-selo" style={{ color: rotuloAtual.cor, background: rotuloAtual.fundo }}>{rotuloAtual.texto}</span>
          </div>
          <h2>{nomePlano(planoAtual.id)}</h2>
          <p>Armações ilimitadas e provador incluído. 1 loja.</p>
          <div className="pn-linha"><strong className="pn-valor">{formatarMoeda(planoAtual.precoCentavos)}</strong> por {cicloDoPlano(planoAtual.id)}</div>
          {planoPendenteId && <p>Alteração agendada para {nomePlano(planoPendenteId)} no próximo ciclo.</p>}
          {statusAssinatura === 'aguardando_pagamento' && <Link href="/painel/contratar" className="btn pn-btn-lima">Concluir pagamento</Link>}
          {statusAssinatura === 'cancelada' && <Link href="/painel/contratar" className="btn pn-btn-lima">Contratar Vitrine</Link>}
          {statusAssinatura === 'cancelamento_agendado' && (
            <button type="button" className="btn pn-btn-lima" disabled={carregando} onClick={handleReativar}>Reativar assinatura</button>
          )}
          {podeAlterar && !planoPendenteId && (
            <button type="button" className="btn pn-btn-lima" disabled={carregando} onClick={() => handleTrocarPlano(cicloAlternativo.id)}>
              {cicloAlternativo.id === 'vitrine_anual' ? 'Mudar para o anual' : 'Mudar para o mensal'}
            </button>
          )}
        </section>

        <section className="card pn-pilha">
          <h2>Próxima cobrança</h2>
          <strong className={proximaCobranca ? 'pn-valor' : undefined}>{proximaCobranca ? formatarData(proximaCobranca) : 'Não agendada'}</strong>
          <p className="text-muted">
            {props.assinatura?.formaPagamento === 'cartao' ? 'Cartão de crédito, pela AbacatePay' : props.assinatura?.formaPagamento === 'pix' ? 'Pix, pela AbacatePay' : props.assinatura?.formaPagamento === 'cortesia' ? 'Cortesia' : 'Nenhuma forma de pagamento definida'}
          </p>
        </section>
      </div>

      {podeAlterar && planoAtual.id === 'vitrine' && !planoPendenteId && (
        <aside className="card pn-callout pn-linha">
          <strong>Economize no anual</strong>
          <p>Pague 10 meses e use 12: {formatarMoeda(PLANOS.vitrine_anual.precoCentavos)} por ano, em vez de {formatarMoeda(PLANOS.vitrine.precoCentavos * 12)}.</p>
        </aside>
      )}

      <section className="card pn-pilha" aria-labelledby="titulo-faturas">
        <h2 id="titulo-faturas">Faturas</h2>
        {cobrancas.length === 0 ? <p className="text-muted">Nenhuma cobrança registrada.</p> : (
          <div className="pn-tabela-rolar" role="region" tabIndex={0} aria-label="Histórico de cobranças">
            <table className="pn-tabela">
              <thead><tr><th scope="col">Data</th><th scope="col">Descrição</th><th scope="col">Valor</th><th scope="col">Situação</th></tr></thead>
              <tbody>{cobrancas.map((c) => (
                <tr key={c.id}>
                  <td>{formatarData(c.criadaEm)}</td>
                  <td>{c.tipo === 'pack'
                    ? (props.gerar3d ? 'Pacote de créditos' : 'Compra avulsa')
                    : 'Assinatura Vitrine'}</td>
                  <td>{formatarMoeda(c.valorCentavos)}</td>
                  <td><span className={`pn-selo ${c.status === 'paga' ? 'pn-selo-ok' : c.status === 'pendente' ? 'pn-selo-alerta' : ''}`}>{ROTULO_COBRANCA[c.status] ?? c.status}</span></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card pn-pilha">
        <h2>Cancelar o plano</h2>
        <p className="text-muted">
          {props.gerar3d ? props.textoPoliticaReembolso : 'Solicite a análise do reembolso em até 7 dias corridos após a primeira cobrança.'}
        </p>
        <div className="pn-linha">
          {statusAssinatura === 'ativa' && (
            <button type="button" className="btn btn-secondary btn-cancelar" disabled={carregando} onClick={handleCancelar}>Cancelar no fim do ciclo</button>
          )}
          <Link href={props.urlReembolso}>Regra de reembolso</Link>
          {reembolsoElegivel && !mostrarModalReembolso && (
            <button type="button" className="btn btn-secondary" onClick={() => setMostrarModalReembolso(true)}>Pedir reembolso</button>
          )}
        </div>
        {reembolsoElegivel && mostrarModalReembolso && (
          <form onSubmit={handlePedirReembolso} className="pn-pilha">
            <div className="form-group">
              <label htmlFor="motivo-reembolso">Motivo da solicitação de reembolso</label>
              <textarea id="motivo-reembolso" rows={3} value={motivoReembolso} onChange={(e) => setMotivoReembolso(e.target.value)} required />
            </div>
            <div className="pn-linha">
              <button type="button" className="btn btn-secondary" onClick={() => setMostrarModalReembolso(false)} disabled={carregando}>Cancelar pedido</button>
              <button type="submit" className="btn btn-primary" disabled={carregando}>{carregando ? 'Enviando...' : 'Confirmar pedido'}</button>
            </div>
          </form>
        )}
        {pedidosReembolso.length > 0 && (
          <div>
            <h3>Solicitações de reembolso</h3>
            <ul>{pedidosReembolso.map((p) => <li key={p.id}>{formatarData(p.criadoEm)}: {ROTULO_REEMBOLSO[p.status] ?? p.status}, {p.motivo}</li>)}</ul>
          </div>
        )}
      </section>

      {props.gerar3d && <section className="card pn-pilha">
        <h2>Créditos de 3D</h2>
        <p>Saldo: <strong>{saldo.total}</strong> ({saldo.boasVindas} de boas-vindas e {saldo.pack} comprados).</p>
        {props.acesso === 'liberado' && <Link href="/painel/creditos" className="btn btn-secondary">Ver lotes e histórico de créditos</Link>}
        {props.extrato.length > 0 && (
          <details>
            <summary>Extrato recente</summary>
            <ul>{props.extrato.map((m) => <li key={m.id}>{formatarData(m.criadoEm)}: {m.quantidade > 0 ? '+' : ''}{m.quantidade} {m.quantidade === 1 || m.quantidade === -1 ? 'crédito' : 'créditos'} ({ROTULO_MOVIMENTO[m.tipo] ?? m.tipo})</li>)}</ul>
          </details>
        )}
        {cobrancaPack ? (
          cobrancaPack.status === 'paga' ? (
            <p>Créditos adicionados ao saldo. <button type="button" className="btn btn-secondary" onClick={() => setCobrancaPack(null)}>Comprar outro pacote</button></p>
          ) : (
            <div className="pn-pilha">
              <h3>Pague o pacote com Pix</h3>
              {cobrancaPack.brCodeImagemBase64 && <img className="pn-qr" alt="QR Code do Pix" width={160} height={160} src={cobrancaPack.brCodeImagemBase64.startsWith('data:') ? cobrancaPack.brCodeImagemBase64 : `data:image/png;base64,${cobrancaPack.brCodeImagemBase64}`} />}
              <div className="pn-linha">
                {cobrancaPack.brCode && <button type="button" className="btn btn-secondary" onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(cobrancaPack.brCode!);
                    setCopiadoPack(true);
                    setTimeout(() => setCopiadoPack(false), 3000);
                  } catch {
                    setAviso({ tipo: 'erro', texto: 'Não foi possível copiar o código Pix.' });
                  }
                }}>{copiadoPack ? 'Código Pix copiado!' : 'Copiar código Pix'}</button>}
                {props.ehModoTeste && <button type="button" className="btn btn-secondary" disabled={carregando} onClick={handleSimularPagamentoPack}>Simular pagamento do pacote</button>}
                <button type="button" className="btn btn-secondary" disabled={carregando} onClick={() => setCobrancaPack(null)}>Escolher outro pacote</button>
              </div>
            </div>
          )
        ) : (
          <div className="pn-pilha">
            <div className="form-group">
              <label htmlFor="pacote-creditos">Pacote de créditos</label>
              <select id="pacote-creditos" value={packSelecionado} onChange={(e) => setPackSelecionado(Number(e.target.value))}>
                {LISTA_PACKS_CREDITOS.map((p) => <option key={p.quantidade} value={p.quantidade}>{p.quantidade} {p.quantidade === 1 ? 'crédito' : 'créditos'} por {formatarMoeda(p.precoCentavos)}</option>)}
              </select>
            </div>
            <button type="button" className="btn btn-primary" disabled={carregando} onClick={handleComprarPack}>{carregando ? 'Processando...' : 'Comprar pacote com Pix'}</button>
          </div>
        )}
      </section>}
    </div>
  );
}
