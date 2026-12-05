// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { POSICOES_FOTO } from '@provotica/shared';
import { Assistente } from '@/app/(painel)/painel/armacoes/[id]/assistente';

vi.mock('next/navigation', () => ({ useRouter: () => ({}) }));
vi.mock('next/link', () => ({ default: 'a' }));
vi.mock('@/app/(painel)/painel/armacoes/[id]/camera', () => ({
  Camera: ({ onSemCamera }: { onSemCamera: () => void }) => React.createElement('button', { onClick: onSemCamera }, 'Negar câmera'),
  arquivoParaJpeg: vi.fn(async () => ({ blob: new Blob(['foto']), nitida: true })),
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const inicial = {
  id: 'armacao', status: 'fotos_ok' as const, marca: 'Exemplo', modelo: 'Solar', descricao: null,
  material: 'acetato', precoCentavos: null, frenteMm: 52, ponteMm: 18, hasteMm: 140,
  corArmacao: null, corLente: null, geracaoErro: null, glbUrl: null, extras: [],
  capturas: POSICOES_FOTO.map((posicao) => ({ posicao, url: `https://exemplo.test/${posicao}.jpg`, urlTratada: null })),
};

it.each(['captura', 'rede', 'http', 'extras'] as const)('mantém a continuidade dos seletores de foto no cenário %s', async (etapa) => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  let concluirUpload!: (resposta: Response) => void;
  const upload = new Promise<Response>((resolve) => { concluirUpload = resolve; });
  let falhou = false;
  const fetch = vi.fn(async (caminho: string, _init?: RequestInit) => {
    if ((etapa === 'rede' || etapa === 'http') && !falhou) {
      falhou = true;
      if (etapa === 'rede') throw new Error('conexão caiu');
      return Response.json({ erro: 'Foto recusada' }, { status: 409 });
    }
    return caminho.endsWith('/descricao') ? Response.json(inicial) : upload;
  });
  vi.stubGlobal('fetch', fetch);
  // O jsdom não implementa o topo modal do navegador.
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
    close: { configurable: true, value(this: HTMLDialogElement) { this.open = false; } },
  });
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL() { return 'blob:previa'; }
    static revokeObjectURL() {}
  });
  const destino = document.body.appendChild(document.createElement('div'));
  const raiz = createRoot(destino);
  const botao = (rotulo: string) => [...destino.querySelectorAll('button')].find((b) => b.textContent === rotulo);
  const click = (rotulo: string) => act(async () => { botao(rotulo)!.click(); });
  const acionamentos = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});
  const conferirSeletor = async (rotulo: string, capture: string | null) => {
    const seletor = botao(rotulo);
    expect(seletor).toBeDefined();
    expect(seletor?.type).toBe('button');
    seletor?.focus();
    expect(document.activeElement).toBe(seletor);
    await click(rotulo);
    const campo = acionamentos.mock.instances.at(-1);
    if (!(campo instanceof HTMLInputElement)) throw new Error('O botão não acionou o seletor de arquivos');
    expect(campo.type).toBe('file');
    expect(campo.getAttribute('capture')).toBe(capture);
    return campo;
  };
  const selecionarFoto = (campo: HTMLInputElement) => act(async () => {
    Object.defineProperty(campo, 'files', { configurable: true, value: [new File(['foto'], 'foto.jpg', { type: 'image/jpeg' })] });
    campo.dispatchEvent(new Event('change', { bubbles: true }));
  });

  try {
    const cadastro = etapa === 'extras' ? inicial : { ...inicial, capturas: inicial.capturas.slice(0, -1) };
    await act(async () => {
      raiz.render(React.createElement(Assistente, { inicial: cadastro, gerar3d: false, saldo: 0, urlLoja: 'https://exemplo.test' }));
    });
    if (etapa !== 'extras') {
      await conferirSeletor('Escolher uma foto da galeria', null);
      botao('Abrir a câmera')!.focus();
      await click('Abrir a câmera');
      botao('Negar câmera')!.focus();
      await click('Negar câmera');
      if (etapa === 'captura') expect(document.activeElement).toBe(botao('Tirar ou escolher a foto'));
      const campo = await conferirSeletor('Tirar ou escolher a foto', 'environment');
      await selecionarFoto(campo);
      expect(destino.querySelector('[aria-label="Conferir a foto"] img')?.getAttribute('src')).toBe('blob:previa');
      if (etapa === 'captura') {
        const dialogo = destino.querySelector('dialog[open]')!;
        expect(dialogo).not.toBeNull();
        expect(document.activeElement).toBe(botao('Ficou boa'));
        const tab = (shiftKey: boolean) => document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true }));
        expect(tab(false)).toBe(false);
        expect(document.activeElement).toBe(botao('Tirar de novo'));
        expect(tab(true)).toBe(false);
        expect(document.activeElement).toBe(botao('Ficou boa'));
        await click('Tirar de novo');
        expect(document.activeElement).toBe(botao('Tirar ou escolher a foto'));
        await selecionarFoto(campo);
        const reaberto = destino.querySelector('dialog[open]')!;
        await act(async () => { reaberto.dispatchEvent(new Event('cancel', { cancelable: true })); });
        expect(document.activeElement).toBe(botao('Tirar ou escolher a foto'));
        await selecionarFoto(campo);
        await click('Ficou boa');
      } else {
        await click('Ficou boa');
        expect(destino.querySelector('[aria-label="Conferir a foto"] [role="alert"]')?.textContent)
          .toContain(etapa === 'rede' ? 'conexão' : 'Foto recusada');
        expect(botao('Ficou boa')?.disabled).toBe(false);
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(destino.querySelector('[aria-label="Conferir a foto"] img')?.getAttribute('src')).toBe('blob:previa');
        await click('Ficou boa');
        expect(fetch).toHaveBeenCalledTimes(2);
        // Cada tentativa tem o seu próprio sinal de cancelamento; o resto do pedido (caminho, método, cabeçalhos e corpo) é idêntico.
        const semSinal = ([caminho, init]: [string, RequestInit?]) => [caminho, { ...init, signal: undefined }];
        expect(semSinal(fetch.mock.calls[1])).toEqual(semSinal(fetch.mock.calls[0]));
        expect(fetch.mock.calls[1][1]?.signal).not.toBe(fetch.mock.calls[0][1]?.signal);
      }
      expect(botao('Tirar ou escolher a foto')?.disabled).toBe(true);
      expect(campo.disabled).toBe(true);
      await act(async () => { concluirUpload(Response.json(inicial)); });
      expect(document.activeElement).toBe(botao('Continuar'));
      await click('Continuar');
      expect(document.activeElement).toBe(destino.querySelector('#t-desc'));
    } else {
      const texto = destino.querySelector('textarea')!;
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(texto, 'Descrição');
        texto.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await click('Salvar descrição');
      await conferirSeletor('Tirar foto', 'environment');
      const campo = await conferirSeletor('Da galeria', null);
      await selecionarFoto(campo);
      expect(botao('Da galeria')?.disabled).toBe(true);
      expect(botao('Enviando...')?.disabled).toBe(true);
      expect(campo.disabled).toBe(true);
    }
  } finally {
    await act(async () => { concluirUpload(Response.json(inicial)); });
    await act(async () => { raiz.unmount(); });
    destino.remove();
  }
});
