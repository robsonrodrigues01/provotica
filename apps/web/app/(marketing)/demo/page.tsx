import React from 'react';
import { SLUG_LOJA_EXEMPLO } from '@/lib/loja-demo';
import type { Metadata } from 'next';
import { Tick } from '../../_identidade/icones';
import { carregarCatalogo } from '@/lib/catalogo-publico';
import { links } from '../_site/links';
import { Pagina } from '../_site/moldura';
import { DemoCliente, type ArmacaoDemo } from './demo-cliente';
import { urlDaMidiaDemo } from './midia';

export const metadata: Metadata = {
  title: 'Provador de demonstração',
  description: 'Experimente o provador da Provótica: escolha uma armação, gire em 3D e prove no seu rosto pela câmera ou por foto.',
};

export const dynamic = 'force-dynamic';

// As armações vêm da loja de exemplo: só entram as que já têm o 3D gerado.

async function armacoesDaLojaExemplo(): Promise<ArmacaoDemo[]> {
  try {
    const catalogo = await carregarCatalogo(SLUG_LOJA_EXEMPLO);
    const publicada = process.env.NODE_ENV === 'production';
    return (catalogo?.produtos || []).flatMap((p) => {
      const glbUrl = p.glbChave ? urlDaMidiaDemo(p.urlGlb, publicada) : undefined;
      if (!glbUrl) return [];
      return [{
        id: p.id,
        marca: p.marca,
        nome: p.nome,
        glbUrl,
        fotoUrl: urlDaMidiaDemo(p.urlFotoFrente, publicada),
      }];
    });
  } catch {
    return [];
  }
}

export default async function DemoPage() {
  const armacoes = await armacoesDaLojaExemplo();

  return (
    <Pagina ativo={links.demo}>
      <section className="bg-s2" style={{ padding: '56px 0 72px' }}>
        <div
          className="wrap"
          style={{ display: 'flex', flexWrap: 'wrap', gap: 56, alignItems: 'center', justifyContent: 'center' }}
        >
          <div className="col" style={{ flex: '1 1 min(100%, 360px)', maxWidth: 400, gap: 20 }}>
            <span className="eyebrow" style={{ color: 'var(--blue)' }}>
              Provador de demonstração
            </span>
            <h1 className="h2" style={{ fontSize: 48, lineHeight: '50px' }}>
              Prove como seu cliente vai provar
            </h1>
            <p className="lead">
              Escolha uma armação, gire o 3D e prove no seu rosto. Em uma loja de verdade, o cliente escolhe o try-on
              ao vivo ou o try-on por foto.
            </p>
            <Tick
              itens={[
                'O rastreio do rosto roda no aparelho',
                'A foto não sai do celular',
                'Botão fixo para falar com a loja',
              ]}
            />
            <div className="row">
              <a className="btn btn-p btn-lg" href={links.cadastro()}>
                Criar minha loja
              </a>
              <a className="btn btn-o btn-lg" href={links.precos}>
                Ver preços
              </a>
            </div>
          </div>

          <DemoCliente armacoes={armacoes} />
        </div>
      </section>
    </Pagina>
  );
}
