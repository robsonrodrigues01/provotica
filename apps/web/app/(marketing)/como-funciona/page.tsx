import { gerar3dHabilitado } from '@/lib/gerar-3d';
import React from 'react';
import type { Metadata } from 'next';
import { Armacao, Icone, Tick } from '../../_identidade/icones';
import { links } from '../_site/links';
import { Pagina } from '../_site/moldura';

export const metadata: Metadata = {
  title: 'Como funciona',
  description: 'Do cadastro da ótica à prova virtual: crie a loja, cadastre as armações pelo celular e divulgue o link.',
};

const linha: React.CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 48, alignItems: 'center' };

export default function ComoFuncionaPage() {
  const gerar3d = gerar3dHabilitado();
  return (
    <Pagina ativo={links.como}>
      <section className="bg-blue" style={{ padding: '72px 0' }}>
        <div className="wrap center col" style={{ alignItems: 'center', gap: 20 }}>
          <span className="eyebrow">Como funciona</span>
          <h1 className="h1" style={{ maxWidth: 860 }}>
            Do cadastro à prova virtual, sem complicação
          </h1>
          <p className="lead" style={{ maxWidth: 640 }}>
            Você cuida das armações. A Provótica cuida do catálogo{gerar3d ? ', do 3D' : ''} e do provador.
          </p>
        </div>
      </section>

      <section className="sec">
        <div className="wrap col" style={{ gap: 72 }}>
          <div style={linha}>
            <div className="col" style={{ flex: '1 1 380px', gap: 16 }}>
              <span className="step-n">1</span>
              <h2 className="h2">Cadastre sua ótica</h2>
              <p className="lead">
                Informe o nome, o e-mail e o WhatsApp. Confirme o e-mail e escolha o endereço da sua loja, como
                oticaexemplo.provotica.com.br.
              </p>
              <Tick itens={gerar3d ? ['Leva poucos minutos', '10 créditos de 3D de boas-vindas por loja'] : ['Leva poucos minutos']} />
            </div>
            <div className="card card-w col" style={{ flex: '1 1 380px' }}>
              <div className="field">
                <span className="lbl">Endereço da loja</span>
                <div className="row" style={{ gap: 0, flexWrap: 'nowrap' }}>
                  <div className="inp" style={{ borderRadius: '8px 0 0 8px', flex: 1, minWidth: 0 }}>
                    oticaexemplo
                  </div>
                  <div
                    style={{
                      minHeight: 48,
                      padding: '0 14px',
                      display: 'flex',
                      alignItems: 'center',
                      background: 'var(--s2)',
                      border: '1.5px solid var(--ctl)',
                      borderLeft: 0,
                      borderRadius: '0 8px 8px 0',
                      fontWeight: 600,
                      color: 'var(--muted)',
                    }}
                  >
                    .provotica.com.br
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div style={linha}>
            <div style={{ flex: '1 1 380px', display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'center' }}>
              <div className="col-s" style={{ flex: '1 1 150px' }}>
                <div className="shot" style={{ aspectRatio: '4/5', background: '#fff', border: '1px solid var(--line)' }}>
                  <Armacao style={{ width: '78%' }} />
                </div>
                <span className="small muted center">5 fotos guiadas pela câmera</span>
              </div>
              {gerar3d && (
                <>
                  <Icone nome="i-arrow" style={{ width: 32, height: 32, color: 'var(--blue)' }} />
                  <div className="col-s" style={{ flex: '1 1 180px' }}>
                    <div className="v3d" style={{ aspectRatio: '4/5', width: '100%' }}>
                      <span className="pill pill-lime t3">3D</span>
                      <span className="sh" />
                      <Armacao className="gl v3s" style={{ width: '74%', height: 'auto' }} />
                      <span className="hn">
                        <Icone nome="i-rot" style={{ width: 16, height: 16 }} />
                        Gire
                      </span>
                    </div>
                    <span className="small muted center">Modelo 3D gerado</span>
                  </div>
                </>
              )}
            </div>
            <div className="col" style={{ flex: '1 1 380px', gap: 16 }}>
              <span className="step-n">2</span>
              <h2 className="h2">Cadastre as armações pelo celular</h2>
              <p className="lead">
                A câmera guia as 5 fotos de cada armação: frente, os dois lados, trás e cima.
                {gerar3d
                  ? ' A IA preenche os dados e escreve a descrição, e a Provótica gera o 3D por 1 crédito. Você não envia arquivo nenhum.'
                  : ' Preencha a ficha e escreva a descrição para publicar a armação no catálogo.'}
              </p>
              <Tick itens={[
                'Armações ilimitadas no plano Vitrine',
                ...(gerar3d ? ['Fotos tratadas com fundo branco', 'Créditos a partir de R$9,90'] : []),
              ]} />
            </div>
          </div>

          <div style={linha}>
            <div className="col" style={{ flex: '1 1 380px', gap: 16 }}>
              <span className="step-n">3</span>
              <h2 className="h2">Divulgue o link</h2>
              <p className="lead">
                Coloque o endereço no Instagram, no Google e no WhatsApp. Seu cliente abre o catálogo, escolhe a armação
                e toca em &quot;Provar no meu rosto&quot;.
              </p>
            </div>
            <div className="card card-w col" style={{ flex: '1 1 380px' }}>
              <div className="row" style={{ gap: 12 }}>
                <span className="pill pill-lime">Câmera ao vivo</span>
                <span className="pill">Ou foto</span>
              </div>
              <p className="muted">A câmera abre no navegador do celular, sem baixar aplicativo.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="sec bg-ink">
        <div className="wrap" style={linha}>
          <div className="col" style={{ flex: '1 1 420px', gap: 16 }}>
            <span className="eyebrow">Privacidade do cliente</span>
            <h2 className="h2">A foto não sai do celular</h2>
            <p className="lead">
              O rastreio do rosto roda no próprio aparelho. Sua loja não recebe a imagem do cliente e a Provótica também
              não.
            </p>
          </div>
          <div style={{ flex: '1 1 260px', display: 'flex', justifyContent: 'center' }}>
            <span
              style={{
                width: 160,
                height: 160,
                borderRadius: '50%',
                background: 'var(--lime)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--ink)',
              }}
            >
              <Icone nome="i-lock" style={{ width: 72, height: 72 }} />
            </span>
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap col" style={{ gap: 32 }}>
          <h2 className="h2 center">Depois que a loja está no ar</h2>
          <div className="grid g3">
            <div className="card col-s">
              <h3 className="h4">Cliente chama no WhatsApp</h3>
              <p className="muted">Botão fixo &quot;Falar com a loja&quot; no provador e na página do produto.</p>
            </div>
            <div className="card col-s">
              <h3 className="h4">Você vê os indicadores</h3>
              <p className="muted">Quais armações são mais provadas e quantos clientes chamaram.</p>
            </div>
            <div className="card col-s">
              <h3 className="h4">Cobrança simples</h3>
              <p className="muted">Vitrine por loja, por Pix ou cartão, pela AbacatePay.</p>
            </div>
          </div>
          <div className="row" style={{ justifyContent: 'center' }}>
            <a className="btn btn-p btn-lg" href={links.cadastro()}>
              Criar minha loja
            </a>
            <a className="btn btn-o btn-lg" href={links.demo}>
              Ver o provador
            </a>
          </div>
        </div>
      </section>
    </Pagina>
  );
}
