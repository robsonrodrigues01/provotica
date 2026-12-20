import { withEmpresa } from '@provotica/db';
import { padrao, validarEstilo } from './embed-config';

export function obterEstilo(id: string) {
  return withEmpresa(id, async (tx) => {
    const [e] =
      await tx`SELECT embed_config, mostrar_selo_provotica FROM empresas WHERE id = ${id}`;
    return {
      ...(validarEstilo(e?.embed_config) ?? padrao),
      selo: e.mostrar_selo_provotica,
    };
  });
}
