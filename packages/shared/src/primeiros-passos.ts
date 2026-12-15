// "Primeiros passos" do painel: o que falta para a loja ficar no ar, calculado dos dados reais da loja.

export interface EntradaPrimeirosPassos {
  planoAtivo: boolean;
  gerar3d: boolean;
  cadastros: { status: string; fotosCapturadas: number; temGlb: boolean }[];
}

export interface PassoInicial {
  chave: 'plano' | 'armacao' | 'tres_d' | 'publicar';
  titulo: string;
  descricao: string;
  href: string;
  feito: boolean;
}

export interface ResultadoPrimeirosPassos {
  passos: PassoInicial[];
  total: number;
  concluidos: number;
  atual: PassoInicial | null;
  completo: boolean;
}

export function primeirosPassos({ planoAtivo, gerar3d, cadastros }: EntradaPrimeirosPassos): ResultadoPrimeirosPassos {
  const publicada = cadastros.some((c) => c.status === 'publicada');
  const passos: PassoInicial[] = [
    {
      chave: 'plano',
      titulo: 'Ativar o plano',
      descricao: 'Escolha mensal ou anual e pague por Pix ou cartão.',
      href: '/painel/contratar',
      feito: planoAtivo,
    },
    {
      chave: 'armacao',
      titulo: 'Cadastrar a primeira armação',
      descricao: gerar3d
        ? 'A câmera guia as 5 fotos e a IA escreve a descrição.'
        : 'Tire as 5 fotos, preencha a ficha e escreva a descrição.',
      href: '/painel/armacoes',
      feito: cadastros.some((c) => ['fotos_ok', 'gerando', 'pronta', 'publicada'].includes(c.status)
        || (!gerar3d && c.status === 'refazer_foto' && c.fotosCapturadas === 5)),
    },
  ];
  if (gerar3d) {
    const gerado = cadastros.some((c) => c.temGlb && ['pronta', 'publicada'].includes(c.status));
    passos.push({
      chave: 'tres_d',
      titulo: 'Gerar o 3D',
      descricao: publicada && !gerado
        ? 'Use um cadastro ainda não publicado para gerar o 3D.'
        : 'Usa 1 crédito. Você ganha 10 de boas-vindas.',
      href: '/painel/armacoes',
      feito: gerado,
    });
  }
  passos.push({
    chave: 'publicar',
    titulo: 'Publicar na loja',
    descricao: gerar3d ? 'A armação aparece no seu catálogo, com o provador.' : 'A armação aparece no catálogo com suas fotos e ficha.',
    href: gerar3d ? '/painel/armacoes?filtro=prontas' : '/painel/armacoes',
    feito: cadastros.some((c) => c.status === 'publicada' && (!gerar3d || c.temGlb)),
  });

  const concluidos = passos.filter((p) => p.feito).length;
  const atual = passos.find((p) => !p.feito) ?? null;
  return { passos, total: passos.length, concluidos, atual, completo: atual === null };
}
