import type { Metadata } from 'next';
import React from 'react';
import { Armacao, Icone, Tick } from '../../../_identidade/icones';
import { linksEmpresas } from '../../_site/links';
import { FaixaFinalEmpresas, PaginaEmpresas } from '../../_site/moldura';

export const metadata: Metadata = {
  title: 'Provótica — API de geração de 3D',
  description:
    'Uma API para transformar as fotos do seu catálogo em modelos 3D GLB prontos para o provador virtual.',
};

export default function EmpresasApiPage() {
  return (
    <PaginaEmpresas ativo={linksEmpresas.api}>
      <section className="bg-blue" style={{ padding: '80px 0' }}>
        <div className="wrap col" style={{ gap: 20, maxWidth: 900 }}>
          <span className="eyebrow">API de geração de 3D</span>
          <h1 className="h1">Fotos da armação entram, GLB sai.</h1>
          <p className="lead" style={{ maxWidth: 700 }}>
            Uma API para transformar as fotos do seu catálogo em modelos 3D prontos para o provador virtual.
          </p>
          <div className="row">
            <a className="btn btn-l btn-lg" href={linksEmpresas.vendas}>
              Falar com vendas
            </a>
            <a className="btn btn-ow btn-lg" href={linksEmpresas.docsApi}>
              Referência da API
            </a>
          </div>
        </div>
      </section>

      <section className="sec bg-s2">
        <div className="wrap col" style={{ gap: 32 }}>
          <div className="col-s center" style={{ maxWidth: 720, margin: '0 auto' }}>
            <span className="eyebrow">Veja o resultado</span>
            <h2 className="h2">Da foto da armação ao modelo 3D que o cliente gira</h2>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24, alignItems: 'center', justifyContent: 'center' }}>
            <div className="col-s" style={{ flex: '1 1 320px', maxWidth: 460 }}>
              <div className="shot" style={{ aspectRatio: '4/3', background: '#fff', border: '1px solid var(--line)' }}>
                <Armacao style={{ width: '70%', color: '#06113D' }} />
              </div>
              <span className="small muted center">Entrada: fotos da armação</span>
            </div>
            <span style={{ color: 'var(--blue)' }}>
              <Icone nome="i-bolt" style={{ width: 36, height: 36 }} />
            </span>
            <div className="col-s" style={{ flex: '1 1 320px', maxWidth: 460 }}>
              <div className="v3d" style={{ aspectRatio: '4/3', width: '100%' }}>
                <span className="pill pill-lime t3">3D</span>
                <span className="sh" />
                <Armacao className="gl v3s" style={{ width: '62%', height: 'auto', color: '#06113D' }} />
                <span className="hn">
                  <Icone nome="i-rot" style={{ width: 16, height: 16 }} />
                  Toque e arraste para girar
                </span>
              </div>
              <span className="small muted center">Saída: modelo GLB</span>
            </div>
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap col" style={{ gap: 40 }}>
          <div className="col-s" style={{ maxWidth: 720 }}>
            <span className="eyebrow">O que é</span>
            <h2 className="h2">Cada armação vira um modelo 3D pronto para o seu site</h2>
          </div>
          <div className="grid g3">
            <div className="card card-w col">
              <span style={{ color: 'var(--blue)' }}>
                <Icone nome="i-image" style={{ width: 32, height: 32 }} />
              </span>
              <h3 className="h4">Entrada</h3>
              <p className="muted">
                Fotos da armação em ângulos definidos, com fundo limpo. O guia de fotos explica o que é aceito.
              </p>
            </div>
            <div className="card card-w col">
              <span style={{ color: 'var(--blue)' }}>
                <Icone nome="i-cube" style={{ width: 32, height: 32 }} />
              </span>
              <h3 className="h4">Saída</h3>
              <p className="muted">
                Arquivo GLB, formato aberto que roda no provador da Provótica e em visualizadores 3D.
              </p>
            </div>
            <div className="card card-w col">
              <span style={{ color: 'var(--blue)' }}>
                <Icone nome="i-clock" style={{ width: 32, height: 32 }} />
              </span>
              <h3 className="h4">Prazo</h3>
              <p className="muted">
                Processamento assíncrono com revisão de qualidade. O resultado chega por webhook ou por consulta do job.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="sec bg-s2">
        <div className="wrap" style={{ display: 'flex', flexWrap: 'wrap', gap: 48, alignItems: 'flex-start' }}>
          <div className="col" style={{ flex: '1 1 400px', gap: 16 }}>
            <span className="eyebrow">Na prática</span>
            <h2 className="h2">Uma chamada para enviar, um aviso quando acabar</h2>
            <Tick
              itens={[
                'Envie a armação com o SKU da sua loja',
                'Acompanhe o status do job ou receba o webhook',
                'Baixe o GLB e guarde no seu catálogo',
                "Teste no sandbox, sem cobrança, com marca d'água",
              ]}
            />
          </div>
          <div style={{ flex: '1 1 520px', minWidth: 0 }}>
            <pre className="code">
              <code>
                <span className="c"># exemplo ilustrativo</span>
                {'\n'}curl -X POST https://api.provotica.com.br/v1/frames \{'\n'}  -H &quot;Authorization: Bearer{' '}
                <span className="s">sk_live_...</span>&quot; \{'\n'}  -F sku=&quot;<span className="s">ARM-0042</span>
                &quot; \{'\n'}  -F photos=@frente.jpg -F photos=@lateral.jpg{'\n\n'}
                <span className="c"># resposta</span>
                {'\n'}
                {'{ "job_id": "'}
                <span className="s">job_8f2a</span>
                {'", "status": "'}
                <span className="k">queued</span>
                {'" }'}
              </code>
            </pre>
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap col" style={{ gap: 32 }}>
          <div className="col-s" style={{ maxWidth: 720 }}>
            <span className="eyebrow">Especificações</span>
            <h2 className="h2">O que você precisa saber</h2>
          </div>
          <div className="card card-w">
            <div className="kv">
              <span>Formato de entrada</span>
              <span>JPG ou PNG (frente, lateral e três quartos)</span>
            </div>
            <div className="kv">
              <span>Formato de saída</span>
              <span>GLB</span>
            </div>
            <div className="kv">
              <span>Autenticação</span>
              <span>Chave secreta server-side (sk_live_... ou sk_test_...)</span>
            </div>
            <div className="kv">
              <span>Controle de qualidade</span>
              <span>Revisão de qualidade pela equipe Provótica antes da entrega</span>
            </div>
            <div className="kv">
              <span>Reprovação</span>
              <span>Aviso com o motivo e pedido de novas fotos</span>
            </div>
            <div className="kv" style={{ border: 0 }}>
              <span>Ambiente de teste</span>
              <span>Sem cobrança, com marca d&apos;água</span>
            </div>
          </div>
        </div>
      </section>

      <FaixaFinalEmpresas titulo="Gere o 3D do seu catálogo" />
    </PaginaEmpresas>
  );
}
