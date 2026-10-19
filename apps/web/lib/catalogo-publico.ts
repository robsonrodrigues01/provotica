import { cache } from 'react';
import {
  obterCatalogoPorSlug,
  obterDisponibilidadeLojaPorSlug,
  type CatalogoPublico,
  type LojaPublica,
  type ConfigPublica,
  type ProdutoPublico,
} from '@provotica/db';
import { criarArmazenamento } from '@provotica/storage';
import { obterDependenciasBilling } from '@/lib/billing';
import { acessoDaAssinatura } from '@provotica/billing';

export type { CatalogoPublico, LojaPublica, ConfigPublica, ProdutoPublico };

export interface DisponibilidadeLojaResultado {
  disponivel: boolean;
  nomeLoja?: string;
  acesso?: string;
}

export const verificarDisponibilidadeLoja = cache(
  async (slug: string): Promise<DisponibilidadeLojaResultado> => {
    try {
      const info = await obterDisponibilidadeLojaPorSlug(slug);
      if (!info) {
        return { disponivel: false };
      }

      const deps = obterDependenciasBilling();
      const agora = deps.agora();
      const acesso = acessoDaAssinatura(info.assinatura as any, agora);
      const disponivel = acesso === 'liberado' || acesso === 'painel_bloqueado';

      return {
        disponivel,
        nomeLoja: info.nome,
        acesso,
      };
    } catch {
      return { disponivel: false };
    }
  }
);

export interface FotoExtraComUrl {
  chave: string;
  ordem: number;
  url: string;
}

export interface ProdutoComUrls extends ProdutoPublico {
  urlFotoFrente: string;
  urlFotoLado: string | null;
  urlGlb: string | null;
  temGlb: boolean;
  fotosExtrasComUrl: FotoExtraComUrl[];
}

export interface CatalogoPublicoComUrls {
  loja: LojaPublica;
  config: ConfigPublica & { urlLogo: string | null };
  produtos: ProdutoComUrls[];
}

export function urlsPublicas(catalogo: CatalogoPublico): CatalogoPublicoComUrls {
  const arm = criarArmazenamento();
  const urlLogo = catalogo.config.logoChave
    ? arm.urlPublica(catalogo.config.logoChave)
    : null;

  const produtos: ProdutoComUrls[] = catalogo.produtos.map((p) => {
    const urlFotoFrente = p.fotoFrenteChave
      ? arm.urlPublica(p.fotoFrenteChave)
      : '';
    const urlFotoLado = p.fotoLadoChave ? arm.urlPublica(p.fotoLadoChave) : null;
    const urlGlb = p.glbChave ? arm.urlPublica(p.glbChave) : null;
    const fotosExtrasComUrl: FotoExtraComUrl[] = (p.fotosExtras || []).map((f) => ({
      chave: f.chave,
      ordem: f.ordem,
      url: arm.urlPublica(f.chave),
    }));

    return {
      ...p,
      urlFotoFrente,
      urlFotoLado,
      urlGlb,
      temGlb: Boolean(p.glbChave),
      fotosExtrasComUrl,
    };
  });

  return {
    ...catalogo,
    config: {
      ...catalogo.config,
      urlLogo,
    },
    produtos,
  };
}

export const carregarCatalogo = cache(
  async (slug: string): Promise<CatalogoPublicoComUrls | null> => {
    const catalogo = await obterCatalogoPorSlug(slug);
    if (!catalogo) {
      return null;
    }
    return urlsPublicas(catalogo);
  }
);
