import React from 'react';
import { linksEmpresas } from './links';

const MENU_EMPRESAS = [
  { href: linksEmpresas.api, rotulo: 'API de 3D' },
  { href: linksEmpresas.embed, rotulo: 'Embed do provador' },
  { href: linksEmpresas.precos, rotulo: 'Preços' },
  { href: linksEmpresas.casos, rotulo: 'Casos' },
  { href: linksEmpresas.seguranca, rotulo: 'Segurança' },
  { href: linksEmpresas.docs, rotulo: 'Docs' },
];

export function CabecalhoEmpresas({ ativo }: { ativo?: string }) {
  return (
    <header className="nav">
      <div className="wrap nav-in">
        <a href={linksEmpresas.inicio} aria-label="Provótica para empresas">
          <img className="logo" src="/logo-provotica.png" alt="Provótica" width={175} height={30} />
        </a>
        <span className="pill pill-lime" style={{ marginLeft: -12 }}>
          Empresas
        </span>
        <nav className="nav-links" aria-label="Principal">
          {MENU_EMPRESAS.map((item) => (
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
        <a className="btn btn-ow btn-sm" href={linksEmpresas.console}>
          Console
        </a>
        <a className="btn btn-l btn-sm" href={linksEmpresas.vendas}>
          Falar com vendas
        </a>
        <details className="menu-m">
          <summary aria-label="Abrir menu">Menu</summary>
          <nav aria-label="Menu">
            {MENU_EMPRESAS.map((item) => (
              <a key={item.href} href={item.href} className={ativo === item.href ? 'on' : undefined}>
                {item.rotulo}
              </a>
            ))}
            <a href={linksEmpresas.console}>Console</a>
            <a href={linksEmpresas.vendas}>Falar com vendas</a>
          </nav>
        </details>
      </div>
    </header>
  );
}

export function RodapeEmpresas() {
  return (
    <footer className="foot">
      <div className="wrap">
        <div className="row" style={{ alignItems: 'flex-start', gap: 48 }}>
          <div className="col" style={{ flex: '2 1 260px' }}>
            <img className="logo" src="/logo-provotica.png" alt="Provótica" width={163} height={28} />
            <p style={{ maxWidth: 320 }}>
              3D de armações e provador virtual para redes e e-commerces de óculos.
            </p>
          </div>
          <div style={{ flex: '1 1 140px' }}>
            <h4>Produto</h4>
            <a href={linksEmpresas.api}>API de 3D</a>
            <a href={linksEmpresas.embed}>Embed do provador</a>
            <a href={linksEmpresas.precos}>Preços</a>
            <a href={linksEmpresas.status}>Status do serviço</a>
          </div>
          <div style={{ flex: '1 1 140px' }}>
            <h4>Desenvolvedores</h4>
            <a href={linksEmpresas.docs}>Documentação</a>
            <a href={linksEmpresas.docsApi}>Referência da API</a>
            <a href={linksEmpresas.docsIntegracoes}>Integrações</a>
            <a href={linksEmpresas.docsLimites}>Limites e versões</a>
          </div>
          <div style={{ flex: '1 1 140px' }}>
            <h4>Empresa</h4>
            <a href={linksEmpresas.casos}>Casos</a>
            <a href={linksEmpresas.seguranca}>Segurança e privacidade</a>
            <a href={linksEmpresas.vendas}>Falar com vendas</a>
            <a href={linksEmpresas.paraOticas()}>Para óticas</a>
          </div>
        </div>
        <div className="foot-bot">Provótica. Todos os direitos reservados.</div>
      </div>
    </footer>
  );
}

export function FaixaFinalEmpresas({ titulo }: { titulo: string }) {
  return (
    <section className="bg-blue" style={{ padding: '72px 0' }}>
      <div className="wrap center col" style={{ alignItems: 'center', gap: 24 }}>
        <h2 className="h2" style={{ maxWidth: 760 }}>
          {titulo}
        </h2>
        <div className="row" style={{ justifyContent: 'center' }}>
          <a className="btn btn-l btn-lg" href={linksEmpresas.vendas}>
            Falar com vendas
          </a>
          <a className="btn btn-ow btn-lg" href={linksEmpresas.docs}>
            Ler a documentação
          </a>
        </div>
      </div>
    </section>
  );
}

export function PaginaEmpresas({
  ativo,
  children,
}: {
  ativo?: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <CabecalhoEmpresas ativo={ativo} />
      <main id="conteudo">{children}</main>
      <RodapeEmpresas />
    </>
  );
}
