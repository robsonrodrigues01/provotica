import type { Metadata } from 'next';
import { SdkTabs } from '../_components/SdkTabs';

export const metadata: Metadata = {
  title: 'SDKs e exemplos',
};

export default function DocSdksPage() {
  return (
    <>
      <h1>SDKs e exemplos</h1>
      <p className="pv-docs-lead">
        Exemplos práticos em Node, PHP e curl para enviar uma armação, acompanhar o job 3D,
        baixar o GLB e verificar webhooks assinados. O pacote{' '}
        <span className="pv-docs-mono">@provotica/sdk</span> ainda não foi publicado: os
        exemplos usam a API direto.
      </p>

      <SdkTabs />
    </>
  );
}
