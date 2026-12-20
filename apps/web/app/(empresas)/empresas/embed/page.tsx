import type { Metadata } from 'next';
import React from 'react';
import { Armacao, Icone, Tick } from '../../../_identidade/icones';
import { linksEmpresas } from '../../_site/links';
import { FaixaFinalEmpresas, PaginaEmpresas } from '../../_site/moldura';

export const metadata: Metadata = {
  title: 'Provótica — Embed do provador',
  description:
    'Um snippet de script adiciona o botão Provar na página do produto. O cliente prova pela câmera ou por foto, sem sair da sua loja.',
};

const PLATAFORMAS_EMBED = [
  'Shopify',
  'VTEX',
  'Nuvemshop',
  'WooCommerce',
  'Tray',
  'Qualquer site com HTML',
];

export default function EmpresasEmbedPage() {
  return (
    <PaginaEmpresas ativo={linksEmpresas.embed}>
      <section className="bg-blue" style={{ padding: '80px 0' }}>
        <div className="wrap col" style={{ gap: 20, maxWidth: 900 }}>
          <span className="eyebrow">Embed do provador</span>
          <h1 className="h1">O provador dentro do seu site.</h1>
          <p className="lead" style={{ maxWidth: 700 }}>
            Um snippet de script adiciona o botão Provar na página do produto. O cliente prova pela câmera ou por foto,
            sem sair da sua loja.
          </p>
          <div className="row">
            <a className="btn btn-l btn-lg" href={linksEmpresas.demo()}>
              Ver como fica
            </a>
            <a className="btn btn-ow btn-lg" href={linksEmpresas.docsEmbed}>
              Guia do embed
            </a>
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap" style={{ display: 'flex', flexWrap: 'wrap', gap: 48, alignItems: 'center' }}>
          <div className="col" style={{ flex: '1 1 420px', gap: 16 }}>
            <span className="eyebrow">Como fica no seu site</span>
            <h2 className="h2">Sua marca, suas cores, sua página</h2>
            <Tick
              itens={[
                'Botão Provar na página do produto',
                'Cores, texto e idioma configuráveis',
                'Marca branca, com "tecnologia Provótica" discreta',
                'Eventos JavaScript para o seu analytics: provou, clicou em comprar',
              ]}
            />
          </div>
          <div style={{ flex: '1 1 480px' }} className="mock">
            <div className="mock-bar">
              <i />
              <i />
              <i />
              <span>suarede.com.br/oculos/clubmaster</span>
            </div>
            <div
              style={{
                padding: 24,
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 20,
                alignItems: 'center',
              }}
            >
              <div className="shot" style={{ aspectRatio: '4/3', background: 'var(--s2)' }}>
                <Armacao style={{ width: '64%', color: '#8A5A2B' }} />
              </div>
              <div className="col-s">
                <h3 className="h3">Clubmaster</h3>
                <span className="h4">R$ 349,00</span>
                <span className="btn btn-p btn-sm" style={{ marginTop: 8 }}>
                  <Icone nome="i-cam" />
                  Provar no meu rosto
                </span>
                <span className="btn btn-o btn-sm">Comprar</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="sec bg-s2">
        <div className="wrap" style={{ display: 'flex', flexWrap: 'wrap', gap: 48, alignItems: 'center' }}>
          <div className="col" style={{ flex: '1 1 420px', gap: 16 }}>
            <span className="eyebrow">Demonstração ao vivo</span>
            <h2 className="h2">Experimente com a sua câmera</h2>
            <p className="lead">
              Veja o provador rodando com uma armação de exemplo. Nada é enviado para fora do seu navegador.
            </p>
            <div className="row">
              <a className="btn btn-p btn-lg" href={linksEmpresas.demo()}>
                Abrir a demonstração
              </a>
            </div>
          </div>
          <div style={{ flex: '0 1 320px' }} className="phone">
            <div
              style={{
                background: '#DDE4FF',
                aspectRatio: '3/4',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Armacao style={{ width: '70%', color: 'var(--ink)' }} />
            </div>
            <div style={{ background: 'var(--blue)', color: '#fff', padding: '12px 14px', fontWeight: 700, fontSize: 14 }}>
              Provador virtual
            </div>
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap col" style={{ gap: 32 }}>
          <div className="col-s" style={{ maxWidth: 720 }}>
            <span className="eyebrow">Instalação</span>
            <h2 className="h2">Cole o snippet e pronto</h2>
          </div>
          <pre className="code">
            <code>
              <span className="c">{'<!-- antes de </body> -->'}</span>
              {'\n<script src="https://embed.provotica.com.br/v1.js"\n  data-key="'}
              <span className="s">pk_live_...</span>
              {'"\n  data-sku="'}
              <span className="s">ARM-0042</span>
              {'"\n  data-lang="pt-BR"></script>'}
            </code>
          </pre>
          <div className="grid g3">
            {PLATAFORMAS_EMBED.map((nome) => (
              <div key={nome} className="card card-w center">
                <b>{nome}</b>
              </div>
            ))}
          </div>
        </div>
      </section>

      <FaixaFinalEmpresas titulo="Coloque o botão Provar nas suas páginas" />
    </PaginaEmpresas>
  );
}
