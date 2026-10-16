import { notFound } from 'next/navigation';
import { resolverLojaPorSlug } from '@provotica/db';

interface LojaPageProps {
  params: Promise<{ slug: string }> | { slug: string };
}

export default async function LojaPage({ params }: LojaPageProps) {
  const resolvedParams = await params;
  const slug = resolvedParams.slug;

  const loja = await resolverLojaPorSlug(slug);

  if (!loja) {
    notFound();
  }

  return (
    <main>
      <h1>{loja.nome}</h1>
    </main>
  );
}
