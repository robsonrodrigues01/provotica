'use client';
import { useState } from 'react';
import type { Estilo } from '@/lib/embed-config';

export default function Editor({
  scriptUrl,
  inicial,
  ambiente,
}: {
  scriptUrl: string;
  inicial: Estilo;
  ambiente: string;
}) {
  const [cfg, set] = useState(inicial);
  const [msg, say] = useState('');
  const snippet = `<script src="${scriptUrl}" data-key="pk_${ambiente}_SUA_CHAVE" data-sku="SEU_SKU" data-lang="${cfg.idioma}"></script>`;
  return (
    <>
      <p>Personalize o botão para todos os domínios e ambientes da empresa.</p>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit,minmax(min(270px,100%),1fr))',
          gap: 18,
        }}
      >
        <form
          className="bloco"
          style={{ display: 'grid', gap: 18 }}
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const r = await fetch('/api/console/embed', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(cfg),
              });
              say(r.ok ? 'Alterações salvas.' : 'Não foi possível salvar.');
            } catch {
              say('Verifique a conexão e tente novamente.');
            }
          }}
        >
          <label>
            Texto do botão{' '}
            <input
              required
              maxLength={60}
              value={cfg.texto}
              onChange={(e) => set({ ...cfg, texto: e.target.value })}
            />
          </label>
          {(['fundo', 'cor'] as const).map((k) => (
            <label key={k}>
              {k === 'fundo' ? 'Cor do botão' : 'Cor do texto'}{' '}
              <input
                type="color"
                style={{ padding: 2, verticalAlign: 'middle' }}
                value={cfg[k]}
                onChange={(e) => set({ ...cfg, [k]: e.target.value })}
              />{' '}
              {cfg[k]}
            </label>
          ))}
          <label>
            Idioma{' '}
            <select
              value={cfg.idioma}
              onChange={(e) => set({ ...cfg, idioma: e.target.value })}
            >
              <option value="pt-BR">Português</option>
              <option value="en">English</option>
              <option value="es">Español</option>
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              checked={cfg.selo}
              onChange={(e) => set({ ...cfg, selo: e.target.checked })}
            />{' '}
            Exibir selo da Provótica
          </label>
          <button>Salvar alterações</button>
        </form>
        <section
          className="bloco"
          style={{
            textAlign: 'center',
            display: 'grid',
            placeContent: 'center',
            gap: 20,
          }}
        >
          <small>Prévia do botão</small>
          <span
            style={{
              background: cfg.fundo,
              color: cfg.cor,
              padding: '14px 22px',
              borderRadius: 12,
              font: '600 16px system-ui',
            }}
          >
            {cfg.texto}
          </span>
          {cfg.selo && <p>tecnologia Provótica</p>}
        </section>
      </div>
      <p role="status">{msg}</p>
      <section className="bloco">
        <h2>Instalação</h2>
        <p>
          Substitua a chave publicável e o SKU. Cole este código no local do
          botão em um domínio verificado.
        </p>
        <pre style={{ whiteSpace: 'pre-wrap', margin: '20px 0' }}>
          {snippet}
        </pre>
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(snippet);
              say('Código copiado.');
            } catch {
              say('Selecione o código e copie manualmente.');
            }
          }}
        >
          Copiar snippet
        </button>
      </section>
    </>
  );
}
