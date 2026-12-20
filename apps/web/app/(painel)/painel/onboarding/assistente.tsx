'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PASSOS_ONBOARDING, type LayoutLoja } from '@provotica/shared';
import { SeletorLayout } from '../configuracoes/seletor-layout';
import type { DadosOnboarding } from '@/lib/onboarding';

export function Assistente({ inicial }: { inicial: DadosOnboarding }) {
  const router = useRouter();
  const [dados, setDados] = useState(inicial);
  const [slug, setSlug] = useState(inicial.loja.slug);
  const [layout, setLayout] = useState(inicial.configuracoes.layout as LayoutLoja);
  const [cor, setCor] = useState(inicial.configuracoes.corPrincipal);
  const [whatsapp, setWhatsapp] = useState(inicial.loja.whatsapp ?? '');
  const [checagem, setChecagem] = useState<{ slug: string; livre: boolean; mensagem: string }>();
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');

  const { loja, usuario, onboarding, progresso } = dados;
  const passo = onboarding.passoAtual;
  const proprio = slug === loja.slug;

  useEffect(() => {
    if (proprio || slug.length < 3) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/slug?valor=${encodeURIComponent(slug)}`, { signal: controller.signal });
        const r = await res.json();
        setChecagem({ slug, livre: r.status === 'livre', mensagem: r.mensagem ?? '' });
      } catch {
        if (!controller.signal.aborted) setChecagem({ slug, livre: false, mensagem: 'Falha ao validar endereço.' });
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [slug, proprio]);

  const conferido = checagem?.slug === slug ? checagem : undefined;
  const disponivel = proprio || (slug.length >= 3 && Boolean(conferido?.livre));
  const estadoSlug = disponivel
    ? `${slug}.provotica.com.br está disponível`
    : slug.length < 3
      ? 'Endereço deve ter no mínimo 3 caracteres.'
      : conferido?.mensagem || 'Verificando disponibilidade...';

  async function enviar(corpo: Record<string, unknown>): Promise<boolean> {
    setOcupado(true);
    setErro('');
    try {
      const res = await fetch('/api/onboarding', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(corpo),
      });
      const r = await res.json();
      if (!res.ok) {
        setErro(r.erro || 'Não foi possível salvar.');
        return false;
      }
      setDados(r);
      return true;
    } catch {
      setErro('Erro de conexão. Tente de novo em instantes.');
      return false;
    } finally {
      setOcupado(false);
    }
  }

  async function fazerDepois() {
    if (await enviar({ acao: 'fazer_depois' })) {
      router.push('/painel');
      router.refresh();
    }
  }

  function continuar(e: React.FormEvent) {
    e.preventDefault();
    if (passo === 1) {
      enviar(usuario.emailVerificado ? { acao: 'confirmar_email' } : { acao: 'ir_para_passo', passo: 2 });
    } else if (passo === 2) {
      enviar({ acao: 'salvar_endereco', slug });
    } else if (passo === 3) {
      enviar({ acao: 'salvar_aparencia', layout, corPrincipal: cor, whatsapp });
    } else {
      // O endereço pode ter mudado: recarrega o menu do painel.
      enviar({ acao: 'publicar' }).then((ok) => ok && router.refresh());
    }
  }

  const publicada = Boolean(onboarding.publicadaEm);

  return (
    <div className="pn-pagina ob">
      <div className="ob-topo">
        <span>{loja.nome}</span>
        <button type="button" className="btn btn-secondary" onClick={fazerDepois} disabled={ocupado}>
          Fazer depois
        </button>
      </div>

      <header>
        <h1>Vamos colocar sua loja no ar</h1>
        <p className="text-muted">São 4 passos rápidos. Você pode voltar aqui quando quiser.</p>
      </header>

      <div className="ob-progresso">
        <div className="pn-linha pn-espalhar">
          <b>{progresso.rotuloPasso}</b>
          <span className="text-muted">{progresso.rotuloConcluidos}</span>
        </div>
        <div className="ob-barra" role="progressbar" aria-label="Onboarding" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progresso.percentual}>
          <i style={{ width: `${progresso.percentual}%` }} />
        </div>
      </div>

      <div className="ob-colunas">
        <ol className="ob-passos">
          {PASSOS_ONBOARDING.map((p) => {
            const feito = onboarding.concluidos.includes(p.chave);
            return (
              <li key={p.chave}>
                <button
                  type="button"
                  className="ob-passo"
                  aria-current={p.numero === passo ? 'step' : undefined}
                  disabled={ocupado}
                  onClick={() => enviar({ acao: 'ir_para_passo', passo: p.numero })}
                >
                  <span className={`ob-num${feito ? ' feito' : ''}`} aria-hidden="true">{feito ? '✓' : p.numero}</span>
                  <span>
                    <b>{p.titulo}</b>
                    <small>{feito ? 'Concluído' : p.numero === passo ? 'Você está aqui' : p.descricao}</small>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>

        <form className="card pn-pilha" onSubmit={continuar}>
          {passo === 1 && (
            <>
              <h2>Confirme seu e-mail</h2>
              {usuario.emailVerificado ? (
                <p role="status">O e-mail <b>{usuario.email}</b> está confirmado.</p>
              ) : (
                <>
                  <p role="status">O e-mail <b>{usuario.email}</b> ainda não foi confirmado. A loja só é publicada depois da confirmação.</p>
                  <Link href={`/verificar-email?origem=onboarding&email=${encodeURIComponent(usuario.email)}`} className="btn btn-secondary">
                    Confirmar e-mail
                  </Link>
                </>
              )}
            </>
          )}

          {passo === 2 && (
            <>
              <h2>Escolha o endereço da sua loja</h2>
              <p className="text-muted">É o link que você divulga para os clientes. Use o nome da ótica, sem espaços.</p>
              <label htmlFor="ob-slug">Endereço</label>
              <div className="ob-endereco">
                <input
                  id="ob-slug"
                  value={slug}
                  maxLength={50}
                  autoComplete="off"
                  autoCapitalize="none"
                  aria-describedby="ob-estado-slug"
                  onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                />
                <span>.provotica.com.br</span>
              </div>
              <p id="ob-estado-slug" aria-live="polite" className={disponivel ? 'text-success' : 'text-error'}>{estadoSlug}</p>
              {!proprio && (
                <p role="alert">Ao trocar, o endereço atual ({loja.endereco}) deixa de funcionar na hora e fica bloqueado por 30 dias.</p>
              )}
              <p className="text-muted">Você pode trocar o endereço depois em Endereço da loja, no painel.</p>
            </>
          )}

          {passo === 3 && (
            <>
              <h2>Layout, cores e WhatsApp</h2>
              <p className="text-muted">10 layouts para escolher</p>
              <SeletorLayout layout={layout} onChange={setLayout} corPrincipal={cor} nomeLoja={loja.nome} />
              <label htmlFor="ob-cor">Cor principal</label>
              <input id="ob-cor" type="color" value={cor.toLowerCase()} onChange={(e) => setCor(e.target.value.toUpperCase())} />
              <label htmlFor="ob-whatsapp">WhatsApp da loja (com DDD)</label>
              <input
                id="ob-whatsapp"
                className="ob-campo"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
              />
            </>
          )}

          {passo === 4 && (
            <>
              <h2>{publicada && dados.lojaPodeIrAoAr ? 'Sua loja está no ar' : 'Publicar a loja'}</h2>
              <p>
                Endereço da loja:{' '}
                <a href={loja.urlLoja} target="_blank" rel="noreferrer">{loja.endereco}</a>
              </p>
              {!dados.lojaPodeIrAoAr && (
                <p role="status">
                  A loja fica no ar com o plano ativo. <Link href="/painel/contratar">Ativar o plano</Link>
                </p>
              )}
            </>
          )}

          {erro && <p role="alert" className="text-error">{erro}</p>}

          <div className="pn-linha pn-espalhar">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={ocupado || passo === 1}
              onClick={() => enviar({ acao: 'ir_para_passo', passo: passo - 1 })}
            >
              Voltar
            </button>
            {passo === 4 && publicada ? (
              <Link href="/painel" className="btn btn-primary">Ir para o painel</Link>
            ) : (
              <button type="submit" className="btn btn-primary" disabled={ocupado || (passo === 2 && !disponivel)}>
                {passo === 4 ? 'Publicar a loja' : 'Continuar'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
