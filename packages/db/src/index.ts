// @provotica/db: ponto de entrada do pacote
export {
  withLoja,
  resolverLojaPorSlug,
  getSqlApp,
  getSqlOwner,
  closeAll,
  reintentarConexao,
  ehErroConexao,
} from "./connection";
export {
  ErroLoja,
  slugStatus,
  criarLoja,
  trocarSlug,
  lojaDoUsuario,
  type StatusSlug,
  type CriarLojaParams,
  type TrocarSlugParams,
  type LojaUsuario,
  type CodigoErroLoja,
} from "./lojas";
export {
  listarProdutos,
  obterProduto,
  contarProdutos,
  criarProduto,
  atualizarProduto,
  removerProduto,
  type ProdutoResumo,
  type ProdutoDetalhes,
  type FotoExtra,
  type CriarProdutoDados,
  type AtualizarProdutoDados,
  type ResultadoAtualizacaoProduto,
} from "./produtos";
export {
  obterConfiguracoes,
  salvarConfiguracoes,
  CONFIGURACOES_PADRAO,
  type ConfiguracoesLoja,
  type SalvarConfiguracoesDados,
  type ResultadoSalvarConfiguracoes,
} from "./configuracoes";
export {
  obterCatalogoPorSlug,
  obterProdutoPublicoPorSlug,
  type LojaPublica,
  type ConfigPublica,
  type FotoPublica,
  type ProdutoPublico,
  type CatalogoPublico,
  type DetalhesProdutoPublico,
} from "./catalogo";
