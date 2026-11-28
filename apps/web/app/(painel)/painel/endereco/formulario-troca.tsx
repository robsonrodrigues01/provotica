'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

interface PropsFormulario {
  slugAtual: string;
  exemploEndereco: string;
}

export function FormularioTrocaEndereco({ slugAtual, exemploEndereco }: PropsFormulario) {
  const router = useRouter();

  const [novoSlug, setNovoSlug] = useState('');
  const [confirmado, setConfirmado] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');

  const [checagem, setChecagem] = useState<{ slug: string; status: string; mensagem: string }>();
  const slugLimpo = novoSlug.trim().toLowerCase();
  const erroLocal = slugLimpo === slugAtual ? 'O novo endereço não pode ser igual ao atual.' : slugLimpo.length < 3 ? 'Endereço deve ter no mínimo 3 caracteres.' : '';
  const verificandoSlug = !!slugLimpo && !erroLocal && checagem?.slug !== slugLimpo;
  const slugStatus = checagem?.slug === slugLimpo && !erroLocal ? checagem.status : 'invalido';
  const slugMensagem = slugLimpo ? erroLocal || (checagem?.slug === slugLimpo ? checagem.mensagem : '') : '';

  useEffect(() => {
    if (!slugLimpo || erroLocal) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/slug?valor=${encodeURIComponent(slugLimpo)}`, { signal: controller.signal });
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (!controller.signal.aborted) setChecagem({ slug: slugLimpo, status: data.status || 'invalido', mensagem: data.mensagem || '' });
      } catch {
        if (!controller.signal.aborted) setChecagem({ slug: slugLimpo, status: 'invalido', mensagem: 'Falha ao validar endereço.' });
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [slugLimpo, erroLocal]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (carregando) return;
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
          slug: slugLimpo,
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
        <label htmlFor="novoSlug">Novo endereço</label>
        <div className="input-group">
          <input
            id="novoSlug"
            type="text"
            disabled={carregando}
            required
            value={novoSlug}
            onChange={(e) => {
              const slug = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '');
              if (slug !== novoSlug) {
                setChecagem(undefined);
                setNovoSlug(slug);
              }
            }}
            placeholder="novo-nome-da-loja"
            aria-describedby="ajuda-slug estado-slug"
          />
        </div>

        <small id="ajuda-slug" className="text-muted" style={{ overflowWrap: 'anywhere' }}>Use letras minúsculas sem acento, números e hífen. Exemplo: {exemploEndereco}</small>
        <div id="estado-slug" aria-live="polite" style={{ marginTop: 6, minHeight: 20, fontSize: '0.875rem' }}>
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

      <p className="alert-warning">Ao trocar o endereço, atualize o link no Instagram, no Google e no WhatsApp.</p>
      <div className="checkbox-card">
        <input
          id="confirmacao"
          type="checkbox"
          disabled={carregando}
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
          {carregando ? 'Salvando...' : 'Salvar novo endereço'}
        </button>

        <Link href="/painel" className="btn btn-secondary">
          Cancelar
        </Link>
      </div>
    </form>
  );
}
