'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

export function FormularioCadastro({ exemploEndereco, linksLegais }: {
  exemploEndereco: string;
  linksLegais: { termos: string; privacidade: string; reembolso: string };
}) {
  const router = useRouter();

  const [nomeDono, setNomeDono] = useState('');
  const [nomeOtica, setNomeOtica] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [slug, setSlug] = useState('');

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
          plano: 'vitrine',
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

  const corStatus =
    slugStatus === 'livre' ? 'var(--success)' : slugStatus === 'bloqueado' ? '#6B4A00' : 'var(--danger)';

  return (
    <form className="form" aria-labelledby="titulo-cadastro" onSubmit={handleSubmit}>
      <div className="col-s">
        <h1 className="h2" id="titulo-cadastro">
          Cadastro da ótica
        </h1>
        <p className="muted">O plano você escolhe depois, no painel.</p>
      </div>

      {erroGeral ? (
        <div role="alert" className="alerta alerta-erro">
          {erroGeral}
        </div>
      ) : null}

      <div className="field">
        <label className="lbl" htmlFor="nomeOtica">Nome da ótica</label>
        <input className="inp-real" id="nomeOtica" type="text" required maxLength={80} autoComplete="organization" value={nomeOtica} onChange={(e) => setNomeOtica(e.target.value)} />
      </div>

      <div className="field">
        <label className="lbl" htmlFor="slug">Endereço da loja</label>
        <div>
          <input
            className="inp-real"
            id="slug"
            type="text"
            required
            aria-describedby="slug-exemplo slug-status"
            value={slug}
            onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
            placeholder="nome-da-otica"
          />
        </div>
        <span id="slug-exemplo" className="hint" style={{ overflowWrap: 'anywhere' }}>Exemplo: {exemploEndereco}</span>
        <span id="slug-status" className="hint" aria-live="polite" style={{ minHeight: 18 }}>
          {verificandoSlug ? (
            'Verificando disponibilidade...'
          ) : slugMensagem ? (
            <b style={{ color: corStatus }}>{slugMensagem}</b>
          ) : (
            'Letras minúsculas, números e hífen.'
          )}
        </span>
      </div>

      <div className="field">
        <label className="lbl" htmlFor="nomeDono">Seu nome</label>
        <input className="inp-real" id="nomeDono" type="text" required autoComplete="name" value={nomeDono} onChange={(e) => setNomeDono(e.target.value)} />
      </div>

      <div className="field">
        <label className="lbl" htmlFor="email">E-mail</label>
        <input className="inp-real" id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>

      <div className="field">
        <label className="lbl" htmlFor="whatsapp">WhatsApp da loja</label>
        <input className="inp-real" id="whatsapp" type="tel" required autoComplete="tel" aria-describedby="whatsapp-dica" value={whatsapp} onChange={handleWhatsappChange} placeholder="(11) 98765-4321" />
        <span id="whatsapp-dica" className="hint">É para onde o cliente vai chamar pelo botão &quot;Falar com a loja&quot;.</span>
      </div>

      <div className="field">
        <label className="lbl" htmlFor="senha">Senha</label>
        <input className="inp-real" id="senha" type="password" required minLength={8} autoComplete="new-password" aria-describedby="senha-dica" value={senha} onChange={(e) => setSenha(e.target.value)} />
        <span id="senha-dica" className="hint">Mínimo de 8 caracteres.</span>
      </div>

      <button type="submit" disabled={carregando || slugStatus !== 'livre'} className="btn btn-p btn-lg btn-block">
        {carregando ? 'Criando sua ótica...' : 'Criar minha loja'}
      </button>

      <p className="small muted">
        Ao criar a conta você concorda com os{' '}
        <a href={linksLegais.termos} className="link-a">Termos de uso</a> e a{' '}
        <a href={linksLegais.privacidade} className="link-a">Política de privacidade</a>. Reembolso em até 7 dias:{' '}
        <a href={linksLegais.reembolso} className="link-a">veja a regra</a>.
      </p>

      <p className="center muted">
        Já tem conta?{' '}
        <Link href="/entrar" className="link-a">Entrar</Link>
      </p>
    </form>
  );
}
