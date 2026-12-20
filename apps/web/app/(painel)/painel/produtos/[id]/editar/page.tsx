import { notFound, redirect } from 'next/navigation';
import { exigirSessao } from '@/lib/sessao';
import { resolverLojaAtivaDoUsuario } from '@/lib/loja-da-sessao';
import { obterProduto } from '@provotica/db';
import { obterArmazenamento, formatarProdutoDetalhes } from '@/lib/produtos-api';
import { ProdutoForm } from '../../produto-form';
import '../../../painel-paginas.css';
import '../../editar-armacao.css';

interface EditarProdutoPageProps {
  params: Promise<{ id: string }>;
}

export default async function EditarProdutoPage({
  params,
}: EditarProdutoPageProps) {
  const { id } = await params;
  const sessao = await exigirSessao();
  const loja = await resolverLojaAtivaDoUsuario(sessao.usuario.id);

  if (!loja) {
    redirect('/painel');
  }

  const produto = await obterProduto(loja.id, id);
  if (!produto) {
    notFound();
  }

  const armazenamento = obterArmazenamento();
  const produtoFormatado = formatarProdutoDetalhes(produto, armazenamento);

  return <ProdutoForm produtoInicial={produtoFormatado} />;
}
