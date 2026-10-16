// @provotica/db — ponto de entrada do pacote
export { withLoja, resolverLojaPorSlug, getSqlApp, getSqlOwner, closeAll } from "./connection";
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
} from "./lojas";
