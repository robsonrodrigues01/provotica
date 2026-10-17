'use client';

import React, { useState, useId } from 'react';
import {
  urlCatalogo,
  montarMensagemQueroEste,
  LAYOUTS,
  type LayoutLoja,
  MENSAGEM_PADRAO_QUERO_ESTE,
} from '@provotica/shared';
import { ajustarCorPrincipal, contrasteWcag } from '@provotica/themes';

interface LojaInfo {
  id: string;
  slug: string;
  nome: string;
}

export interface ConfiguracoesIniciais {
  corPrincipal: string;
  layout: string;
  logoChave: string | null;
  urlLogo: string | null;
  freteAtivo: boolean;
  freteTexto: string;
  freteRegiao: string;
  mostrarPreco: boolean;
  mostrarDesconto: boolean;
  mensagemQueroEste: string;
}

interface ConfiguracoesFormProps {
  loja: LojaInfo;
  configuracoesIniciais: ConfiguracoesIniciais;
}

const DESCRICOES_LAYOUT: Record<LayoutLoja, { nome: string; descricao: string }> = {
  classico: {
    nome: 'Clássico',
    descricao: 'Grade tradicional e limpa com foco nos detalhes dos produtos.',
  },
  moderno: {
    nome: 'Moderno',
    descricao: 'Visual contemporâneo com destaque para fotos amplas e estilo.',
  },
  minimalista: {
    nome: 'Minimalista',
    descricao: 'Design enxuto, direto ao ponto e com máxima clareza.',
  },
};

export function ConfiguracoesForm({ loja, configuracoesIniciais }: ConfiguracoesFormProps) {
  // Estado dos campos
  const [logoChave, setLogoChave] = useState<string | null>(configuracoesIniciais.logoChave);
  const [urlLogo, setUrlLogo] = useState<string | null>(configuracoesIniciais.urlLogo);
  const [corPrincipal, setCorPrincipal] = useState<string>(
    configuracoesIniciais.corPrincipal || '#002BFD'
  );
  const [layout, setLayout] = useState<LayoutLoja>(
    (LAYOUTS.includes(configuracoesIniciais.layout as LayoutLoja)
      ? configuracoesIniciais.layout
      : 'classico') as LayoutLoja
  );
  const [mostrarPreco, setMostrarPreco] = useState<boolean>(configuracoesIniciais.mostrarPreco);
  const [mostrarDesconto, setMostrarDesconto] = useState<boolean>(
    configuracoesIniciais.mostrarDesconto
  );
  const [freteAtivo, setFreteAtivo] = useState<boolean>(configuracoesIniciais.freteAtivo);
  const [freteTexto, setFreteTexto] = useState<string>(configuracoesIniciais.freteTexto || '');
  const [freteRegiao, setFreteRegiao] = useState<string>(configuracoesIniciais.freteRegiao || '');
  const [mensagemQueroEste, setMensagemQueroEste] = useState<string>(
    configuracoesIniciais.mensagemQueroEste || MENSAGEM_PADRAO_QUERO_ESTE
  );

  // Estados de controle e feedback
  const [enviandoLogo, setEnviandoLogo] = useState<boolean>(false);
  const [erroLogo, setErroLogo] = useState<string | null>(null);
  const [salvando, setSalvando] = useState<boolean>(false);
  const [mensagemSucesso, setMensagemSucesso] = useState<string | null>(null);
  const [errosPorCampo, setErrosPorCampo] = useState<Record<string, string>>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);

  const fileInputId = useId();

  // Verificacao ao vivo de contraste WCAG da cor principal
  const hexValido = /^#[0-9A-Fa-f]{6}$/.test(corPrincipal.trim());
  let avisoContraste = false;
  let corSugerida = '';

  if (hexValido) {
    try {
      // Testa contra o fundo padrao claro do catalogo (#FAFAF6) e contra o texto do botao (#FFFFFF)
      const cFundo = contrasteWcag(corPrincipal, '#FAFAF6');
      const cTexto = contrasteWcag(corPrincipal, '#FFFFFF');

      if (cFundo < 4.5 || cTexto < 4.5) {
        avisoContraste = true;
        const ref = cFundo < 4.5 ? '#FAFAF6' : '#FFFFFF';
        let ajuste = ajustarCorPrincipal(corPrincipal, ref);
        if (
          contrasteWcag(ajuste.cor, '#FAFAF6') < 4.5 ||
          contrasteWcag(ajuste.cor, '#FFFFFF') < 4.5
        ) {
          const ajusteAlt = ajustarCorPrincipal(corPrincipal, '#FFFFFF');
          if (ajusteAlt.ajustada) {
            ajuste = ajusteAlt;
          }
        }
        corSugerida = ajuste.cor;
      }
    } catch {
      // Ignora erro temporario de calculo
    }
  }

  // Pre-visualizacao ao vivo da mensagem do botao 'Quero este'
  const linkExemplo = `${urlCatalogo(loja.slug)}/modelo-exemplo`;
  const previewMensagem = montarMensagemQueroEste('Óculos Exemplo', linkExemplo, mensagemQueroEste);

  // Manipulador de upload de logo
  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    e.target.value = '';
    setErroLogo(null);

    const mimesPermitidos = ['image/jpeg', 'image/png', 'image/webp'];
    if (!mimesPermitidos.includes(file.type)) {
      setErroLogo('Formato inválido. Use imagem JPEG, PNG ou WEBP (SVG não é permitido).');
      return;
    }

    const maxBytes = 2 * 1024 * 1024; // 2 MB
    if (file.size > maxBytes) {
      setErroLogo('Arquivo excede o limite de 2 MB permitido para logotipo.');
      return;
    }

    setEnviandoLogo(true);

    try {
      // 1. Solicita URL e chave de upload
      const resSolicitar = await fetch('/api/upload/solicitar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          finalidade: 'logo',
          contentType: file.type,
          tamanho: file.size,
        }),
      });

      if (!resSolicitar.ok) {
        const errData = await resSolicitar.json().catch(() => ({}));
        throw new Error(errData.erro || errData.mensagem || 'Falha ao solicitar autorização de upload');
      }

      const { chave, upload } = await resSolicitar.json();

      // 2. Envia o arquivo para a URL de destino
      const uploadUrl = upload.url.startsWith('/')
        ? `${window.location.origin}${upload.url}`
        : upload.url;

      const resUpload = await fetch(uploadUrl, {
        method: upload.method || 'PUT',
        headers: upload.headers || {},
        body: file,
      });

      if (!resUpload.ok) {
        throw new Error('Falha no envio do arquivo para o servidor de armazenamento.');
      }

      setLogoChave(chave);
      setUrlLogo(URL.createObjectURL(file));
    } catch (err: any) {
      setErroLogo(err.message || 'Erro durante upload do logo');
    } finally {
      setEnviandoLogo(false);
    }
  };

  const handleRemoverLogo = () => {
    setLogoChave(null);
    setUrlLogo(null);
    setErroLogo(null);
  };

  // Submissao do formulario
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSalvando(true);
    setMensagemSucesso(null);
    setErroGeral(null);
    setErrosPorCampo({});

    try {
      const payload = {
        corPrincipal: corPrincipal.trim(),
        layout,
        logoChave,
        mostrarPreco,
        mostrarDesconto,
        freteAtivo,
        freteTexto: freteTexto.trim() || null,
        freteRegiao: freteRegiao.trim() || null,
        mensagemQueroEste: mensagemQueroEste.trim(),
      };

      const res = await fetch('/api/configuracoes', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (res.status === 422 && data.erros) {
          setErrosPorCampo(data.erros);
          setErroGeral('Por favor, corrija os erros destacados no formulário.');
        } else {
          setErroGeral(data.erro || data.mensagem || 'Erro ao salvar configurações.');
        }
        return;
      }

      setMensagemSucesso('Configurações salvas com sucesso!');
      if (data.urlLogo !== undefined) {
        setUrlLogo(data.urlLogo);
      }
    } catch (err: any) {
      setErroGeral(err.message || 'Falha de conexão ao salvar configurações.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="form-stack">
      {mensagemSucesso && (
        <div role="status" className="alert-success">
          {mensagemSucesso}
        </div>
      )}

      {erroGeral && (
        <div role="alert" className="alert-error">
          {erroGeral}
        </div>
      )}

      {/* 1. SEÇÃO LOGO */}
      <section className="card form-stack">
        <header>
          <h2 style={{ fontSize: '1.25rem', margin: 0 }}>Logotipo da Ótica</h2>
          <p className="text-muted" style={{ fontSize: '0.875rem', margin: '4px 0 0 0' }}>
            Aparece no topo do catálogo público da sua ótica.
          </p>
        </header>

        <div>
          {urlLogo ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 20,
                flexWrap: 'wrap',
                padding: '16px',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-control)',
                backgroundColor: 'var(--surface-subtle)',
              }}
            >
              <div
                style={{
                  maxWidth: 220,
                  maxHeight: 90,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: '#FFFFFF',
                  padding: 8,
                  borderRadius: 8,
                  border: '1px solid var(--border)',
                }}
              >
                {/* Imagem do logo */}
                <img
                  src={urlLogo}
                  alt={`Logotipo da ${loja.nome}`}
                  style={{
                    maxWidth: '100%',
                    maxHeight: 74,
                    objectFit: 'contain',
                    display: 'block',
                  }}
                />
              </div>

              <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <button
                  type="button"
                  onClick={handleRemoverLogo}
                  className="btn btn-secondary"
                  style={{ minHeight: 38, padding: '6px 16px', fontSize: '0.875rem' }}
                >
                  Remover
                </button>
              </div>
            </div>
          ) : (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                padding: '24px 16px',
                border: '2px dashed var(--control-border)',
                borderRadius: 'var(--radius-control)',
                textAlign: 'center',
                alignItems: 'center',
                backgroundColor: 'var(--surface-subtle)',
              }}
            >
              <p className="text-muted" style={{ margin: 0, fontSize: '0.9375rem' }}>
                Nenhum logotipo selecionado
              </p>
              <label
                htmlFor={fileInputId}
                className="btn btn-secondary"
                style={{
                  cursor: enviandoLogo ? 'not-allowed' : 'pointer',
                  opacity: enviandoLogo ? 0.6 : 1,
                }}
              >
                {enviandoLogo ? 'Enviando...' : 'Escolher logo'}
              </label>
              <input
                id={fileInputId}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleUploadLogo}
                disabled={enviandoLogo}
                style={{ display: 'none' }}
              />
              <span className="text-muted" style={{ fontSize: '0.8125rem' }}>
                Formatos aceitos: JPEG, PNG ou WEBP até 2 MB (SVG proibido)
              </span>
            </div>
          )}

          {erroLogo && (
            <p className="text-error" style={{ fontSize: '0.875rem', marginTop: 8 }}>
              {erroLogo}
            </p>
          )}
          {errosPorCampo.logoChave && (
            <p className="text-error" style={{ fontSize: '0.875rem', marginTop: 8 }}>
              {errosPorCampo.logoChave}
            </p>
          )}
        </div>
      </section>

      {/* 2. SEÇÃO COR PRINCIPAL */}
      <section className="card form-stack">
        <header>
          <h2 style={{ fontSize: '1.25rem', margin: 0 }}>Cor Principal</h2>
          <p className="text-muted" style={{ fontSize: '0.875rem', margin: '4px 0 0 0' }}>
            Utilizada em botões de ação, destaques e elementos interativos do seu catálogo.
          </p>
        </header>

        <div className="form-group">
          <label htmlFor="corPrincipalInput">Código Hexadecimal</label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, maxWidth: 320 }}>
            {/* Input color */}
            <input
              type="color"
              id="corPrincipalPicker"
              value={hexValido ? corPrincipal.toLowerCase() : '#002bfd'}
              onChange={(e) => setCorPrincipal(e.target.value.toUpperCase())}
              aria-label="Seletor de cor"
              style={{
                width: 48,
                height: 44,
                padding: 2,
                border: '1px solid var(--control-border)',
                borderRadius: 'var(--radius-control)',
                cursor: 'pointer',
                backgroundColor: 'transparent',
              }}
            />

            {/* Input hex */}
            <input
              type="text"
              id="corPrincipalInput"
              value={corPrincipal}
              onChange={(e) => setCorPrincipal(e.target.value)}
              placeholder="#002BFD"
              maxLength={7}
              style={{ textTransform: 'uppercase', fontFamily: 'monospace' }}
            />
          </div>

          {/* Aviso ao vivo de contraste */}
          {avisoContraste && (
            <div
              className="alert-warning"
              role="alert"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 12,
                marginTop: 10,
                marginBottom: 0,
              }}
            >
              <div>
                <strong>Contraste fraco</strong>
                <p style={{ margin: '2px 0 0 0', fontSize: '0.875rem' }}>
                  Esta cor pode dificultar a leitura sobre o fundo do site ou nos botões (mínimo WCAG 4.5:1).
                </p>
              </div>
              {corSugerida && (
                <button
                  type="button"
                  onClick={() => setCorPrincipal(corSugerida)}
                  className="btn btn-secondary"
                  style={{
                    minHeight: 36,
                    padding: '4px 14px',
                    fontSize: '0.875rem',
                    backgroundColor: 'var(--surface)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <span
                    style={{
                      width: 14,
                      height: 14,
                      borderRadius: '50%',
                      backgroundColor: corSugerida,
                      display: 'inline-block',
                      border: '1px solid rgba(0,0,0,0.1)',
                    }}
                  />
                  Usar cor sugerida
                </button>
              )}
            </div>
          )}

          {errosPorCampo.corPrincipal && (
            <p className="text-error" style={{ fontSize: '0.875rem', marginTop: 4 }}>
              {errosPorCampo.corPrincipal}
            </p>
          )}
        </div>
      </section>

      {/* 3. SEÇÃO PREÇO E DESCONTO */}
      <section className="card form-stack">
        <header>
          <h2 style={{ fontSize: '1.25rem', margin: 0 }}>Exibição de Preço e Desconto</h2>
          <p className="text-muted" style={{ fontSize: '0.875rem', margin: '4px 0 0 0' }}>
            Controle se os valores das armações são mostrados aos clientes.
          </p>
        </header>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Interruptor Mostrar preço */}
          <div className="checkbox-card">
            <input
              type="checkbox"
              id="checkMostrarPreco"
              checked={mostrarPreco}
              onChange={(e) => setMostrarPreco(e.target.checked)}
            />
            <label htmlFor="checkMostrarPreco">
              <strong>Mostrar preço</strong>
              <span className="text-muted" style={{ display: 'block', fontSize: '0.8125rem', marginTop: 2 }}>
                Exibe o valor em reais nos cartões e na página detalhada do produto.
              </span>
            </label>
          </div>

          {/* Interruptor Mostrar desconto */}
          <div className="checkbox-card">
            <input
              type="checkbox"
              id="checkMostrarDesconto"
              checked={mostrarDesconto}
              onChange={(e) => setMostrarDesconto(e.target.checked)}
            />
            <label htmlFor="checkMostrarDesconto">
              <strong>Mostrar desconto</strong>
              <span className="text-muted" style={{ display: 'block', fontSize: '0.8125rem', marginTop: 2 }}>
                Exibe o selo com a porcentagem de desconto quando cadastrado.
              </span>
            </label>
          </div>

          {/* Dica oficial */}
          <p className="text-muted" style={{ fontSize: '0.875rem', margin: '4px 0 0 0' }}>
            Com preço oculto, o card mostrará Consulte no WhatsApp
          </p>
        </div>
      </section>

      {/* 4. SEÇÃO FRETE */}
      <section className="card form-stack">
        <header>
          <h2 style={{ fontSize: '1.25rem', margin: 0 }}>Faixa de Frete</h2>
          <p className="text-muted" style={{ fontSize: '0.875rem', margin: '4px 0 0 0' }}>
            Destaque condições de entrega no topo do seu catálogo.
          </p>
        </header>

        <div className="form-stack">
          {/* Interruptor Ativar frete */}
          <div className="checkbox-card">
            <input
              type="checkbox"
              id="checkAtivarFrete"
              checked={freteAtivo}
              onChange={(e) => setFreteAtivo(e.target.checked)}
            />
            <label htmlFor="checkAtivarFrete">
              <strong>Ativar frete</strong>
              <span className="text-muted" style={{ display: 'block', fontSize: '0.8125rem', marginTop: 2 }}>
                Mostra a faixa informativa sobre frete ou entrega aos visitantes.
              </span>
            </label>
          </div>

          <div className="form-row">
            {/* Texto da faixa */}
            <div className="form-group">
              <label
                htmlFor="freteTextoInput"
                style={{ opacity: freteAtivo ? 1 : 0.6 }}
              >
                Texto da faixa
              </label>
              <input
                type="text"
                id="freteTextoInput"
                value={freteTexto}
                onChange={(e) => setFreteTexto(e.target.value)}
                placeholder="Frete grátis"
                disabled={!freteAtivo}
                maxLength={100}
                style={{ opacity: freteAtivo ? 1 : 0.6 }}
              />
              {errosPorCampo.freteTexto && (
                <p className="text-error" style={{ fontSize: '0.8125rem', marginTop: 2 }}>
                  {errosPorCampo.freteTexto}
                </p>
              )}
            </div>

            {/* Região onde vale */}
            <div className="form-group">
              <label
                htmlFor="freteRegiaoInput"
                style={{ opacity: freteAtivo ? 1 : 0.6 }}
              >
                Região onde vale
              </label>
              <input
                type="text"
                id="freteRegiaoInput"
                value={freteRegiao}
                onChange={(e) => setFreteRegiao(e.target.value)}
                placeholder="Grande Porto Alegre"
                disabled={!freteAtivo}
                maxLength={100}
                style={{ opacity: freteAtivo ? 1 : 0.6 }}
              />
              {errosPorCampo.freteRegiao && (
                <p className="text-error" style={{ fontSize: '0.8125rem', marginTop: 2 }}>
                  {errosPorCampo.freteRegiao}
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 5. SEÇÃO MENSAGEM DO BOTÃO QUERO ESTE */}
      <section className="card form-stack">
        <header>
          <h2 style={{ fontSize: '1.25rem', margin: 0 }}>Mensagem do botão &quot;Quero este&quot;</h2>
          <p className="text-muted" style={{ fontSize: '0.875rem', margin: '4px 0 0 0' }}>
            Mensagem enviada pelo cliente via WhatsApp ao clicar em &quot;Quero este&quot;.
          </p>
        </header>

        <div className="form-group">
          <label htmlFor="mensagemQueroEsteInput">Texto da Mensagem</label>
          <textarea
            id="mensagemQueroEsteInput"
            value={mensagemQueroEste}
            onChange={(e) => setMensagemQueroEste(e.target.value)}
            rows={3}
            maxLength={500}
            style={{
              width: '100%',
              padding: '10px 14px',
              borderRadius: 'var(--radius-control)',
              border: '1px solid var(--control-border)',
              backgroundColor: 'var(--surface)',
              color: 'var(--text)',
              fontSize: '1rem',
              fontFamily: 'inherit',
              boxSizing: 'border-box',
              resize: 'vertical',
            }}
          />
          <p className="text-muted" style={{ fontSize: '0.875rem', marginTop: 4 }}>
            O nome do modelo e o link entram sempre
          </p>
          {errosPorCampo.mensagemQueroEste && (
            <p className="text-error" style={{ fontSize: '0.875rem', marginTop: 2 }}>
              {errosPorCampo.mensagemQueroEste}
            </p>
          )}

          {/* Pré-visualização da mensagem */}
          <div style={{ marginTop: 12 }}>
            <span
              className="text-muted"
              style={{
                fontSize: '0.8125rem',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                fontWeight: 700,
                display: 'block',
                marginBottom: 6,
              }}
            >
              Pré-visualização do WhatsApp
            </span>
            <div
              style={{
                backgroundColor: 'var(--surface-subtle)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-control)',
                padding: '14px 16px',
                fontSize: '0.9375rem',
                lineHeight: 1.5,
                whiteSpace: 'pre-wrap',
                fontFamily: 'inherit',
                color: 'var(--text)',
              }}
            >
              {previewMensagem}
            </div>
          </div>
        </div>
      </section>

      {/* 6. SEÇÃO LAYOUT */}
      <section className="card form-stack">
        <header>
          <h2 style={{ fontSize: '1.25rem', margin: 0 }}>Layout do Catálogo</h2>
          <p className="text-muted" style={{ fontSize: '0.875rem', margin: '4px 0 0 0' }}>
            Selecione o estilo visual da sua vitrine virtual.
          </p>
        </header>

        <div className="planos-grid">
          {LAYOUTS.map((itemLayout) => {
            const info = DESCRICOES_LAYOUT[itemLayout];
            const selecionado = layout === itemLayout;

            return (
              <div
                key={itemLayout}
                role="button"
                tabIndex={0}
                onClick={() => setLayout(itemLayout)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setLayout(itemLayout);
                  }
                }}
                className={`plano-card ${selecionado ? 'selecionado' : ''}`}
                style={{
                  minHeight: 110,
                  cursor: 'pointer',
                  outline: 'none',
                  borderWidth: selecionado ? 2 : 1,
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <h3 style={{ margin: 0, fontSize: '1.1rem' }}>{info.nome}</h3>
                    {selecionado && (
                      <span
                        className="text-action"
                        style={{ fontSize: '0.8125rem', fontWeight: 700 }}
                      >
                        Ativo
                      </span>
                    )}
                  </div>
                  <p
                    className="text-muted"
                    style={{ fontSize: '0.875rem', marginTop: 6, marginBottom: 0 }}
                  >
                    {info.descricao}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-muted" style={{ fontSize: '0.875rem', margin: 0 }}>
          Os layouts completos chegam na próxima etapa
        </p>

        {errosPorCampo.layout && (
          <p className="text-error" style={{ fontSize: '0.875rem', margin: 0 }}>
            {errosPorCampo.layout}
          </p>
        )}
      </section>

      {/* BOTÃO SALVAR */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 8 }}>
        <button
          type="submit"
          disabled={salvando || enviandoLogo}
          className="btn btn-primary"
          style={{ minWidth: 160 }}
        >
          {salvando ? 'Salvando...' : 'Salvar'}
        </button>
      </div>
    </form>
  );
}
