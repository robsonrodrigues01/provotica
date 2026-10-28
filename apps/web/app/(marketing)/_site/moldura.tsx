import React from 'react';
import { links } from './links';

const MENU = [
  { href: links.como, rotulo: 'Como funciona' },
  { href: links.oticas, rotulo: 'Para óticas' },
  { href: links.precos, rotulo: 'Preços' },
  { href: links.duvidas, rotulo: 'Dúvidas' },
  { href: links.contato, rotulo: 'Contato' },
];

export function Cabecalho({ ativo }: { ativo?: string }) {
  return (
    <header className="nav">
      <div className="wrap nav-in">
        <a href={links.inicio} aria-label="Provótica, início">
          <img className="logo" src="/logo-provotica.png" alt="Provótica" width={175} height={30} />
        </a>
        <nav className="nav-links" aria-label="Principal">
          {MENU.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className={ativo === item.href ? 'on' : undefined}
              aria-current={ativo === item.href ? 'page' : undefined}
            >
              {item.rotulo}
            </a>
          ))}
        </nav>
        <span className="sp" />
        <a className="btn btn-ow btn-sm" href={links.entrar()}>
          Entrar
        </a>
        <a className="btn btn-l btn-sm" href={links.cadastro()}>
          Criar minha loja
        </a>
        <details className="menu-m">
          <summary aria-label="Abrir menu">Menu</summary>
          <nav aria-label="Menu">
            {MENU.map((item) => (
              <a key={item.href} href={item.href} className={ativo === item.href ? 'on' : undefined}>
                {item.rotulo}
              </a>
            ))}
            <a href={links.entrar()}>Entrar</a>
          </nav>
        </details>
      </div>
    </header>
  );
}

export function Rodape() {
  return (
    <footer className="foot">
      <div className="wrap">
        <div className="row" style={{ alignItems: 'flex-start', gap: 48 }}>
          <div className="col" style={{ flex: '2 1 260px' }}>
            <img className="logo" src="/logo-provotica.png" alt="Provótica" width={163} height={28} />
            <p style={{ maxWidth: 300 }}>Vitrine virtual para óticas, com prova virtual de óculos no navegador.</p>
          </div>
          <div style={{ flex: '1 1 140px' }}>
            <h4>Produto</h4>
            <a href={links.como}>Como funciona</a>
            <a href={links.precos}>Preços</a>
            <a href={links.demo}>Provador de demonstração</a>
            <a href={links.duvidas}>Dúvidas</a>
          </div>
          <div style={{ flex: '1 1 140px' }}>
            <h4>Para óticas</h4>
            <a href={links.entrar()}>Entrar</a>
            <a href={links.cadastro()}>Criar minha loja</a>
            <a href={links.contato}>Falar com vendas</a>
          </div>
          <div style={{ flex: '1 1 140px' }}>
            <h4>Legal</h4>
            <a href={links.termos}>Termos de uso</a>
            <a href={links.privacidade}>Privacidade</a>
            <a href={links.reembolso}>Reembolso</a>
          </div>
        </div>
        <div className="foot-bot">Provótica. Todos os direitos reservados.</div>
      </div>
    </footer>
  );
}

export function FaixaFinal({ titulo, texto }: { titulo: string; texto?: string }) {
  return (
    <section className="bg-blue" style={{ padding: '72px 0' }}>
      <div className="wrap center col" style={{ alignItems: 'center', gap: 24 }}>
        <h2 className="h2" style={{ maxWidth: 700 }}>
          {titulo}
        </h2>
        {texto ? (
          <p className="lead" style={{ maxWidth: 560 }}>
            {texto}
          </p>
        ) : null}
        <a className="btn btn-l btn-lg" href={links.cadastro()}>
          Criar minha loja
        </a>
      </div>
    </section>
  );
}

export function Pagina({ ativo, children }: { ativo?: string; children: React.ReactNode }) {
  return (
    <>
      <Cabecalho ativo={ativo} />
      <main id="conteudo">{children}</main>
      <Rodape />
    </>
  );
}
