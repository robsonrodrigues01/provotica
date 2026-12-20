import { exigirConsole } from '@/lib/console-empresa';
import { obterEstilo } from '@/lib/embed-dados';
import Editor from './editor';

export default async function Embed() {
  const { empresaId, ambiente } = await exigirConsole('embed');
  return (
    <>
      <h1>Provador incorporado</h1>
      <Editor
        key={empresaId}
        inicial={await obterEstilo(empresaId)}
        ambiente={ambiente}
      />
    </>
  );
}
