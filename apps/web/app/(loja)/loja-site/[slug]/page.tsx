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
    <div className="page-container">
      <header className="page-header">
        <h1>{loja.nome}</h1>
        <p className="text-muted">Catálogo digital e provador virtual</p>
      </header>

      <main className="form-stack">
        <section className="card" style={{ textAlign: 'center', padding: '36px 20px' }}>
          <h2>Vitrine de Armações</h2>
          <p className="text-muted" style={{ maxWidth: 420, margin: '0 auto 20px auto' }}>
            Nossa vitrine de armações e modelos está sendo preparada com as melhores opções para você experimentar.
          </p>
          <div
            style={{
              display: 'inline-flex',
              padding: '8px 16px',
              backgroundColor: 'var(--surface-subtle)',
              borderRadius: 'var(--radius-control)',
              color: 'var(--muted)',
              fontSize: '0.875rem',
            }}
          >
            Em breve catálogo completo disponível
          </div>
        </section>
      </main>
    </div>
  );
}
