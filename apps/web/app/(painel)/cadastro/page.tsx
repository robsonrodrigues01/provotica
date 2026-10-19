'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PLANOS, type Plano } from '@provotica/billing/planos';
import { urlSite } from '@provotica/shared';
import { RodapeLegal } from '@/components/rodape-legal';

function formatarPreco(centavos: number): string {
  const reais = centavos / 100;
  return (
    new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      minimumFractionDigits: centavos % 100 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(reais) + ' / mês'
  );
}

function obterRecursos(p: Plano): string[] {
  const recursos: string[] = [];
  if (p.limiteArmacoes !== null) {
    recursos.push(`Até ${p.limiteArmacoes} armações`);
  } else {
    recursos.push('Armações sem limite');
  }

  const creditos = (p as any).creditosInclusos ?? (p as any).creditosMensais;
  if (creditos !== null && creditos !== undefined) {
    recursos.push(`${creditos} créditos`);
  } else {
    recursos.push('Créditos sem limite');
  }

  if (p.permiteVariasLojas) {
    recursos.push('Várias lojas');
  } else {
    recursos.push('1 loja');
  }
  return recursos;
}

const listaPlanos = Object.values(PLANOS);

export default function CadastroPage() {
  const router = useRouter();

  const [nomeDono, setNomeDono] = useState('');
  const [nomeOtica, setNomeOtica] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [slug, setSlug] = useState('');
  const [plano, setPlano] = useState('profissional');

  const [slugStatus, setSlugStatus] = useState<string>('');
  const [slugMensagem, setSlugMensagem] = useState<string>('');
  const [verificandoSlug, setVerificandoSlug] = useState(false);

  const [carregando, setCarregando] = useState(false);
  const [erroGeral, setErroGeral] = useState('');

  // Mascara brasileira para WhatsApp: (99) 99999-9999 ou (99) 9999-9999
  const aplicarMascaraTelefone = (valor: string) => {
    const digitos = valor.replace(/\D/g, '').slice(0, 11);
    if (digitos.length <= 2) {
      return digitos.length > 0 ? `(${digitos}` : '';
    }
    if (digitos.length <= 6) {
      return `(${digitos.slice(0, 2)}) ${digitos.slice(2)}`;
    }
    if (digitos.length <= 10) {
      return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`;
    }
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7, 11)}`;
  };

  const handleWhatsappChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setWhatsapp(aplicarMascaraTelefone(e.target.value));
  };

  // Verificacao de slug com debounce de 350ms
  useEffect(() => {
    const slugLimpo = slug.trim().toLowerCase();
    if (!slugLimpo) {
      setSlugStatus('');
      setSlugMensagem('');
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
  }, [slug]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErroGeral('');

    if (slugStatus !== 'livre') {
      setErroGeral('Escolha um endereço disponível antes de prosseguir');
      return;
    }

    setCarregando(true);
    try {
      const res = await fetch('/api/cadastro', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          nome: nomeDono,
          nomeLoja: nomeOtica,
          email,
          senha,
          whatsapp,
          slug,
          plano,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErroGeral(data.erro || 'Falha ao realizar cadastro');
        setCarregando(false);
        return;
      }

      router.push(data.redirecionarPara || '/painel/contratar');
    } catch {
      setErroGeral('Erro de conexão. Tente novamente em instantes.');
      setCarregando(false);
    }
  };

  return (
    <div className="page-container">
      <header className="page-header">
        <h1>Cadastre sua Ótica</h1>
        <p className="text-muted">
          Crie seu catálogo digital e atenda seus clientes com provador virtual
        </p>
      </header>

      {erroGeral && (
        <div role="alert" className="alert-error">
          {erroGeral}
        </div>
      )}

      <form onSubmit={handleSubmit} className="form-stack">
        {/* Dados de Acesso e Responsavel */}
        <section className="card">
          <h2>Dados do Responsável</h2>

          <div className="form-stack" style={{ marginTop: 16 }}>
            <div className="form-group">
              <label htmlFor="nomeDono">Seu Nome Completo</label>
              <input
                id="nomeDono"
                type="text"
                required
                value={nomeDono}
                onChange={(e) => setNomeDono(e.target.value)}
                placeholder="Ex: Maria Silva"
              />
            </div>

            <div className="form-group">
              <label htmlFor="email">E-mail de Acesso</label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="contato@otica.com.br"
              />
            </div>

            <div className="form-group">
              <label htmlFor="senha">Senha (mínimo 8 caracteres)</label>
              <input
                id="senha"
                type="password"
                required
                minLength={8}
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                placeholder="Crie sua senha segura"
              />
            </div>

            <div className="form-group">
              <label htmlFor="whatsapp">WhatsApp da Ótica</label>
              <input
                id="whatsapp"
                type="tel"
                required
                value={whatsapp}
                onChange={handleWhatsappChange}
                placeholder="(11) 98765-4321"
              />
            </div>
          </div>
        </section>

        {/* Dados da Loja e Endereco */}
        <section className="card">
          <h2>Identificação da Ótica</h2>

          <div className="form-stack" style={{ marginTop: 16 }}>
            <div className="form-group">
              <label htmlFor="nomeOtica">Nome da Ótica</label>
              <input
                id="nomeOtica"
                type="text"
                required
                maxLength={80}
                value={nomeOtica}
                onChange={(e) => setNomeOtica(e.target.value)}
                placeholder="Ex: Ótica Visão Real"
              />
            </div>

            <div className="form-group">
              <label htmlFor="slug">Endereço do Catálogo na Web</label>
              <div className="input-group">
                <input
                  id="slug"
                  type="text"
                  required
                  value={slug}
                  onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                  placeholder="nome-da-otica"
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
          </div>
        </section>

        {/* Escolha do Plano */}
        <section className="card">
          <h2>Escolha o Plano</h2>
          <p className="text-muted" style={{ fontSize: '0.875rem', marginBottom: 16 }}>
            Nesta etapa o plano é apenas registrado. Cobrança será configurada posteriormente.
          </p>

          <div className="planos-grid">
            {listaPlanos.map((item) => {
              const selecionado = plano === item.id;
              const recursos = obterRecursos(item);
              const precoFormatado = formatarPreco(item.precoCentavos);

              return (
                <div
                  key={item.id}
                  onClick={() => setPlano(item.id)}
                  className={`plano-card ${selecionado ? 'selecionado' : ''}`}
                >
                  <div>
                    <h3 style={{ margin: '0 0 4px 0' }}>{item.nome}</h3>
                    <div className="plano-preco">{precoFormatado}</div>
                    <ul className="plano-recursos">
                      {recursos.map((rec, i) => (
                        <li key={i}>{rec}</li>
                      ))}
                    </ul>
                  </div>

                  <div style={{ marginTop: 16, textAlign: 'center' }}>
                    <input
                      type="radio"
                      name="plano"
                      value={item.id}
                      checked={selecionado}
                      onChange={() => setPlano(item.id)}
                      aria-label={`Escolher o plano ${item.nome}`}
                      style={{ cursor: 'pointer', width: 18, height: 18, accentColor: 'var(--action)' }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Botao de Acao */}
        <div style={{ textAlign: 'center', marginTop: 8 }}>
          <button
            type="submit"
            disabled={carregando || slugStatus !== 'livre'}
            className="btn btn-primary btn-block"
            style={{ maxWidth: 360, margin: '0 auto' }}
          >
            {carregando ? 'Criando sua ótica...' : 'Cadastrar minha ótica'}
          </button>

          <p className="text-muted" style={{ marginTop: 12, fontSize: '0.8125rem', lineHeight: 1.4 }}>
            Ao criar a conta você concorda com os{' '}
            <a href={urlSite('/termos')} style={{ color: 'inherit', textDecoration: 'underline' }}>
              Termos de uso
            </a>{' '}
            e a{' '}
            <a href={urlSite('/privacidade')} style={{ color: 'inherit', textDecoration: 'underline' }}>
              Política de privacidade
            </a>
            .
          </p>

          <p className="text-muted" style={{ marginTop: 16, fontSize: '0.9375rem' }}>
            Já possui uma conta?{' '}
            <Link href="/entrar" style={{ fontWeight: 600 }}>
              Entrar
            </Link>
          </p>
        </div>
      </form>

      <footer style={{ marginTop: 40, textAlign: 'center', color: 'var(--muted)' }}>
        <RodapeLegal />
      </footer>
    </div>
  );
}
