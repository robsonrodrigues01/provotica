// "Primeiros passos" do painel: o que falta para a loja ficar no ar, calculado dos dados reais da loja.

export interface EntradaPrimeirosPassos {
  planoAtivo: boolean;
  cadastros: { status: string; fotosCapturadas: number }[];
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

const ALGUM = (cadastros: EntradaPrimeirosPassos['cadastros'], status: string[]) => cadastros.some((c) => status.includes(c.status));

export function primeirosPassos({ planoAtivo, cadastros }: EntradaPrimeirosPassos): ResultadoPrimeirosPassos {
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
      descricao: 'A câmera guia as 5 fotos e a IA escreve a descrição.',
      href: '/painel/armacoes',
      feito: ALGUM(cadastros, ['fotos_ok', 'gerando', 'pronta', 'publicada']),
    },
    {
      chave: 'tres_d',
      titulo: 'Gerar o 3D',
      descricao: 'Usa 1 crédito. Você ganha 10 de boas-vindas.',
      href: '/painel/armacoes',
      feito: ALGUM(cadastros, ['pronta', 'publicada']),
    },
    {
      chave: 'publicar',
      titulo: 'Publicar na loja',
      descricao: 'A armação aparece no seu catálogo, com o provador.',
      href: '/painel/armacoes?filtro=prontas',
      feito: ALGUM(cadastros, ['publicada']),
    },
  ];

  const concluidos = passos.filter((p) => p.feito).length;
  const atual = passos.find((p) => !p.feito) ?? null;
  return { passos, total: passos.length, concluidos, atual, completo: atual === null };
}
