'use client';

import React, { useEffect, useState } from 'react';
import type {
  EmpresaDetalheInterno,
  EmpresaResumoInterno,
  StatusEmpresa,
} from '@provotica/db';

type FiltroStatus = 'todas' | 'ativa' | 'em_teste' | 'suspensa';

interface MarcaForm {
  nome: string;
  cnpj: string;
}

interface ContaFormState {
  nome: string;
  razaoSocial: string;
  cnpj: string;
  plano: string;
  status: StatusEmpresa;
  precoArmacaoReais: string;
  precoProvaReais: string;
  formaCobranca: string;
  limiteArmacoesMes: string;
  limiteProvasMes: string;
  limiteReqMin: string;
  maxMarcas: string;
  mostrarSeloProvotica: boolean;
  contratoAssinadoEm: string;
  dpaAssinadoEm: string;
  marcas: MarcaForm[];
}

const TABS: Array<{ id: FiltroStatus; label: string }> = [
  { id: 'todas', label: 'Todas' },
  { id: 'ativa', label: 'Ativas' },
  { id: 'em_teste', label: 'Em teste' },
  { id: 'suspensa', label: 'Suspensas' },
];

function formatarNumero(valor: number): string {
  return new Intl.NumberFormat('pt-BR').format(valor);
}

function centavosParaTexto(centavos: number | null): string {
  if (centavos === null || centavos === undefined) return '';
  return (centavos / 100).toFixed(2).replace('.', ',');
}

function textoParaCentavos(texto: string): number | null {
  const limpo = texto.trim().replace(/^R\$\s*/i, '').replace(/\./g, '').replace(',', '.');
  if (!limpo) return null;
  const num = Number(limpo);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100);
}

function rotuloStatus(status: StatusEmpresa): { texto: string; classe: string } {
  switch (status) {
    case 'ativa':
      return { texto: 'Ativa', classe: 'int-pill-ok' };
    case 'em_teste':
      return { texto: 'Em teste', classe: 'int-pill-warn' };
    case 'limite_atingido':
      return { texto: 'Limite atingido', classe: 'int-pill-bad' };
    case 'suspensa':
      return { texto: 'Suspensa', classe: 'int-pill-bad' };
  }
}

function formVazio(): ContaFormState {
  return {
    nome: '',
    razaoSocial: '',
    cnpj: '',
    plano: 'Sandbox',
    status: 'em_teste',
    precoArmacaoReais: '',
    precoProvaReais: '',
    formaCobranca: 'Faturado, boleto',
    limiteArmacoesMes: '20',
    limiteProvasMes: '0',
    limiteReqMin: '',
    maxMarcas: '1',
    mostrarSeloProvotica: true,
    contratoAssinadoEm: '',
    dpaAssinadoEm: '',
    marcas: [{ nome: '', cnpj: '' }],
  };
}

function empresaParaForm(empresa: EmpresaDetalheInterno): ContaFormState {
  return {
    nome: empresa.nome,
    razaoSocial: empresa.razaoSocial ?? '',
    cnpj: empresa.cnpj ?? '',
    plano: empresa.plano,
    status: empresa.status,
    precoArmacaoReais: centavosParaTexto(empresa.precoArmacaoCentavos),
    precoProvaReais: centavosParaTexto(empresa.precoProvaCentavos),
    formaCobranca: empresa.formaCobranca,
    limiteArmacoesMes: String(empresa.limiteArmacoesMes),
    limiteProvasMes: String(empresa.limiteProvasMes),
    limiteReqMin: empresa.limiteReqMin !== null ? String(empresa.limiteReqMin) : '',
    maxMarcas: String(empresa.maxMarcas),
    mostrarSeloProvotica: empresa.mostrarSeloProvotica,
    contratoAssinadoEm: empresa.contratoAssinadoEm ?? '',
    dpaAssinadoEm: empresa.dpaAssinadoEm ?? '',
    marcas:
      empresa.marcas.length > 0
        ? empresa.marcas.map((m) => ({ nome: m.nome, cnpj: m.cnpj ?? '' }))
        : [],
  };
}

function formParaPayload(form: ContaFormState) {
  return {
    nome: form.nome.trim(),
    razaoSocial: form.razaoSocial.trim() || null,
    cnpj: form.cnpj.trim() || null,
    plano: form.plano.trim() || 'Sandbox',
    status: form.status,
    precoArmacaoCentavos: textoParaCentavos(form.precoArmacaoReais),
    precoProvaCentavos: textoParaCentavos(form.precoProvaReais),
    formaCobranca: form.formaCobranca.trim() || 'Faturado, boleto',
    limiteArmacoesMes: Number(form.limiteArmacoesMes || 0),
    limiteProvasMes: Number(form.limiteProvasMes || 0),
    limiteReqMin: form.limiteReqMin.trim() ? Number(form.limiteReqMin) : null,
    maxMarcas: Math.max(1, Number(form.maxMarcas || 1)),
    mostrarSeloProvotica: form.mostrarSeloProvotica,
    contratoAssinadoEm: form.contratoAssinadoEm.trim() || null,
    dpaAssinadoEm: form.dpaAssinadoEm.trim() || null,
    marcas: form.marcas
      .filter((m) => m.nome.trim().length > 0)
      .map((m) => ({ nome: m.nome.trim(), cnpj: m.cnpj.trim() || null })),
  };
}

export function ContasEmpresaCliente({
  empresasIniciais,
}: {
  empresasIniciais: EmpresaResumoInterno[];
}) {
  const [empresas, setEmpresas] = useState<EmpresaResumoInterno[]>(empresasIniciais);
  const [busca, setBusca] = useState('');
  const [filtroStatus, setFiltroStatus] = useState<FiltroStatus>('todas');
  const [carregandoLista, setCarregandoLista] = useState(false);

  const [selecionadaId, setSelecionadaId] = useState<string | null>(
    empresasIniciais[0]?.id ?? null,
  );
  const [detalhe, setDetalhe] = useState<EmpresaDetalheInterno | null>(null);
  const [formEdicao, setFormEdicao] = useState<ContaFormState | null>(null);

  const [criandoNova, setCriandoNova] = useState(false);
  const [formNova, setFormNova] = useState<ContaFormState>(formVazio);

  const [salvando, setSalvando] = useState(false);
  const [mensagem, setMensagem] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(
    null,
  );

  async function recarregarLista(buscaAtual: string, statusAtual: FiltroStatus) {
    setCarregandoLista(true);
    try {
      const params = new URLSearchParams();
      if (buscaAtual.trim()) params.set('busca', buscaAtual.trim());
      if (statusAtual !== 'todas') params.set('status', statusAtual);
      const res = await fetch(`/api/interno/contas?${params.toString()}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setMensagem({ tipo: 'erro', texto: data.erro || 'Erro ao carregar contas' });
        return;
      }
      const data = await res.json();
      setEmpresas(data.empresas ?? []);
    } finally {
      setCarregandoLista(false);
    }
  }

  async function carregarDetalhe(id: string) {
    const res = await fetch(`/api/interno/contas/${id}`, { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    if (data.empresa) {
      setDetalhe(data.empresa);
      setFormEdicao(empresaParaForm(data.empresa));
    }
  }

  useEffect(() => {
    if (selecionadaId) {
      carregarDetalhe(selecionadaId);
    } else {
      setDetalhe(null);
      setFormEdicao(null);
    }
  }, [selecionadaId]);

  async function handleFiltrarStatus(novoStatus: FiltroStatus) {
    setFiltroStatus(novoStatus);
    await recarregarLista(busca, novoStatus);
  }

  async function handleBuscarSubmit(e: React.FormEvent) {
    e.preventDefault();
    await recarregarLista(busca, filtroStatus);
  }

  async function handleCriarNova(e: React.FormEvent) {
    e.preventDefault();
    setSalvando(true);
    setMensagem(null);
    try {
      const res = await fetch('/api/interno/contas', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(formParaPayload(formNova)),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMensagem({ tipo: 'erro', texto: data.erro || 'Erro ao criar conta' });
        return;
      }
      setMensagem({ tipo: 'ok', texto: `Conta "${data.empresa.nome}" criada com sucesso.` });
      setCriandoNova(false);
      setFormNova(formVazio());
      await recarregarLista(busca, filtroStatus);
      setSelecionadaId(data.empresa.id);
    } finally {
      setSalvando(false);
    }
  }

  async function handleSalvarEdicao(e: React.FormEvent) {
    e.preventDefault();
    if (!detalhe || !formEdicao) return;
    setSalvando(true);
    setMensagem(null);
    try {
      const res = await fetch(`/api/interno/contas/${detalhe.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(formParaPayload(formEdicao)),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMensagem({ tipo: 'erro', texto: data.erro || 'Erro ao salvar conta' });
        return;
      }
      setDetalhe(data.empresa);
      setFormEdicao(empresaParaForm(data.empresa));
      setMensagem({ tipo: 'ok', texto: 'Alterações salvas e registradas na auditoria.' });
      await recarregarLista(busca, filtroStatus);
    } finally {
      setSalvando(false);
    }
  }

  async function handleAlternarSuspensao() {
    if (!detalhe) return;
    const acao = detalhe.status === 'suspensa' ? 'reativar' : 'suspender';
    setSalvando(true);
    setMensagem(null);
    try {
      const res = await fetch(`/api/interno/contas/${detalhe.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ acao }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMensagem({ tipo: 'erro', texto: data.erro || 'Erro ao alterar status' });
        return;
      }
      setDetalhe(data.empresa);
      setFormEdicao(empresaParaForm(data.empresa));
      setMensagem({
        tipo: 'ok',
        texto:
          acao === 'suspender'
            ? 'Conta suspensa e registrada na auditoria.'
            : 'Conta reativada e registrada na auditoria.',
      });
      await recarregarLista(busca, filtroStatus);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <>
      <div className="int-topo">
        <h1>Contas empresa</h1>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setCriandoNova((v) => !v);
            setMensagem(null);
          }}
        >
          {criandoNova ? 'Fechar formulário' : '+ Nova conta'}
        </button>
      </div>

      {mensagem && (
        <div
          role={mensagem.tipo === 'erro' ? 'alert' : 'status'}
          className={mensagem.tipo === 'erro' ? 'alert-error' : 'alert-success'}
          style={{ marginBottom: 0 }}
        >
          {mensagem.texto}
        </div>
      )}

      {criandoNova && (
        <form className="int-card form-stack" onSubmit={handleCriarNova}>
          <h2 style={{ margin: 0 }}>Nova conta de Empresa</h2>
          <div className="int-grid-3">
            <div className="int-campo">
              <label htmlFor="nova-nome">Nome da Empresa *</label>
              <input
                id="nova-nome"
                type="text"
                required
                value={formNova.nome}
                onChange={(e) => setFormNova({ ...formNova, nome: e.target.value })}
                placeholder="Ex.: Rede Exemplo de Óticas"
              />
            </div>
            <div className="int-campo">
              <label htmlFor="nova-plano">Plano</label>
              <input
                id="nova-plano"
                type="text"
                value={formNova.plano}
                onChange={(e) => setFormNova({ ...formNova, plano: e.target.value })}
                placeholder="Ex.: Rede, negociado"
              />
            </div>
            <div className="int-campo">
              <label htmlFor="nova-status">Status inicial</label>
              <select
                id="nova-status"
                value={formNova.status}
                onChange={(e) =>
                  setFormNova({ ...formNova, status: e.target.value as StatusEmpresa })
                }
              >
                <option value="ativa">Ativa</option>
                <option value="em_teste">Em teste</option>
                <option value="suspensa">Suspensa</option>
              </select>
            </div>
          </div>

          <div className="int-grid-3">
            <div className="int-campo">
              <label htmlFor="nova-preco-arm">Preço por armação gerada (R$)</label>
              <input
                id="nova-preco-arm"
                type="text"
                value={formNova.precoArmacaoReais}
                onChange={(e) =>
                  setFormNova({ ...formNova, precoArmacaoReais: e.target.value })
                }
                placeholder="Vazio = negociado"
              />
            </div>
            <div className="int-campo">
              <label htmlFor="nova-preco-prova">Preço por prova (R$)</label>
              <input
                id="nova-preco-prova"
                type="text"
                value={formNova.precoProvaReais}
                onChange={(e) =>
                  setFormNova({ ...formNova, precoProvaReais: e.target.value })
                }
                placeholder="Vazio = negociado"
              />
            </div>
            <div className="int-campo">
              <label htmlFor="nova-cobranca">Forma de cobrança</label>
              <input
                id="nova-cobranca"
                type="text"
                value={formNova.formaCobranca}
                onChange={(e) =>
                  setFormNova({ ...formNova, formaCobranca: e.target.value })
                }
              />
            </div>
          </div>

          <div className="int-grid-3">
            <div className="int-campo">
              <label htmlFor="nova-lim-arm">Limite de armações no mês</label>
              <input
                id="nova-lim-arm"
                type="number"
                min={0}
                value={formNova.limiteArmacoesMes}
                onChange={(e) =>
                  setFormNova({ ...formNova, limiteArmacoesMes: e.target.value })
                }
              />
            </div>
            <div className="int-campo">
              <label htmlFor="nova-lim-prov">Limite de provas no mês</label>
              <input
                id="nova-lim-prov"
                type="number"
                min={0}
                value={formNova.limiteProvasMes}
                onChange={(e) =>
                  setFormNova({ ...formNova, limiteProvasMes: e.target.value })
                }
              />
            </div>
            <div className="int-campo">
              <label htmlFor="nova-req-min">Limite de chamadas por minuto</label>
              <input
                id="nova-req-min"
                type="number"
                min={1}
                value={formNova.limiteReqMin}
                onChange={(e) => setFormNova({ ...formNova, limiteReqMin: e.target.value })}
                placeholder="A definir"
              />
            </div>
          </div>

          <div className="int-acoes">
            <button type="submit" className="btn btn-primary" disabled={salvando}>
              {salvando ? 'Criando...' : 'Criar conta'}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setCriandoNova(false)}
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      <div className="int-filtros">
        <form onSubmit={handleBuscarSubmit} className="int-busca">
          <input
            type="text"
            aria-label="Buscar conta"
            placeholder="Buscar conta por nome, CNPJ ou plano"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </form>

        <div className="int-tabs" role="tablist" aria-label="Filtrar por status">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filtroStatus === tab.id}
              className={`int-tab ${filtroStatus === tab.id ? 'on' : ''}`}
              onClick={() => handleFiltrarStatus(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="int-card int-card-tabela">
        <table className="int-tabela">
          <thead>
            <tr>
              <th>Empresa</th>
              <th>Plano</th>
              <th>Armações no mês</th>
              <th>Provas no mês</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {empresas.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ textAlign: 'center', color: '#566087', padding: 28 }}>
                  {carregandoLista
                    ? 'Carregando contas...'
                    : 'Nenhuma conta encontrada para este filtro.'}
                </td>
              </tr>
            ) : (
              empresas.map((emp) => {
                const badge = rotuloStatus(emp.status);
                const qtdMarcas = Math.max(emp.totalMarcas, emp.maxMarcas);
                return (
                  <tr
                    key={emp.id}
                    className={emp.id === selecionadaId ? 'selecionada' : ''}
                    onClick={() => setSelecionadaId(emp.id)}
                  >
                    <td>
                      <strong>{emp.nome}</strong>
                      <div className="int-sub">
                        {qtdMarcas} {qtdMarcas === 1 ? 'marca' : 'marcas'}
                      </div>
                    </td>
                    <td>
                      <span className="int-pill int-pill-line">{emp.plano}</span>
                    </td>
                    <td>
                      {formatarNumero(emp.armacoesUsadasMes)} /{' '}
                      {formatarNumero(emp.limiteArmacoesMes)}
                    </td>
                    <td>
                      {emp.limiteProvasMes > 0
                        ? `${formatarNumero(emp.provasUsadasMes)} / ${formatarNumero(emp.limiteProvasMes)}`
                        : formatarNumero(emp.provasUsadasMes)}
                    </td>
                    <td>
                      <span className={`int-pill ${badge.classe}`}>{badge.texto}</span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {detalhe && formEdicao && (
        <form className="int-card form-stack" onSubmit={handleSalvarEdicao}>
          <div className="int-topo">
            <h2 style={{ margin: 0 }}>{detalhe.nome}</h2>
            <span className={`int-pill ${rotuloStatus(detalhe.status).classe}`}>
              {rotuloStatus(detalhe.status).texto}
            </span>
          </div>

          <div className="int-grid-3">
            <div className="int-campo">
              <label htmlFor="ed-preco-arm">Preço por armação gerada (R$)</label>
              <input
                id="ed-preco-arm"
                type="text"
                value={formEdicao.precoArmacaoReais}
                onChange={(e) =>
                  setFormEdicao({ ...formEdicao, precoArmacaoReais: e.target.value })
                }
                placeholder="R$ [negociado]"
              />
            </div>
            <div className="int-campo">
              <label htmlFor="ed-preco-prova">Preço por prova (R$)</label>
              <input
                id="ed-preco-prova"
                type="text"
                value={formEdicao.precoProvaReais}
                onChange={(e) =>
                  setFormEdicao({ ...formEdicao, precoProvaReais: e.target.value })
                }
                placeholder="R$ [negociado]"
              />
            </div>
            <div className="int-campo">
              <label htmlFor="ed-cobranca">Forma de cobrança</label>
              <input
                id="ed-cobranca"
                type="text"
                value={formEdicao.formaCobranca}
                onChange={(e) =>
                  setFormEdicao({ ...formEdicao, formaCobranca: e.target.value })
                }
              />
            </div>
          </div>

          <div className="int-grid-3">
            <div className="int-campo">
              <label htmlFor="ed-lim-arm">Limite de armações no mês</label>
              <input
                id="ed-lim-arm"
                type="number"
                min={0}
                value={formEdicao.limiteArmacoesMes}
                onChange={(e) =>
                  setFormEdicao({ ...formEdicao, limiteArmacoesMes: e.target.value })
                }
              />
            </div>
            <div className="int-campo">
              <label htmlFor="ed-lim-prov">Limite de provas no mês</label>
              <input
                id="ed-lim-prov"
                type="number"
                min={0}
                value={formEdicao.limiteProvasMes}
                onChange={(e) =>
                  setFormEdicao({ ...formEdicao, limiteProvasMes: e.target.value })
                }
              />
            </div>
            <div className="int-campo">
              <label htmlFor="ed-req-min">Limite de chamadas por minuto</label>
              <input
                id="ed-req-min"
                type="number"
                min={1}
                value={formEdicao.limiteReqMin}
                onChange={(e) =>
                  setFormEdicao({ ...formEdicao, limiteReqMin: e.target.value })
                }
                placeholder="[a definir]"
              />
            </div>
          </div>

          <div className="int-grid-3">
            <div className="int-campo">
              <label htmlFor="ed-max-marcas">Marcas e CNPJs (limite)</label>
              <input
                id="ed-max-marcas"
                type="number"
                min={1}
                value={formEdicao.maxMarcas}
                onChange={(e) => setFormEdicao({ ...formEdicao, maxMarcas: e.target.value })}
              />
            </div>
            <div className="int-campo">
              <label htmlFor="ed-selo">Selo &ldquo;tecnologia Provótica&rdquo;</label>
              <select
                id="ed-selo"
                value={formEdicao.mostrarSeloProvotica ? 'visivel' : 'oculto'}
                onChange={(e) =>
                  setFormEdicao({
                    ...formEdicao,
                    mostrarSeloProvotica: e.target.value === 'visivel',
                  })
                }
              >
                <option value="visivel">Visível</option>
                <option value="oculto">Oculto</option>
              </select>
            </div>
            <div className="int-campo">
              <label htmlFor="ed-plano">Plano</label>
              <input
                id="ed-plano"
                type="text"
                value={formEdicao.plano}
                onChange={(e) => setFormEdicao({ ...formEdicao, plano: e.target.value })}
              />
            </div>
          </div>

          <div className="int-grid-2">
            <div className="int-campo">
              <label htmlFor="ed-contrato">Contrato assinado em</label>
              <input
                id="ed-contrato"
                type="text"
                placeholder="AAAA-MM-DD"
                value={formEdicao.contratoAssinadoEm}
                onChange={(e) =>
                  setFormEdicao({ ...formEdicao, contratoAssinadoEm: e.target.value })
                }
              />
            </div>
            <div className="int-campo">
              <label htmlFor="ed-dpa">DPA assinado em</label>
              <input
                id="ed-dpa"
                type="text"
                placeholder="AAAA-MM-DD"
                value={formEdicao.dpaAssinadoEm}
                onChange={(e) =>
                  setFormEdicao({ ...formEdicao, dpaAssinadoEm: e.target.value })
                }
              />
            </div>
          </div>

          <div className="int-campo">
            <div className="int-topo">
              <label>Marcas e CNPJs vinculados</label>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ minHeight: 36, padding: '6px 12px', fontSize: 13 }}
                onClick={() =>
                  setFormEdicao({
                    ...formEdicao,
                    marcas: [...formEdicao.marcas, { nome: '', cnpj: '' }],
                  })
                }
              >
                + Adicionar marca
              </button>
            </div>
            <div className="int-marcas-lista">
              {formEdicao.marcas.map((marca, idx) => (
                <div key={idx} className="int-marca-linha">
                  <input
                    type="text"
                    placeholder="Nome da marca"
                    value={marca.nome}
                    onChange={(e) => {
                      const novas = [...formEdicao.marcas];
                      novas[idx] = { ...novas[idx], nome: e.target.value };
                      setFormEdicao({ ...formEdicao, marcas: novas });
                    }}
                  />
                  <input
                    type="text"
                    placeholder="CNPJ (opcional)"
                    value={marca.cnpj}
                    onChange={(e) => {
                      const novas = [...formEdicao.marcas];
                      novas[idx] = { ...novas[idx], cnpj: e.target.value };
                      setFormEdicao({ ...formEdicao, marcas: novas });
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ minHeight: 40, padding: '6px 12px', fontSize: 13 }}
                    onClick={() => {
                      const novas = formEdicao.marcas.filter((_, i) => i !== idx);
                      setFormEdicao({ ...formEdicao, marcas: novas });
                    }}
                  >
                    Remover
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="int-acoes">
            <button type="submit" className="btn btn-primary" disabled={salvando}>
              {salvando ? 'Salvando...' : 'Salvar conta'}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-cancelar"
              disabled={salvando}
              onClick={handleAlternarSuspensao}
            >
              {detalhe.status === 'suspensa' ? 'Reativar' : 'Suspender'}
            </button>
          </div>
        </form>
      )}
    </>
  );
}
