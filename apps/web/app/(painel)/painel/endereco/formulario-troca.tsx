'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

interface PropsFormulario {
  slugAtual: string;
}

export function FormularioTrocaEndereco({ slugAtual }: PropsFormulario) {
  const router = useRouter();

  const [novoSlug, setNovoSlug] = useState('');
  const [confirmado, setConfirmado] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');

  const [slugStatus, setSlugStatus] = useState<string>('');
  const [slugMensagem, setSlugMensagem] = useState<string>('');
  const [verificandoSlug, setVerificandoSlug] = useState(false);

  // Verificacao em tempo real com debounce
  useEffect(() => {
    const slugLimpo = novoSlug.trim().toLowerCase();
    if (!slugLimpo) {
      setSlugStatus('');
      setSlugMensagem('');
      return;
    }

    if (slugLimpo === slugAtual.toLowerCase()) {
      setSlugStatus('invalido');
      setSlugMensagem('O novo endereço não pode ser igual ao atual');
      return;
    }

    if (slugLimpo.length < 3) {
      setSlugStatus('invalido');
      setSlugMensagem('Endereço deve ter no mínimo 3 caracteres');
      return;
    }

    setVerificandoSlug(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/slug?valor=${encodeURIComponent(slugLimpo)}`);
        const data = await res.json();
        setSlugStatus(data.status || 'invalido');
        setSlugMensagem(data.mensagem || '');
      } catch {
        setSlugStatus('invalido');
        setSlugMensagem('Falha ao validar endereço');
      } finally {
        setVerificandoSlug(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [novoSlug, slugAtual]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro('');
    setSucesso('');

    if (slugStatus !== 'livre') {
      setErro('Informe um endereço disponível para continuar.');
      return;
    }

    if (!confirmado) {
      setErro('Você precisa confirmar que está ciente da desativação do endereço antigo.');
      return;
    }

    setCarregando(true);
    try {
      const res = await fetch('/api/endereco', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          slug: novoSlug.trim().toLowerCase(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro || 'Falha ao trocar endereço.');
        setCarregando(false);
        return;
      }

      setSucesso('Endereço alterado com sucesso! Redirecionando...');
      setTimeout(() => {
        router.push('/painel');
        router.refresh();
      }, 1200);
    } catch {
      setErro('Erro de conexão ao salvar novo endereço.');
      setCarregando(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="form-stack">
      {erro && (
        <div role="alert" className="alert-error">
          {erro}
        </div>
      )}

      {sucesso && (
        <div role="status" className="alert-success">
          {sucesso}
        </div>
      )}

      <div className="form-group">
        <label htmlFor="slugAtual">Endereço Atual</label>
        <input
          id="slugAtual"
          type="text"
          disabled
          value={`${slugAtual}.provotica.com.br`}
          style={{ opacity: 0.75, cursor: 'not-allowed', backgroundColor: 'var(--surface-subtle)' }}
        />
      </div>

      <div className="form-group">
        <label htmlFor="novoSlug">Novo Endereço Desejado</label>
        <div className="input-group">
          <input
            id="novoSlug"
            type="text"
            required
            value={novoSlug}
            onChange={(e) => setNovoSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
            placeholder="novo-nome-da-otica"
          />
          <span className="input-group-addon">.provotica.com.br</span>
        </div>

        {/* Status da checagem em tempo real */}
        <div style={{ marginTop: 6, minHeight: 20, fontSize: '0.875rem' }}>
          {verificandoSlug ? (
            <span className="text-muted">Verificando disponibilidade...</span>
          ) : slugMensagem ? (
            <span
              className={
                slugStatus === 'livre'
                  ? 'text-success'
                  : slugStatus === 'bloqueado'
                  ? 'text-warning'
                  : 'text-error'
              }
              style={{ fontWeight: 600 }}
            >
              {slugMensagem}
            </span>
          ) : null}
        </div>
      </div>

      {/* Caixa de Confirmacao Obrigatoria */}
      <div className="checkbox-card">
        <input
          id="confirmacao"
          type="checkbox"
          checked={confirmado}
          onChange={(e) => setConfirmado(e.target.checked)}
        />
        <label htmlFor="confirmacao">
          Estou ciente de que o endereço antigo deixará de funcionar imediatamente e ficará bloqueado por 30 dias.
        </label>
      </div>

      <div style={{ display: 'flex', gap: 12, marginTop: 8, flexWrap: 'wrap' }}>
        <button
          type="submit"
          disabled={carregando || slugStatus !== 'livre' || !confirmado}
          className="btn btn-primary"
          style={{ flex: '1 1 200px' }}
        >
          {carregando ? 'Salvando...' : 'Confirmar troca de endereço'}
        </button>

        <Link href="/painel" className="btn btn-secondary">
          Voltar
        </Link>
      </div>
    </form>
  );
}
