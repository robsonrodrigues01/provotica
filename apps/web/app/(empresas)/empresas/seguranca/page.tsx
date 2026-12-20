import type { Metadata } from 'next';
import React from 'react';
import { Icone, Tick } from '../../../_identidade/icones';
import { linksEmpresas } from '../../_site/links';
import { FaixaFinalEmpresas, PaginaEmpresas } from '../../_site/moldura';

export const metadata: Metadata = {
  title: 'Provótica — Segurança e privacidade',
  description:
    'O provador roda no navegador com MediaPipe. A câmera e a foto do cliente nunca passam pelos servidores da Provótica.',
};

export default function EmpresasSegurancaPage() {
  return (
    <PaginaEmpresas ativo={linksEmpresas.seguranca}>
      <section className="bg-ink" style={{ padding: '80px 0' }}>
        <div className="wrap col" style={{ gap: 20, maxWidth: 900 }}>
          <span className="eyebrow">Segurança e privacidade</span>
          <h1 className="h1">O rosto do cliente fica no aparelho dele.</h1>
          <p className="lead" style={{ maxWidth: 700 }}>
            O provador roda no navegador. A câmera e a foto não passam pelos nossos servidores nem pelos seus.
          </p>
        </div>
      </section>

      <section className="sec">
        <div className="wrap col" style={{ gap: 40 }}>
          <div className="grid g3">
            <div className="card card-w col">
              <span style={{ color: 'var(--blue)' }}>
                <Icone nome="i-lock" style={{ width: 32, height: 32 }} />
              </span>
              <h3 className="h4">Processamento no aparelho</h3>
              <p className="muted">
                O rastreamento do rosto usa MediaPipe no navegador. Nenhuma imagem do cliente é enviada.
              </p>
            </div>
            <div className="card card-w col">
              <span style={{ color: 'var(--blue)' }}>
                <Icone nome="i-shield" style={{ width: 32, height: 32 }} />
              </span>
              <h3 className="h4">LGPD</h3>
              <p className="muted">
                Como a foto facial não chega até nossos servidores, o tratamento de imagem biométrica fica fora da sua
                operação.
              </p>
            </div>
            <div className="card card-w col">
              <span style={{ color: 'var(--blue)' }}>
                <Icone nome="i-file" style={{ width: 32, height: 32 }} />
              </span>
              <h3 className="h4">Contrato de tratamento (DPA)</h3>
              <p className="muted">
                Modelo de DPA para o seu jurídico, com os dados que tratamos: catálogo, uso agregado e contas.
              </p>
            </div>
          </div>

          <div className="grid g2">
            <div className="card card-w col">
              <h3 className="h4">O que tratamos</h3>
              <Tick
                itens={[
                  'Fotos das armações enviadas pela API',
                  'Contagem de provas por SKU, sem identificar pessoas',
                  'Dados da conta e da equipe no console',
                ]}
              />
            </div>
            <div className="card card-w col">
              <h3 className="h4">Proteção da conta</h3>
              <Tick
                itens={[
                  'Chaves de teste e de produção separadas',
                  'Domínios autorizados para o embed',
                  'Assinatura HMAC nos webhooks',
                  'Papéis e permissões por usuário (RBAC)',
                ]}
              />
            </div>
          </div>

          <div className="callout">
            <span className="pill" style={{ background: 'var(--ink)', color: 'var(--lime)' }}>
              Para o jurídico
            </span>
            <p style={{ flex: '1 1 400px', fontWeight: 600 }}>
              Peça o modelo de DPA e a política de privacidade completa.
            </p>
            <a className="btn btn-p btn-sm" href={linksEmpresas.vendas}>
              Pedir documentos
            </a>
          </div>
        </div>
      </section>

      <FaixaFinalEmpresas titulo="Tire suas dúvidas de segurança com a gente" />
    </PaginaEmpresas>
  );
}
