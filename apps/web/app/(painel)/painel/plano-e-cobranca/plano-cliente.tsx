'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';

interface PlanoInfo {
  id: string;
  nome: string;
  precoCentavos: number;
  limiteArmacoes: number | null;
  creditosInclusos: number;
}

interface CobrancaItem {
  id: string;
  tipo: string;
  status: string;
  forma: string;
  valorCentavos: number;
  criadoEm: string | Date;
  pagaEm?: string | Date | null;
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
    periodoInicio?: string | Date | null;
    periodoFim?: string | Date | null;
    proximaCobrancaEm?: string | Date | null;
    foraDoArEm?: string | Date | null;
  } | null;
  planoId: string | null;
  status: string;
  acesso: string;
  proximaCobrancaEm: string | null;
  saldo: {
    plano: number;
    pack: number;
    total: number;
  };
  cobrancas: CobrancaItem[];
  pedidosReembolso: PedidoReembolsoItem[];
  extrato: MovimentoCreditoItem[];
  produtosDaLoja: number;
  reembolsoElegivel: boolean;
  textoPoliticaReembolso: string;
  ehModoTeste: boolean;
}

interface PackOpcao {
  quantidade: number;
  precoCentavos: number;
  desconto: string;
}

const PACKS: PackOpcao[] = [
  { quantidade: 1, precoCentavos: 990, desconto: 'Avulso' },
  { quantidade: 5, precoCentavos: 4703, desconto: '5% de desconto' },
  { quantidade: 10, precoCentavos: 8910, desconto: '10% de desconto' },
  { quantidade: 20, precoCentavos: 16830, desconto: '15% de desconto' },
  { quantidade: 50, precoCentavos: 39600, desconto: '20% de desconto' },
  { quantidade: 100, precoCentavos: 74250, desconto: '25% de desconto' },
];

const PLANOS_DISPONIVEIS: PlanoInfo[] = [
  {
    id: 'essencial',
    nome: 'Essencial',
    precoCentavos: 19900,
    limiteArmacoes: 20,
    creditosInclusos: 20,
  },
  {
    id: 'profissional',
    nome: 'Profissional',
    precoCentavos: 29900,
    limiteArmacoes: 60,
    creditosInclusos: 60,
  },
  {
    id: 'rede',
    nome: 'Rede',
    precoCentavos: 49900,
    limiteArmacoes: 150,
    creditosInclusos: 150,
  },
  {
    id: 'ilimitado',
    nome: 'Ilimitado',
    precoCentavos: 79900,
    limiteArmacoes: null,
    creditosInclusos: 200,
  },
];

function formatarMoeda(centavos: number): string {
  const reais = (centavos / 100).toFixed(2).replace('.', ',');
  return `R$ ${reais}`;
}

function formatarData(data: string | Date | null | undefined): string {
  if (!data) return '';
  const d = typeof data === 'string' ? new Date(data) : data;
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

export function PlanoCliente(props: EstadoPlanoProps) {
  const [saldo, setSaldo] = useState(props.saldo);
  const [statusAssinatura, setStatusAssinatura] = useState(props.status);
  const [planoAtualId, setPlanoAtualId] = useState(props.planoId || 'essencial');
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
    PLANOS_DISPONIVEIS.find((p) => p.id === planoAtualId) || PLANOS_DISPONIVEIS[0];

  const handleTrocarPlano = async (novoPlanoId: string) => {
    if (novoPlanoId === planoAtualId) return;
    const confirmou = window.confirm(
      `Deseja realmente alterar sua assinatura para o plano ${
        PLANOS_DISPONIVEIS.find((p) => p.id === novoPlanoId)?.nome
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

      setPlanoAtualId(novoPlanoId);
      setAviso({
        tipo: 'sucesso',
        texto: `Plano alterado para ${
          PLANOS_DISPONIVEIS.find((p) => p.id === novoPlanoId)?.nome
        } com sucesso.`,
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

      setCobrancaPack(dados.cobranca);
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

  return (
    <div
      style={{
        width: '100%',
        maxWidth: 720,
        margin: '0 auto',
        padding: '8px 0',
        boxSizing: 'border-box',
      }}
    >
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: '1.75rem', marginBottom: 4 }}>Plano e cobrança</h1>
        <p className="text-muted" style={{ margin: 0, fontSize: '0.9375rem' }}>
          Gerencie sua assinatura, créditos de modelos 3D e histórico de pagamentos.
        </p>
      </div>

      {aviso && (
        <div
          className={aviso.tipo === 'sucesso' ? 'alert-success' : 'alert-error'}
          role="alert"
        >
          {aviso.texto}
        </div>
      )}

      {/* 1. Plano Atual e Status */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: 12,
            marginBottom: 16,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
              <h2 style={{ fontSize: '1.375rem', margin: 0 }}>Plano {planoAtual.nome}</h2>
              <span
                style={{
                  display: 'inline-block',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: '9999px',
                  backgroundColor: rotuloAtual.fundo,
                  color: rotuloAtual.cor,
                }}
              >
                {rotuloAtual.texto}
              </span>
            </div>
            <p style={{ margin: 0, fontSize: '1.125rem', fontWeight: 600, color: 'var(--action)' }}>
              {formatarMoeda(planoAtual.precoCentavos)}/mês
            </p>
          </div>

          <div>
            {statusAssinatura === 'aguardando_pagamento' && (
              <Link href="/painel/contratar" className="btn btn-primary" style={{ fontSize: '0.875rem' }}>
                Concluir pagamento
              </Link>
            )}

            {statusAssinatura === 'ativa' && (
              <button
                type="button"
                className="btn btn-secondary btn-cancelar"
                style={{ fontSize: '0.875rem' }}
                disabled={carregando}
                onClick={handleCancelar}
              >
                Cancelar no fim do ciclo
              </button>
            )}

            {statusAssinatura === 'cancelamento_agendado' && (
              <button
                type="button"
                className="btn btn-primary"
                style={{ fontSize: '0.875rem' }}
                disabled={carregando}
                onClick={handleReativar}
              >
                Reativar assinatura
              </button>
            )}
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: 12,
            paddingTop: 12,
            borderTop: '1px solid var(--border)',
            fontSize: '0.875rem',
          }}
        >
          <div>
            <span style={{ color: 'var(--muted)', display: 'block', marginBottom: 2 }}>
              Limite do catálogo:
            </span>
            <strong>
              {planoAtual.limiteArmacoes ? `${planoAtual.limiteArmacoes} armações` : 'Ilimitadas'}
            </strong>
          </div>

          <div>
            <span style={{ color: 'var(--muted)', display: 'block', marginBottom: 2 }}>
              Próxima cobrança:
            </span>
            <strong>
              {props.proximaCobrancaEm ? formatarData(props.proximaCobrancaEm) : 'Não agendada'}
            </strong>
          </div>

          <div>
            <span style={{ color: 'var(--muted)', display: 'block', marginBottom: 2 }}>
              Armações cadastradas:
            </span>
            <strong>{props.produtosDaLoja}</strong>
          </div>
        </div>
      </div>

      {/* 2. Trocar de Plano */}
      <div className="card" style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: '1.25rem', marginBottom: 6 }}>Alterar plano</h2>
        <p className="text-muted" style={{ fontSize: '0.875rem', marginBottom: 16 }}>
          Escolha o plano adequado para a quantidade de modelos no seu catálogo.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {PLANOS_DISPONIVEIS.map((plano) => {
            const ehAtual = plano.id === planoAtualId;
            const ultrapassaLimite =
              plano.limiteArmacoes !== null && props.produtosDaLoja > plano.limiteArmacoes;

            return (
              <div
                key={plano.id}
                style={{
                  border: ehAtual ? '2px solid var(--action)' : '1px solid var(--border)',
                  borderRadius: 'var(--radius-control)',
                  padding: 14,
                  backgroundColor: ehAtual ? 'var(--surface-subtle)' : 'var(--surface)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 6,
                    flexWrap: 'wrap',
                    gap: 8,
                  }}
                >
                  <div>
                    <strong style={{ fontSize: '1rem', marginRight: 8 }}>{plano.nome}</strong>
                    <span style={{ fontSize: '0.875rem', color: 'var(--muted)' }}>
                      {plano.limiteArmacoes ? `Até ${plano.limiteArmacoes} armações` : 'Armações ilimitadas'}
                    </span>
                  </div>
                  <span style={{ fontWeight: 700, fontSize: '0.9375rem', color: 'var(--action)' }}>
                    {formatarMoeda(plano.precoCentavos)}/mês
                  </span>
                </div>

                {ultrapassaLimite && !ehAtual && (
                  <div
                    style={{
                      fontSize: '0.8125rem',
                      color: '#B42338',
                      backgroundColor: '#FDECEF',
                      padding: '6px 10px',
                      borderRadius: 4,
                      marginBottom: 8,
                    }}
                  >
                    Atenção: sua ótica possui {props.produtosDaLoja} armações cadastradas. O plano {plano.nome} tem limite de {plano.limiteArmacoes}.
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 6 }}>
                  {ehAtual ? (
                    <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--muted)' }}>
                      Plano atual
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ fontSize: '0.8125rem', padding: '6px 14px', minHeight: 34 }}
                      disabled={carregando}
                      onClick={() => handleTrocarPlano(plano.id)}
                    >
                      Mudar para o plano {plano.nome}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Saldo de Creditos 3D */}
      <div className="card" style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: '1.25rem', marginBottom: 6 }}>Saldo de créditos 3D</h2>
        <p className="text-muted" style={{ fontSize: '0.875rem', marginBottom: 16 }}>
          Cada crédito permite gerar uma experiência interativa em 3D e provador virtual para uma armação.
        </p>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
            gap: 12,
            marginBottom: 16,
          }}
        >
          <div
            style={{
              padding: 14,
              borderRadius: 'var(--radius-control)',
              backgroundColor: 'var(--surface-subtle)',
              border: '1px solid var(--border)',
            }}
          >
            <span style={{ fontSize: '0.8125rem', color: 'var(--muted)', display: 'block', marginBottom: 4 }}>
              Saldo total
            </span>
            <strong style={{ fontSize: '1.5rem', color: 'var(--action)' }}>{saldo.total}</strong>
          </div>

          <div
            style={{
              padding: 14,
              borderRadius: 'var(--radius-control)',
              backgroundColor: 'var(--surface-subtle)',
              border: '1px solid var(--border)',
            }}
          >
            <span style={{ fontSize: '0.8125rem', color: 'var(--muted)', display: 'block', marginBottom: 4 }}>
              Créditos do plano
            </span>
            <strong style={{ fontSize: '1.5rem' }}>{saldo.plano}</strong>
            <span style={{ fontSize: '0.75rem', color: 'var(--muted)', display: 'block', marginTop: 2 }}>
              Renovados a cada ciclo
            </span>
          </div>

          <div
            style={{
              padding: 14,
              borderRadius: 'var(--radius-control)',
              backgroundColor: 'var(--surface-subtle)',
              border: '1px solid var(--border)',
            }}
          >
            <span style={{ fontSize: '0.8125rem', color: 'var(--muted)', display: 'block', marginBottom: 4 }}>
              Créditos de packs
            </span>
            <strong style={{ fontSize: '1.5rem' }}>{saldo.pack}</strong>
            <span style={{ fontSize: '0.75rem', color: 'var(--muted)', display: 'block', marginTop: 2 }}>
              Não expiram no fim do ciclo
            </span>
          </div>
        </div>

        {/* Extrato de creditos */}
        <h3 style={{ fontSize: '1rem', marginTop: 20, marginBottom: 10 }}>Extrato de movimentações</h3>
        {props.extrato.length === 0 ? (
          <p style={{ fontSize: '0.875rem', color: 'var(--muted)', margin: 0 }}>
            Nenhuma movimentação de crédito registrada até o momento.
          </p>
        ) : (
          <div style={{ width: '100%', overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: '0.8125rem',
                textAlign: 'left',
              }}
            >
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)' }}>
                  <th style={{ padding: '8px 6px', color: 'var(--muted)' }}>Data</th>
                  <th style={{ padding: '8px 6px', color: 'var(--muted)' }}>Origem</th>
                  <th style={{ padding: '8px 6px', color: 'var(--muted)' }}>Tipo</th>
                  <th style={{ padding: '8px 6px', color: 'var(--muted)', textAlign: 'right' }}>
                    Qtd
                  </th>
                </tr>
              </thead>
              <tbody>
                {props.extrato.map((m) => {
                  const ehPositivo = m.quantidade > 0;
                  return (
                    <tr key={m.id} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '8px 6px' }}>{formatarData(m.criadoEm)}</td>
                      <td style={{ padding: '8px 6px' }}>{m.origem === 'pack' ? 'Pack' : 'Plano'}</td>
                      <td style={{ padding: '8px 6px' }}>{m.tipo}</td>
                      <td
                        style={{
                          padding: '8px 6px',
                          textAlign: 'right',
                          fontWeight: 700,
                          color: ehPositivo ? '#176843' : '#B42338',
                        }}
                      >
                        {ehPositivo ? `+${m.quantidade}` : m.quantidade}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 4. Comprar Pack de Creditos */}
      <div className="card" style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: '1.25rem', marginBottom: 6 }}>Comprar pack de créditos</h2>
        <p className="text-muted" style={{ fontSize: '0.875rem', marginBottom: 16 }}>
          Adquira pacotes de créditos avulsos que não expiram no fim do ciclo mensal.
        </p>

        {cobrancaPack ? (
          <div
            style={{
              padding: 16,
              borderRadius: 'var(--radius-control)',
              backgroundColor: 'var(--surface-subtle)',
              border: '1px solid var(--border)',
            }}
          >
            {cobrancaPack.status === 'paga' ? (
              <div className="alert-success" style={{ margin: 0, textAlign: 'center' }}>
                Créditos adicionados com sucesso ao seu saldo.
              </div>
            ) : (
              <div>
                <p style={{ fontSize: '0.875rem', textAlign: 'center', marginBottom: 12 }}>
                  Pague com Pix para receber seus créditos imediatamente.
                </p>

                {cobrancaPack.brCodeImagemBase64 && (
                  <div
                    style={{
                      maxWidth: 180,
                      margin: '0 auto 12px auto',
                      backgroundColor: '#FFFFFF',
                      padding: 10,
                      borderRadius: 8,
                      border: '1px solid var(--border)',
                    }}
                  >
                    <img
                      src={
                        cobrancaPack.brCodeImagemBase64.startsWith('data:')
                          ? cobrancaPack.brCodeImagemBase64
                          : `data:image/png;base64,${cobrancaPack.brCodeImagemBase64}`
                      }
                      alt="QR Code do Pix"
                      width={160}
                      height={160}
                      style={{ maxWidth: '100%', height: 'auto', display: 'block' }}
                    />
                  </div>
                )}

                {cobrancaPack.brCode && (
                  <div style={{ marginBottom: 12 }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-block"
                      style={{ fontSize: '0.875rem' }}
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(cobrancaPack.brCode!);
                          setCopiadoPack(true);
                          setTimeout(() => setCopiadoPack(false), 3000);
                        } catch {}
                      }}
                    >
                      {copiadoPack ? 'Código Pix copiado!' : 'Copiar código Pix'}
                    </button>
                  </div>
                )}

                {props.ehModoTeste && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-block"
                    style={{ fontSize: '0.8125rem', marginTop: 8 }}
                    disabled={carregando}
                    onClick={handleSimularPagamentoPack}
                  >
                    Simular pagamento do pack
                  </button>
                )}

                <button
                  type="button"
                  style={{
                    display: 'block',
                    margin: '12px auto 0 auto',
                    background: 'none',
                    border: 'none',
                    color: 'var(--muted)',
                    fontSize: '0.8125rem',
                    cursor: 'pointer',
                  }}
                  onClick={() => setCobrancaPack(null)}
                >
                  Voltar para lista de packs
                </button>
              </div>
            )}
          </div>
        ) : (
          <div>
            <div style={{ width: '100%', overflowX: 'auto', WebkitOverflowScrolling: 'touch', marginBottom: 16 }}>
              <table
                style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  fontSize: '0.875rem',
                  textAlign: 'left',
                }}
              >
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border)' }}>
                    <th style={{ padding: '8px 6px', color: 'var(--muted)' }}>Créditos</th>
                    <th style={{ padding: '8px 6px', color: 'var(--muted)' }}>Valor</th>
                    <th style={{ padding: '8px 6px', color: 'var(--muted)' }}>Desconto</th>
                    <th style={{ padding: '8px 6px', textAlign: 'right' }}>Escolher</th>
                  </tr>
                </thead>
                <tbody>
                  {PACKS.map((pk) => (
                    <tr
                      key={pk.quantidade}
                      style={{
                        borderBottom: '1px solid var(--border)',
                        backgroundColor:
                          packSelecionado === pk.quantidade ? 'var(--surface-subtle)' : 'transparent',
                      }}
                    >
                      <td style={{ padding: '8px 6px', fontWeight: 600 }}>
                        {pk.quantidade} {pk.quantidade === 1 ? 'crédito' : 'créditos'}
                      </td>
                      <td style={{ padding: '8px 6px' }}>{formatarMoeda(pk.precoCentavos)}</td>
                      <td style={{ padding: '8px 6px', color: 'var(--muted)' }}>{pk.desconto}</td>
                      <td style={{ padding: '8px 6px', textAlign: 'right' }}>
                        <input
                          type="radio"
                          name="pack_escolhido"
                          checked={packSelecionado === pk.quantidade}
                          onChange={() => setPackSelecionado(pk.quantidade)}
                          aria-label={`Pacote de ${pk.quantidade} ${pk.quantidade === 1 ? 'crédito' : 'créditos'}`}
                          style={{ cursor: 'pointer' }}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <button
              type="button"
              className="btn btn-primary btn-block"
              disabled={carregando}
              onClick={handleComprarPack}
            >
              {carregando ? 'Gerando Pix...' : `Comprar pack de ${packSelecionado} créditos com Pix`}
            </button>
          </div>
        )}
      </div>

      {/* 5. Historico de Cobrancas */}
      <div className="card" style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: '1.25rem', marginBottom: 6 }}>Histórico de cobranças</h2>
        <p className="text-muted" style={{ fontSize: '0.875rem', marginBottom: 16 }}>
          Cobranças emitidas para mensalidades e compra de pacotes.
        </p>

        {cobrancas.length === 0 ? (
          <p style={{ fontSize: '0.875rem', color: 'var(--muted)', margin: 0 }}>
            Nenhuma cobrança registrada.
          </p>
        ) : (
          <div style={{ width: '100%', overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: '0.8125rem',
                textAlign: 'left',
              }}
            >
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)' }}>
                  <th style={{ padding: '8px 6px', color: 'var(--muted)' }}>Data</th>
                  <th style={{ padding: '8px 6px', color: 'var(--muted)' }}>Tipo</th>
                  <th style={{ padding: '8px 6px', color: 'var(--muted)' }}>Forma</th>
                  <th style={{ padding: '8px 6px', color: 'var(--muted)' }}>Valor</th>
                  <th style={{ padding: '8px 6px', color: 'var(--muted)', textAlign: 'right' }}>
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {cobrancas.map((c) => (
                  <tr key={c.id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '8px 6px' }}>{formatarData(c.criadoEm)}</td>
                    <td style={{ padding: '8px 6px' }}>
                      {c.tipo === 'mensalidade' ? 'Mensalidade' : 'Pack de créditos'}
                    </td>
                    <td style={{ padding: '8px 6px', textTransform: 'capitalize' }}>{c.forma}</td>
                    <td style={{ padding: '8px 6px' }}>{formatarMoeda(c.valorCentavos)}</td>
                    <td style={{ padding: '8px 6px', textAlign: 'right' }}>
                      <span
                        style={{
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          padding: '2px 6px',
                          borderRadius: 4,
                          backgroundColor: c.status === 'paga' ? '#E8F5EE' : '#FFF4DC',
                          color: c.status === 'paga' ? '#176843' : '#855600',
                        }}
                      >
                        {c.status === 'paga' ? 'Paga' : c.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 6. Politica de Reembolso */}
      <div className="card" style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: '1.25rem', marginBottom: 8 }}>Política de reembolso</h2>
        <p style={{ fontSize: '0.9375rem', color: 'var(--text)', lineHeight: 1.5, marginBottom: 16 }}>
          {props.textoPoliticaReembolso}
        </p>

        {reembolsoElegivel && (
          <div>
            {!mostrarModalReembolso ? (
              <button
                type="button"
                className="btn btn-secondary"
                style={{ fontSize: '0.875rem' }}
                onClick={() => setMostrarModalReembolso(true)}
              >
                Pedir reembolso
              </button>
            ) : (
              <form
                onSubmit={handlePedirReembolso}
                style={{
                  padding: 14,
                  backgroundColor: 'var(--surface-subtle)',
                  borderRadius: 'var(--radius-control)',
                  border: '1px solid var(--border)',
                }}
              >
                <label
                  htmlFor="motivo-reembolso"
                  style={{ display: 'block', fontSize: '0.875rem', marginBottom: 6 }}
                >
                  Motivo da solicitação de reembolso:
                </label>
                <textarea
                  id="motivo-reembolso"
                  rows={3}
                  value={motivoReembolso}
                  onChange={(e) => setMotivoReembolso(e.target.value)}
                  placeholder="Descreva o motivo da sua solicitação..."
                  style={{ width: '100%', marginBottom: 12 }}
                  required
                />
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ fontSize: '0.8125rem' }}
                    onClick={() => setMostrarModalReembolso(false)}
                    disabled={carregando}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    style={{ fontSize: '0.8125rem' }}
                    disabled={carregando}
                  >
                    {carregando ? 'Enviando...' : 'Confirmar pedido'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {pedidosReembolso.length > 0 && (
          <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
            <h3 style={{ fontSize: '0.9375rem', marginBottom: 8 }}>Solicitações de reembolso</h3>
            {pedidosReembolso.map((p) => (
              <div
                key={p.id}
                style={{
                  fontSize: '0.8125rem',
                  padding: '8px 10px',
                  backgroundColor: 'var(--surface-subtle)',
                  borderRadius: 'var(--radius-control)',
                  marginBottom: 6,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span>{formatarData(p.criadoEm)}</span>
                  <strong style={{ textTransform: 'capitalize' }}>{p.status}</strong>
                </div>
                <p style={{ margin: 0, color: 'var(--muted)' }}>{p.motivo}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
