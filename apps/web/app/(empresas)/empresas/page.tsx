import type { Metadata } from 'next';
import React from 'react';
import { Armacao, Icone } from '../../_identidade/icones';
import { linksEmpresas } from '../_site/links';
import { FaixaFinalEmpresas, PaginaEmpresas } from '../_site/moldura';

export const metadata: Metadata = {
  title: 'Provótica para empresas — 3D e prova virtual no site da sua rede',
  description:
    'Gere o modelo 3D das suas armações por API e coloque o provador no seu e-commerce com um snippet. A foto do cliente não sai do aparelho.',
};

const PASSOS = [
  { n: '1', titulo: 'Crie a chave', texto: 'Abra o console e gere uma chave de teste.' },
  { n: '2', titulo: 'Envie as fotos', texto: 'Uma chamada por armação, com os ângulos pedidos.' },
  { n: '3', titulo: 'Receba o GLB', texto: 'Aviso por webhook quando o 3D estiver pronto.' },
  { n: '4', titulo: 'Cole o snippet', texto: 'O botão Provar aparece na página do produto.' },
];

const PLATAFORMAS = ['Shopify', 'VTEX', 'Nuvemshop', 'WooCommerce', 'Tray', 'Outras'];

export default function EmpresasHomePage() {
  return (
    <PaginaEmpresas ativo={linksEmpresas.inicio}>
      <section className="bg-ink" style={{ padding: '88px 0' }}>
        <div className="wrap" style={{ display: 'flex', flexWrap: 'wrap', gap: 48, alignItems: 'center' }}>
          <div className="col" style={{ flex: '1 1 520px', gap: 24 }}>
            <span className="pill pill-lime" style={{ alignSelf: 'flex-start' }}>
              Provótica para empresas
            </span>
            <h1 className="h1">3D e prova virtual no site da sua rede.</h1>
            <p className="lead" style={{ maxWidth: 560 }}>
              Gere o modelo 3D das suas armações por API e coloque o provador no seu e-commerce com um snippet. A foto
              do cliente não sai do aparelho.
            </p>
            <div className="row">
              <a className="btn btn-l btn-lg" href={linksEmpresas.vendas}>
                Falar com vendas
              </a>
              <a className="btn btn-ow btn-lg" href={linksEmpresas.embed}>
                Ver o provador ao vivo
              </a>
            </div>
            <p className="small" style={{ color: '#C9D0F5' }}>
              Para redes, marcas e e-commerces com catálogo próprio.
            </p>
          </div>

          <div style={{ flex: '1 1 420px' }} className="mock">
            <div className="mock-bar">
              <i />
              <i />
              <i />
              <span>suarede.com.br/oculos/classico-preto</span>
            </div>
            <div
              style={{
                padding: 24,
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 20,
                alignItems: 'center',
                color: 'var(--ink)',
              }}
            >
              <div className="shot" style={{ aspectRatio: '4/3', background: 'var(--s2)' }}>
                <Armacao style={{ width: '64%', color: '#06113D' }} />
              </div>
              <div className="col-s">
                <span className="small muted">Armação acetato</span>
                <h3 className="h3">Clássico Preto</h3>
                <span className="h4">R$ 289,00</span>
                <span className="btn btn-p btn-sm" style={{ marginTop: 8 }}>
                  <Icone nome="i-cam" />
                  Provar no meu rosto
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap col" style={{ gap: 40 }}>
          <div className="col-s center" style={{ maxWidth: 720, margin: '0 auto' }}>
            <span className="eyebrow">O que entregamos</span>
            <h2 className="h2">Duas peças que funcionam juntas ou separadas</h2>
          </div>
          <div className="grid g2">
            <a className="card card-w col" href={linksEmpresas.api}>
              <span className="step-n" style={{ background: 'var(--blue)', color: '#fff' }}>
                <Icone nome="i-cube" />
              </span>
              <h3 className="h3">API de geração de 3D</h3>
              <p className="muted">
                Você envia as fotos da armação e recebe o modelo em GLB, pronto para o seu catálogo.
              </p>
              <span style={{ color: 'var(--blue)', fontWeight: 700 }}>Ver a API</span>
            </a>
            <a className="card card-w col" href={linksEmpresas.embed}>
              <span className="step-n" style={{ background: 'var(--blue)', color: '#fff' }}>
                <Icone nome="i-glasses" />
              </span>
              <h3 className="h3">Embed do provador</h3>
              <p className="muted">
                Um botão &quot;Provar&quot; na página do produto, com as cores da sua marca e câmera ao vivo ou foto.
              </p>
              <span style={{ color: 'var(--blue)', fontWeight: 700 }}>Ver o embed</span>
            </a>
          </div>
        </div>
      </section>

      <section className="sec bg-s2">
        <div className="wrap col" style={{ gap: 40 }}>
          <div className="col-s" style={{ maxWidth: 720 }}>
            <span className="eyebrow">Como funciona</span>
            <h2 className="h2">Da armação ao provador em quatro passos</h2>
          </div>
          <div className="grid g4">
            {PASSOS.map((passo) => (
              <div key={passo.n} className="card card-w col">
                <span className="step-n">{passo.n}</span>
                <h3 className="h4">{passo.titulo}</h3>
                <p className="muted">{passo.texto}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap" style={{ display: 'flex', flexWrap: 'wrap', gap: 48, alignItems: 'center' }}>
          <div className="col" style={{ flex: '1 1 420px', gap: 16 }}>
            <span className="eyebrow">Integrações</span>
            <h2 className="h2">Funciona com a plataforma que você já usa</h2>
            <p className="lead">
              Integrações prontas para Shopify, VTEX, Nuvemshop, WooCommerce e Tray. Em outra plataforma, o snippet
              funciona do mesmo jeito.
            </p>
            <div className="row">
              <a className="btn btn-p" href={linksEmpresas.docsIntegracoes}>
                Ver integrações
              </a>
            </div>
          </div>
          <div style={{ flex: '1 1 420px' }} className="grid g3">
            {PLATAFORMAS.map((nome) => (
              <div key={nome} className="card card-w center">
                <b>{nome}</b>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="sec bg-ink">
        <div className="wrap" style={{ display: 'flex', flexWrap: 'wrap', gap: 48, alignItems: 'center' }}>
          <div className="col" style={{ flex: '1 1 420px', gap: 16 }}>
            <span className="eyebrow">Privacidade</span>
            <h2 className="h2">A foto do cliente não sai do aparelho</h2>
            <p className="lead">
              O rastreamento do rosto roda no navegador do próprio cliente. Você não recebe, não guarda e não precisa
              tratar essa imagem.
            </p>
            <div className="row">
              <a className="btn btn-l" href={linksEmpresas.seguranca}>
                Segurança e privacidade
              </a>
            </div>
          </div>
          <div style={{ flex: '1 1 420px' }} className="grid g2">
            <div className="card col" style={{ background: '#0D1B5C', borderColor: '#22338C' }}>
              <span className="stat">
                <span className="n" style={{ color: 'var(--lime)' }}>
                  0
                </span>
              </span>
              <p style={{ color: '#C9D0F5' }}>fotos de clientes enviadas aos nossos servidores</p>
            </div>
            <div className="card col" style={{ background: '#0D1B5C', borderColor: '#22338C' }}>
              <span className="stat">
                <span className="n" style={{ color: 'var(--lime)' }}>
                  DPA
                </span>
              </span>
              <p style={{ color: '#C9D0F5' }}>contrato de tratamento de dados disponível</p>
            </div>
          </div>
        </div>
      </section>

      <FaixaFinalEmpresas titulo="Coloque o provador na sua rede" />
    </PaginaEmpresas>
  );
}
