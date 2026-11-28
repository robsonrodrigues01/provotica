'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  TIPOS_PRODUTO,
  PUBLICOS,
  FINALIDADES_UPLOAD,
  formatarReais,
  parseReais,
  type FinalidadeUpload,
} from '@provotica/shared';

export interface ProdutoFormDados {
  id?: string;
  marca?: string;
  nome?: string;
  tipo?: string | null;
  publico?: string | null;
  precoCentavos?: number | null;
  descontoPercentual?: number | null;
  descricao?: string | null;
  corArmacao?: string | null;
  corLente?: string | null;
  material?: string | null;
  medidaFrenteMm?: number | null;
  medidaHasteMm?: number | null;
  medidaPonteMm?: number | null;
  fotoFrenteChave?: string | null;
  urlFotoFrente?: string | null;
  fotoLadoChave?: string | null;
  urlFotoLado?: string | null;
  glbChave?: string | null;
  urlGlb?: string | null;
  glbTamanhoBytes?: number | null;
  fotosExtras?: Array<{ chave: string; url?: string | null; ordem?: number }>;
}


interface ArquivoEstado {
  chave: string | null;
  previewUrl: string | null;
  status: 'ocioso' | 'enviando' | 'ok' | 'erro';
  mensagemErro?: string;
  nomeArquivo?: string;
}

interface FotoExtraItem {
  idLocal: string;
  chave: string;
  previewUrl: string;
  status: 'ocioso' | 'enviando' | 'ok' | 'erro';
  mensagemErro?: string;
}

export function ProdutoForm({ produtoInicial }: { produtoInicial: ProdutoFormDados & { id: string } }) {

  // Campos de texto e valores
  const [marca, setMarca] = useState(produtoInicial?.marca || '');
  const [nome, setNome] = useState(produtoInicial?.nome || '');
  const [valor, setValor] = useState(
    produtoInicial?.precoCentavos !== null &&
      produtoInicial?.precoCentavos !== undefined
      ? formatarReais(produtoInicial.precoCentavos)
      : ''
  );
  const [desconto, setDesconto] = useState(
    produtoInicial?.descontoPercentual !== null &&
      produtoInicial?.descontoPercentual !== undefined
      ? String(produtoInicial.descontoPercentual)
      : ''
  );
  const [tipo, setTipo] = useState(produtoInicial?.tipo || '');
  const [publico, setPublico] = useState(produtoInicial?.publico || '');
  const [descricao, setDescricao] = useState(produtoInicial?.descricao || '');
  const [corArmacao, setCorArmacao] = useState(produtoInicial?.corArmacao || '');
  const [corLente, setCorLente] = useState(produtoInicial?.corLente || '');
  const [material, setMaterial] = useState(produtoInicial?.material || '');
  const [medidaFrente, setMedidaFrente] = useState(
    produtoInicial?.medidaFrenteMm !== null &&
      produtoInicial?.medidaFrenteMm !== undefined
      ? String(produtoInicial.medidaFrenteMm)
      : ''
  );
  const [medidaHaste, setMedidaHaste] = useState(
    produtoInicial?.medidaHasteMm !== null &&
      produtoInicial?.medidaHasteMm !== undefined
      ? String(produtoInicial.medidaHasteMm)
      : ''
  );
  const [medidaPonte, setMedidaPonte] = useState(
    produtoInicial?.medidaPonteMm !== null &&
      produtoInicial?.medidaPonteMm !== undefined
      ? String(produtoInicial.medidaPonteMm)
      : ''
  );

  // Estados de arquivos
  const [fotoFrente, setFotoFrente] = useState<ArquivoEstado>({
    chave: produtoInicial?.fotoFrenteChave || null,
    previewUrl: produtoInicial?.urlFotoFrente || null,
    status: produtoInicial?.fotoFrenteChave ? 'ok' : 'ocioso',
  });

  const [fotoLado, setFotoLado] = useState<ArquivoEstado>({
    chave: produtoInicial?.fotoLadoChave || null,
    previewUrl: produtoInicial?.urlFotoLado || null,
    status: produtoInicial?.fotoLadoChave ? 'ok' : 'ocioso',
  });

  const [glb, setGlb] = useState<ArquivoEstado>({
    chave: produtoInicial?.glbChave || null,
    previewUrl: null,
    status: produtoInicial?.glbChave ? 'ok' : 'ocioso',
    nomeArquivo: produtoInicial?.glbChave ? 'modelo-3d.glb' : undefined,
  });

  const [fotosExtras, setFotosExtras] = useState<FotoExtraItem[]>(
    (produtoInicial?.fotosExtras || []).map((f, idx) => ({
      idLocal: `extra-${idx}-${f.chave}`,
      chave: f.chave,
      previewUrl: f.url || '',
      status: 'ok',
    }))
  );

  // Estados de envio e validacao
  const [salvando, setSalvando] = useState(false);
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [erros, setErros] = useState<Record<string, string>>({});

  async function uploadArquivo(
    file: File,
    finalidade: FinalidadeUpload
  ): Promise<{ chave: string; previewUrl: string }> {
    const config = FINALIDADES_UPLOAD[finalidade];
    if (!config) {
      throw new Error('Finalidade de upload desconhecida');
    }

    let contentType = file.type;
    const nomeArquivo = file.name.toLowerCase();

    if (finalidade === 'glb' || nomeArquivo.endsWith('.glb')) {
      contentType = 'model/gltf-binary';
    } else if (!contentType) {
      if (nomeArquivo.endsWith('.png')) contentType = 'image/png';
      else if (nomeArquivo.endsWith('.webp')) contentType = 'image/webp';
      else if (nomeArquivo.endsWith('.jpg') || nomeArquivo.endsWith('.jpeg')) {
        contentType = 'image/jpeg';
      }
    }

    if (!config.mimes.includes(contentType)) {
      throw new Error(
        `Tipo de arquivo não permitido. Permitidos: ${config.extensoes.join(', ')}`
      );
    }

    if (file.size > config.limiteBytes) {
      const mb = Math.round(config.limiteBytes / (1024 * 1024));
      throw new Error(`Arquivo excede o limite de ${mb} MB`);
    }

    const resSolicitar = await fetch('/api/upload/solicitar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        finalidade,
        contentType,
        tamanho: file.size,
      }),
    });

    if (!resSolicitar.ok) {
      const errData = await resSolicitar.json().catch(() => ({}));
      throw new Error(errData.erro || 'Falha ao solicitar autorização de envio');
    }

    const { chave, upload } = await resSolicitar.json();

    const uploadUrl = upload.url.startsWith('http')
      ? upload.url
      : `${window.location.origin}${upload.url}`;

    const headers: Record<string, string> = { ...(upload.headers || {}) };
    if (!headers['Content-Type'] && !headers['content-type']) {
      headers['Content-Type'] = contentType;
    }

    const resUpload = await fetch(uploadUrl, {
      method: upload.method || 'PUT',
      headers,
      body: file,
    });

    if (!resUpload.ok) {
      throw new Error(`Falha no upload do arquivo (status ${resUpload.status})`);
    }

    const previewUrl = finalidade === 'glb' ? '' : URL.createObjectURL(file);
    return { chave, previewUrl };
  }

  async function handleSelecionarFotoFrente(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;

    setFotoFrente({
      chave: null,
      previewUrl: URL.createObjectURL(file),
      status: 'enviando',
      nomeArquivo: file.name,
    });
    setErros((prev) => ({ ...prev, fotoFrenteChave: '' }));

    try {
      const { chave, previewUrl } = await uploadArquivo(file, 'foto_frente');
      setFotoFrente({
        chave,
        previewUrl,
        status: 'ok',
        nomeArquivo: file.name,
      });
    } catch (err: any) {
      setFotoFrente((prev) => ({
        ...prev,
        status: 'erro',
        mensagemErro: err?.message || 'Falha no envio da foto',
      }));
    }
  }

  async function handleSelecionarFotoLado(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;

    setFotoLado({
      chave: null,
      previewUrl: URL.createObjectURL(file),
      status: 'enviando',
      nomeArquivo: file.name,
    });
    setErros((prev) => ({ ...prev, fotoLadoChave: '' }));

    try {
      const { chave, previewUrl } = await uploadArquivo(file, 'foto_lado');
      setFotoLado({
        chave,
        previewUrl,
        status: 'ok',
        nomeArquivo: file.name,
      });
    } catch (err: any) {
      setFotoLado((prev) => ({
        ...prev,
        status: 'erro',
        mensagemErro: err?.message || 'Falha no envio da foto',
      }));
    }
  }

  async function handleSelecionarGlb(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setGlb({
      chave: null,
      previewUrl: null,
      status: 'enviando',
      nomeArquivo: file.name,
    });
    setErros((prev) => ({ ...prev, glbChave: '' }));

    try {
      const { chave } = await uploadArquivo(file, 'glb');
      setGlb({
        chave,
        previewUrl: null,
        status: 'ok',
        nomeArquivo: file.name,
      });
    } catch (err: any) {
      setGlb((prev) => ({
        ...prev,
        status: 'erro',
        mensagemErro: err?.message || 'Falha no envio do arquivo 3D',
      }));
    }
  }

  async function handleAdicionarFotoExtra(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (fotosExtras.length >= 8) {
      alert('Limite de 8 fotos diversas já atingido.');
      return;
    }

    const tempId = `temp-${Date.now()}`;
    const novoItem: FotoExtraItem = {
      idLocal: tempId,
      chave: '',
      previewUrl: URL.createObjectURL(file),
      status: 'enviando',
    };

    setFotosExtras((prev) => [...prev, novoItem]);

    try {
      const { chave, previewUrl } = await uploadArquivo(file, 'foto_extra');
      setFotosExtras((prev) =>
        prev.map((item) =>
          item.idLocal === tempId
            ? { ...item, chave, previewUrl, status: 'ok' }
            : item
        )
      );
    } catch (err: any) {
      setFotosExtras((prev) =>
        prev.map((item) =>
          item.idLocal === tempId
            ? {
                ...item,
                status: 'erro',
                mensagemErro: err?.message || 'Falha no envio',
              }
            : item
        )
      );
    }
  }

  function handleRemoverFotoExtra(idLocal: string) {
    setFotosExtras((prev) => prev.filter((item) => item.idLocal !== idLocal));
  }

  function handleRemoverGlb() {
    setGlb({
      chave: null,
      previewUrl: null,
      status: 'ocioso',
      nomeArquivo: undefined,
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErroGeral(null);
    setErros({});

    // Validacao preliminar de uploads em andamento
    if (
      fotoFrente.status === 'enviando' ||
      fotoLado.status === 'enviando' ||
      glb.status === 'enviando' ||
      fotosExtras.some((f) => f.status === 'enviando')
    ) {
      setErroGeral('Aguarde a conclusão do envio dos arquivos antes de salvar.');
      return;
    }

    if (!fotoFrente.chave) {
      setErros((prev) => ({
        ...prev,
        fotoFrenteChave: 'Foto de frente é obrigatória',
      }));
      return;
    }

    if (!fotoLado.chave) {
      setErros((prev) => ({
        ...prev,
        fotoLadoChave: 'Foto de lado é obrigatória',
      }));
      return;
    }

    setSalvando(true);

    const payload: any = {
      marca: marca.trim(),
      nome: nome.trim(),
      tipo: tipo || null,
      publico: publico || null,
      descricao: descricao.trim() || null,
      corArmacao: corArmacao.trim() || null,
      corLente: corLente.trim() || null,
      material: material.trim() || null,
      fotoFrenteChave: fotoFrente.chave,
      fotoLadoChave: fotoLado.chave,
      glbChave: glb.chave || null,
      fotosExtras: fotosExtras
        .filter((f) => f.status === 'ok' && f.chave)
        .map((f, i) => ({ chave: f.chave, ordem: i })),
    };

    if (valor.trim()) {
      payload.valor = valor.trim();
      payload.preco = valor.trim();
      const cents = parseReais(valor.trim());
      if (cents !== null) {
        payload.precoCentavos = cents;
      }
    } else {
      payload.precoCentavos = null;
      payload.preco = null;
      payload.valor = null;
    }

    if (desconto.trim()) {
      payload.descontoPercentual = parseInt(desconto.trim(), 10);
    } else {
      payload.descontoPercentual = null;
    }

    if (medidaFrente.trim()) {
      payload.medidaFrenteMm = parseFloat(medidaFrente.trim().replace(',', '.'));
    } else {
      payload.medidaFrenteMm = null;
    }

    if (medidaHaste.trim()) {
      payload.medidaHasteMm = parseFloat(medidaHaste.trim().replace(',', '.'));
    } else {
      payload.medidaHasteMm = null;
    }

    if (medidaPonte.trim()) {
      payload.medidaPonteMm = parseFloat(medidaPonte.trim().replace(',', '.'));
    } else {
      payload.medidaPonteMm = null;
    }

    try {
      const res = await fetch(`/api/produtos/${produtoInicial.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.status === 409) {
        setErroGeral('Não foi possível salvar a armação');
        setSalvando(false);
        return;
      }

      if (res.status === 422) {
        const data = await res.json().catch(() => ({}));
        setErros(data.erros || {});
        setErroGeral(
          data.erros?.geral ||
            'Existem campos com erros. Por favor, verifique os campos destacados.'
        );
        setSalvando(false);
        return;
      }

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(
          data.erro ||
            data.mensagem ||
            'Falha ao salvar a armação. Tente novamente.'
        );
      }

      window.location.href = '/painel/armacoes';
    } catch (err: any) {
      setErroGeral(err?.message || 'Erro inesperado ao salvar a armação');
      setSalvando(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="pn-pagina pn-editar-armacao" noValidate>
      <header className="pn-linha pn-espalhar">
        <div>
          <Link href="/painel/armacoes">Voltar para Armações</Link>
          <h1>Editar armação</h1>
          <p className="text-muted">Atualize os dados e as fotos de {produtoInicial.nome}.</p>
        </div>
        <div className="pn-linha">
          <Link href="/painel/armacoes" className="btn btn-secondary">Cancelar</Link>
          <button type="submit" className="btn btn-primary" disabled={salvando}>{salvando ? 'Salvando...' : 'Salvar alterações'}</button>
        </div>
      </header>
      {erroGeral && (
        <div className="alert-error" role="alert">
          {erroGeral}
        </div>
      )}


      <aside className="card pn-pilha pn-guia-cadastro">
        <h2>Armação nova? Cadastre pelo celular.</h2>
        <p>Use a câmera guiada para tirar as cinco fotos. Esta tela serve para editar uma armação existente.</p>
        <Link href="/painel/armacoes" className="btn pn-btn-lima">Ir para o cadastro guiado</Link>
      </aside>

      <div className="pn-grade pn-grade-cobranca">
        <div className="pn-pilha">
          <section className="card form-stack">
            <h2>Dados da armação</h2>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="campo-marca">Marca *</label>
                <input
                  id="campo-marca"
                  type="text"
                  value={marca}
                  onChange={(e) => setMarca(e.target.value)}
                  placeholder="Ex: Ray-Ban, Oakley, Mormaii"
                  required
                />
                {erros.marca && (
                  <span className="text-error" style={{ fontSize: '0.8125rem' }}>
                    {erros.marca}
                  </span>
                )}
              </div>

              <div className="form-group">
                <label htmlFor="campo-nome">Nome do modelo *</label>
                <input
                  id="campo-nome"
                  type="text"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex: Aviator Classic RB3025"
                  required
                />
                {erros.nome && (
                  <span className="text-error" style={{ fontSize: '0.8125rem' }}>
                    {erros.nome}
                  </span>
                )}
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="campo-valor">Valor (R$)</label>
                <input
                  id="campo-valor"
                  type="text"
                  value={valor}
                  onChange={(e) => setValor(e.target.value)}
                  placeholder="Ex: 580,00 ou 1.250,50"
                />
                {erros.precoCentavos && (
                  <span className="text-error" style={{ fontSize: '0.8125rem' }}>
                    {erros.precoCentavos}
                  </span>
                )}
              </div>

              <div className="form-group">
                <label htmlFor="campo-desconto">Desconto (%)</label>
                <input
                  id="campo-desconto"
                  type="number"
                  min="0"
                  max="100"
                  value={desconto}
                  onChange={(e) => setDesconto(e.target.value)}
                  placeholder="Ex: 15"
                />
                {erros.descontoPercentual && (
                  <span className="text-error" style={{ fontSize: '0.8125rem' }}>
                    {erros.descontoPercentual}
                  </span>
                )}
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="campo-tipo">Tipo</label>
                <select
                  id="campo-tipo"
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value)}
                >
                  <option value="">Selecione o tipo</option>
                  {TIPOS_PRODUTO.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.rotulo}
                    </option>
                  ))}
                </select>
                {erros.tipo && (
                  <span className="text-error" style={{ fontSize: '0.8125rem' }}>
                    {erros.tipo}
                  </span>
                )}
              </div>

              <div className="form-group">
                <label htmlFor="campo-publico">Público</label>
                <select
                  id="campo-publico"
                  value={publico}
                  onChange={(e) => setPublico(e.target.value)}
                >
                  <option value="">Selecione o público</option>
                  {PUBLICOS.map((p) => (
                    <option key={p} value={p}>
                      {p.charAt(0).toUpperCase() + p.slice(1)}
                    </option>
                  ))}
                </select>
                {erros.publico && (
                  <span className="text-error" style={{ fontSize: '0.8125rem' }}>
                    {erros.publico}
                  </span>
                )}
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="campo-descricao">Descrição</label>
              <textarea
                id="campo-descricao"
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                placeholder="Detalhes sobre a armação, design, acabamento e diferenciais..."
              />
              {erros.descricao && (
                <span className="text-error" style={{ fontSize: '0.8125rem' }}>
                  {erros.descricao}
                </span>
              )}
            </div>
          </section>
          <section className="card form-stack">
            <h2>Especificações e medidas</h2>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="campo-cor-armacao">Cor da armação</label>
                <input
                  id="campo-cor-armacao"
                  type="text"
                  value={corArmacao}
                  onChange={(e) => setCorArmacao(e.target.value)}
                  placeholder="Ex: Dourado polido"
                />
                {erros.corArmacao && (
                  <span className="text-error" style={{ fontSize: '0.8125rem' }}>
                    {erros.corArmacao}
                  </span>
                )}
              </div>

              <div className="form-group">
                <label htmlFor="campo-cor-lente">Cor da lente</label>
                <input
                  id="campo-cor-lente"
                  type="text"
                  value={corLente}
                  onChange={(e) => setCorLente(e.target.value)}
                  placeholder="Ex: Verde G-15"
                />
                {erros.corLente && (
                  <span className="text-error" style={{ fontSize: '0.8125rem' }}>
                    {erros.corLente}
                  </span>
                )}
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="campo-material">Material</label>
              <input
                id="campo-material"
                type="text"
                value={material}
                onChange={(e) => setMaterial(e.target.value)}
                placeholder="Ex: Acetato, Metal, Titânio"
              />
              {erros.material && (
                <span className="text-error" style={{ fontSize: '0.8125rem' }}>
                  {erros.material}
                </span>
              )}
            </div>

            <div>
              <span
                className="text-muted"
                style={{
                  fontSize: '0.8125rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                  display: 'block',
                  marginBottom: 8,
                }}
              >
                Medidas da armação em milímetros (mm)
              </span>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                  gap: 12,
                }}
              >
                <div className="form-group">
                  <label htmlFor="campo-frente" style={{ fontSize: '0.8125rem' }}>
                    Frente (mm)
                  </label>
                  <input
                    id="campo-frente"
                    type="text"
                    value={medidaFrente}
                    onChange={(e) => setMedidaFrente(e.target.value)}
                    placeholder="Ex: 140"
                  />
                  {erros.medidaFrenteMm && (
                    <span className="text-error" style={{ fontSize: '0.8125rem' }}>
                      {erros.medidaFrenteMm}
                    </span>
                  )}
                </div>

                <div className="form-group">
                  <label htmlFor="campo-haste" style={{ fontSize: '0.8125rem' }}>
                    Haste (mm)
                  </label>
                  <input
                    id="campo-haste"
                    type="text"
                    value={medidaHaste}
                    onChange={(e) => setMedidaHaste(e.target.value)}
                    placeholder="Ex: 145"
                  />
                  {erros.medidaHasteMm && (
                    <span className="text-error" style={{ fontSize: '0.8125rem' }}>
                      {erros.medidaHasteMm}
                    </span>
                  )}
                </div>

                <div className="form-group">
                  <label htmlFor="campo-ponte" style={{ fontSize: '0.8125rem' }}>
                    Ponte (mm)
                  </label>
                  <input
                    id="campo-ponte"
                    type="text"
                    value={medidaPonte}
                    onChange={(e) => setMedidaPonte(e.target.value)}
                    placeholder="Ex: 14"
                  />
                  {erros.medidaPonteMm && (
                    <span className="text-error" style={{ fontSize: '0.8125rem' }}>
                      {erros.medidaPonteMm}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </section>
          <section className="card form-stack">
            <h2>Fotos principais</h2>

            <div className="form-row">
              {/* Foto de frente */}
              <div className="form-group">
                <label htmlFor="foto-frente">
                  Foto de frente *{' '}
                  <span className="text-muted" style={{ fontWeight: 400 }}>
                    (fundo branco)
                  </span>
                </label>
                <div className="upload-dropzone" style={{ position: 'relative' }}>
                  {fotoFrente.previewUrl ? (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <img
                        src={fotoFrente.previewUrl}
                        alt="Pré-visualização da foto de frente"
                        style={{
                          maxHeight: 120,
                          maxWidth: '100%',
                          objectFit: 'contain',
                          borderRadius: 'var(--radius-control)',
                        }}
                      />
                      <span
                        className="text-action"
                        style={{ fontSize: '0.8125rem', fontWeight: 600 }}
                      >
                        Trocar imagem
                      </span>
                    </div>
                  ) : (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      <span style={{ fontSize: '0.9375rem', fontWeight: 600 }}>
                        Selecionar foto de frente
                      </span>
                      <span className="text-muted" style={{ fontSize: '0.8125rem' }}>
                        JPG, PNG ou WEBP até 5 MB
                      </span>
                    </div>
                  )}

                  <input
                    id="foto-frente"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleSelecionarFotoFrente}
                    style={{
                      position: 'absolute',
                      inset: 0,
                      opacity: 0,
                      cursor: 'pointer',
                      width: '100%',
                      height: '100%',
                    }}
                  />
                </div>

                {fotoFrente.status === 'enviando' && (
                  <span className="text-muted" style={{ fontSize: '0.8125rem' }}>
                    Enviando foto de frente...
                  </span>
                )}
                {fotoFrente.status === 'ok' && (
                  <span className="text-success" style={{ fontSize: '0.8125rem' }}>
                    Foto enviada com sucesso
                  </span>
                )}
                {fotoFrente.status === 'erro' && (
                  <span className="text-error" style={{ fontSize: '0.8125rem' }}>
                    {fotoFrente.mensagemErro}
                  </span>
                )}
                {erros.fotoFrenteChave && (
                  <span className="text-error" style={{ fontSize: '0.8125rem' }}>
                    {erros.fotoFrenteChave}
                  </span>
                )}
              </div>

              {/* Foto de lado */}
              <div className="form-group">
                <label htmlFor="foto-lado">
                  Foto de lado *{' '}
                  <span className="text-muted" style={{ fontWeight: 400 }}>
                    (fundo branco)
                  </span>
                </label>
                <div className="upload-dropzone" style={{ position: 'relative' }}>
                  {fotoLado.previewUrl ? (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <img
                        src={fotoLado.previewUrl}
                        alt="Pré-visualização da foto de lado"
                        style={{
                          maxHeight: 120,
                          maxWidth: '100%',
                          objectFit: 'contain',
                          borderRadius: 'var(--radius-control)',
                        }}
                      />
                      <span
                        className="text-action"
                        style={{ fontSize: '0.8125rem', fontWeight: 600 }}
                      >
                        Trocar imagem
                      </span>
                    </div>
                  ) : (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      <span style={{ fontSize: '0.9375rem', fontWeight: 600 }}>
                        Selecionar foto de lado
                      </span>
                      <span className="text-muted" style={{ fontSize: '0.8125rem' }}>
                        JPG, PNG ou WEBP até 5 MB
                      </span>
                    </div>
                  )}

                  <input
                    id="foto-lado"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleSelecionarFotoLado}
                    style={{
                      position: 'absolute',
                      inset: 0,
                      opacity: 0,
                      cursor: 'pointer',
                      width: '100%',
                      height: '100%',
                    }}
                  />
                </div>

                {fotoLado.status === 'enviando' && (
                  <span className="text-muted" style={{ fontSize: '0.8125rem' }}>
                    Enviando foto de lado...
                  </span>
                )}
                {fotoLado.status === 'ok' && (
                  <span className="text-success" style={{ fontSize: '0.8125rem' }}>
                    Foto enviada com sucesso
                  </span>
                )}
                {fotoLado.status === 'erro' && (
                  <span className="text-error" style={{ fontSize: '0.8125rem' }}>
                    {fotoLado.mensagemErro}
                  </span>
                )}
                {erros.fotoLadoChave && (
                  <span className="text-error" style={{ fontSize: '0.8125rem' }}>
                    {erros.fotoLadoChave}
                  </span>
                )}
              </div>
            </div>
          </section>
          <section className="card form-stack">
            <h2>Fotos extras</h2>
            <div className="form-group">
              <label>
                Fotos diversas{' '}
                <span className="text-muted" style={{ fontWeight: 400 }}>
                  (opcional, até 8 fotos adicionais)
                </span>
              </label>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                {fotosExtras.map((f, idx) => (
                  <div
                    key={f.idLocal}
                    style={{
                      position: 'relative',
                      width: 88,
                      height: 88,
                      borderRadius: 'var(--radius-control)',
                      border: '1px solid var(--border)',
                      overflow: 'hidden',
                      backgroundColor: 'var(--surface-subtle)',
                    }}
                  >
                    <img
                      src={f.previewUrl}
                      alt={`Foto extra ${idx + 1}`}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoverFotoExtra(f.idLocal)}
                      style={{
                        position: 'absolute',
                        top: 4,
                        right: 4,
                        background: 'rgba(0,0,0,0.7)',
                        color: '#fff',
                        border: 'none',
                        borderRadius: '50%',
                        width: 22,
                        height: 22,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '12px',
                        cursor: 'pointer',
                      }}
                      title="Remover foto"
                    >
                      X
                    </button>
                  </div>
                ))}

                {fotosExtras.length < 8 && (
                  <div
                    className="upload-dropzone"
                    style={{
                      width: 88,
                      height: 88,
                      position: 'relative',
                      padding: 8,
                      boxSizing: 'border-box',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '1.25rem',
                        fontWeight: 700,
                        color: 'var(--action)',
                      }}
                    >
                      +
                    </span>
                    <span
                      className="text-muted"
                      style={{ fontSize: '0.6875rem', textAlign: 'center' }}
                    >
                      Mais foto
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleAdicionarFotoExtra}
                      style={{
                        position: 'absolute',
                        inset: 0,
                        opacity: 0,
                        cursor: 'pointer',
                        width: '100%',
                        height: '100%',
                      }}
                    />
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
        <div className="pn-pilha">
          <section className="card form-stack">
            <h2>Modelo 3D</h2>

            {/* Modelo 3D GLB */}
            <div className="form-group">
              <label htmlFor="arquivo-glb">
                Modelo 3D GLB{' '}
                <span className="text-muted" style={{ fontWeight: 400 }}>
                  (opcional, até 25 MB, sem GLB o produto entra só com as fotos)
                </span>
              </label>

              <div
                className="upload-dropzone"
                style={{ position: 'relative', textAlign: 'center' }}
              >
                {glb.chave ? (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      width: '100%',
                      gap: 12,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="badge-3d">3D</span>
                      <span style={{ fontSize: '0.9375rem', fontWeight: 600 }}>
                        {glb.nomeArquivo || 'Modelo 3D pronto'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleRemoverGlb}
                      className="btn btn-secondary text-error"
                      style={{ minHeight: 36, padding: '4px 12px', fontSize: '0.8125rem' }}
                    >
                      Remover 3D
                    </button>
                  </div>
                ) : (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    <span style={{ fontSize: '0.9375rem', fontWeight: 600 }}>
                      Selecionar modelo 3D (.glb)
                    </span>
                    <span className="text-muted" style={{ fontSize: '0.8125rem' }}>
                      Arquivo binário glTF (.glb) de até 25 MB
                    </span>
                  </div>
                )}

                {!glb.chave && (
                  <input
                    id="arquivo-glb"
                    type="file"
                    accept=".glb,model/gltf-binary"
                    onChange={handleSelecionarGlb}
                    style={{
                      position: 'absolute',
                      inset: 0,
                      opacity: 0,
                      cursor: 'pointer',
                      width: '100%',
                      height: '100%',
                    }}
                  />
                )}
              </div>

              {glb.status === 'enviando' && (
                <span className="text-muted" style={{ fontSize: '0.8125rem' }}>
                  Enviando arquivo 3D...
                </span>
              )}
              {glb.status === 'ok' && glb.chave && (
                <span className="text-success" style={{ fontSize: '0.8125rem' }}>
                  Modelo 3D vinculado com sucesso
                </span>
              )}
              {glb.status === 'erro' && (
                <span className="text-error" style={{ fontSize: '0.8125rem' }}>
                  {glb.mensagemErro}
                </span>
              )}
              {erros.glbChave && (
                <span className="text-error" style={{ fontSize: '0.8125rem' }}>
                  {erros.glbChave}
                </span>
              )}
            </div>
          </section>
        </div>
      </div>
    </form>
  );
}
