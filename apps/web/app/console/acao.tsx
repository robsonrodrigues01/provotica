'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
export function Acao({
  acao,
  conta,
  id,
  label,
  children,
}: {
  acao: string;
  conta: string;
  id?: string;
  label: string;
  children?: React.ReactNode;
}) {
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const router = useRouter();
  return (
    <form
      onSubmit={async (ev) => {
        ev.preventDefault();
        if (
          ocupado ||
          ([
            'excluir',
            'revogar',
            'remover',
            'rotacionar',
            'reprocessar',
          ].includes(acao) &&
            !confirm(label + '?'))
        )
          return;
        const form = ev.currentTarget;
        const corpo = new FormData(form);
        if (acao === 'enviar') {
          const fotos = corpo.getAll('photos');
          const lacuna = fotos.findIndex((f) => f instanceof File && !f.size);
          if (
            lacuna !== -1 &&
            fotos.slice(lacuna).some((f) => f instanceof File && f.size)
          ) {
            setAviso(
              'Preencha os ângulos opcionais em ordem, sem pular fotos.',
            );
            return;
          }
          corpo.delete('photos');
          for (const foto of fotos)
            if (foto instanceof File && foto.size) corpo.append('photos', foto);
        }
        setOcupado(true);
        setAviso('');
        try {
          const r = await fetch('/api/console/' + acao, {
            method: 'POST',
            headers: { 'x-console': conta },
            body: corpo,
          });
          const dados = await r.json();
          if (!r.ok) {
            setAviso(dados.erro);
            return;
          }
          form.reset();
          setAviso(
            dados.segredo
              ? 'Copie agora. Este valor só aparece uma vez. ' + dados.segredo
              : 'Concluído.',
          );
          router.refresh();
        } catch {
          setAviso(
            'Falha de comunicação. Confira o resultado antes de repetir.',
          );
        } finally {
          setOcupado(false);
        }
      }}
    >
      {children}
      {id && <input type="hidden" name="id" value={id} />}
      <button disabled={ocupado}>{ocupado ? 'Aguarde…' : label}</button>
      {aviso && (
        <output>
          {aviso}{' '}
          <button type="button" onClick={() => setAviso('')}>
            Fechar
          </button>
        </output>
      )}
    </form>
  );
}
