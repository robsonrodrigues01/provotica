// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { POSICOES_FOTO } from '@provotica/shared';
import { Assistente } from '@/app/(painel)/painel/armacoes/[id]/assistente';
import { arquivoParaJpeg } from '@/app/(painel)/painel/armacoes/[id]/camera';

vi.mock('next/navigation', () => ({ useRouter: () => ({}) }));
vi.mock('next/link', () => ({ default: 'a' }));
vi.mock('@/app/(painel)/painel/armacoes/[id]/camera', () => ({
  Camera: () => null,
  arquivoParaJpeg: vi.fn(async () => ({ blob: new Blob(['foto']), nitida: true })),
}));

const completo = {
  id: 'armacao', status: 'fotos_ok' as const, marca: 'Exemplo', modelo: 'Solar', descricao: 'Texto',
  material: 'acetato', precoCentavos: null, frenteMm: 52, ponteMm: 18, hasteMm: 140,
  corArmacao: null, corLente: null, geracaoErro: null, glbUrl: null, extras: [],
  capturas: POSICOES_FOTO.map((posicao) => ({ posicao, url: `https://exemplo.test/${posicao}.jpg`, urlTratada: null })),
};

const showModalOriginal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal');
const closeOriginal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'close');
const restaurar = (nome: 'showModal' | 'close', original?: PropertyDescriptor) => {
  if (original) Object.defineProperty(HTMLDialogElement.prototype, nome, original);
  else delete (HTMLDialogElement.prototype as unknown as Record<string, unknown>)[nome];
};

let raiz: Root;
let destino: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  // O jsdom não implementa o topo modal do navegador.
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
    close: { configurable: true, value(this: HTMLDialogElement) { this.open = false; } },
  });
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL() { return 'blob:previa'; }
    static revokeObjectURL() {}
  });
  destino = document.body.appendChild(document.createElement('div'));
  raiz = createRoot(destino);
});

afterEach(async () => {
  await act(async () => { raiz.unmount(); });
  destino.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  restaurar('showModal', showModalOriginal);
  restaurar('close', closeOriginal);
});

const montar = (inicial: object) => act(async () => {
  raiz.render(React.createElement(Assistente, { inicial: inicial as never, gerar3d: false, saldo: 0, urlLoja: 'https://exemplo.test' }));
});
const botao = (rotulo: string) => [...destino.querySelectorAll('button')].find((b) => b.textContent === rotulo);
const click = (rotulo: string) => act(async () => { botao(rotulo)!.click(); });
const alerta = () => destino.querySelector('[role="alert"]')?.textContent ?? '';
const digitar = (campo: HTMLInputElement | HTMLTextAreaElement, valor: string) => act(async () => {
  const proto = campo instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(campo, valor);
  campo.dispatchEvent(new Event('input', { bubbles: true }));
});
const redeCaiu = () => vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('conexão caiu'); }));

it('publicar: rede caindo mostra o erro e volta a habilitar o botão', async () => {
  redeCaiu();
  await montar(completo);
  await click('Publicar na loja');
  expect(alerta()).toContain('Sem conexão');
  expect(botao('Publicar na loja')?.disabled).toBe(false);
});

it('ficha: rede caindo ao salvar mostra o erro e volta a habilitar o botão', async () => {
  redeCaiu();
  await montar({ ...completo, frenteMm: null, ponteMm: null, hasteMm: null, descricao: null });
  await digitar(destino.querySelector<HTMLInputElement>('#f-gravado')!, '52□18 140');
  await click('Continuar');
  await click('Salvar e continuar');
  expect(alerta()).toContain('Sem conexão');
  expect(botao('Salvar e continuar')?.disabled).toBe(false);
});

it('descrição: rede caindo ao salvar mostra o erro e volta a habilitar o botão', async () => {
  redeCaiu();
  await montar({ ...completo, descricao: null });
  await digitar(destino.querySelector<HTMLTextAreaElement>('textarea')!, 'Descrição');
  await click('Salvar descrição');
  expect(alerta()).toContain('Sem conexão');
  expect(botao('Salvar descrição')?.disabled).toBe(false);
});

/** Abre a prévia da foto que falta e devolve o que o teste precisa para comandar o envio. */
async function abrirPrevia(fetchEnvio: (init?: RequestInit) => Promise<Response>) {
  vi.stubGlobal('fetch', vi.fn(async (_c: string, init?: RequestInit) => fetchEnvio(init)));
  const acionamentos = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});
  await montar({ ...completo, capturas: completo.capturas.slice(0, -1) });
  await click('Escolher uma foto da galeria');
  const campo = acionamentos.mock.instances.at(-1) as HTMLInputElement;
  await act(async () => {
    Object.defineProperty(campo, 'files', { configurable: true, value: [new File(['foto'], 'foto.jpg', { type: 'image/jpeg' })] });
    campo.dispatchEvent(new Event('change', { bubbles: true }));
  });
  expect(destino.querySelector('dialog[open]')).not.toBeNull();
}

it('prévia: fechamento nativo durante o envio não esconde o erro que vem depois', async () => {
  let falhar!: (r: Response) => void;
  await abrirPrevia(() => new Promise<Response>((resolve) => { falhar = resolve; }));
  await click('Ficou boa');
  expect(destino.querySelector('[role="status"]')?.textContent).toBe('Enviando a foto');
  const dialogo = destino.querySelector('dialog')!;
  await act(async () => {
    dialogo.open = false;
    dialogo.dispatchEvent(new Event('close'));
  });
  expect(dialogo.open).toBe(true);
  await act(async () => { falhar(Response.json({ erro: 'Foto recusada' }, { status: 409 })); });
  expect(destino.querySelector('dialog[open] [role="alert"]')?.textContent).toContain('Foto recusada');
  expect(botao('Ficou boa')?.disabled).toBe(false);
  expect(botao('Tirar de novo')?.disabled).toBe(false);
});

it('prévia: envio que passa de 45 s é interrompido e dá para tentar de novo', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const sinais: AbortSignal[] = [];
  await abrirPrevia((init) => new Promise<Response>((_, rejeitar) => {
    const sinal = init!.signal!;
    sinais.push(sinal);
    sinal.addEventListener('abort', () => rejeitar(new DOMException('abortado', 'AbortError')));
  }));
  await click('Ficou boa');
  await act(async () => { vi.advanceTimersByTime(44_000); });
  expect(sinais[0].aborted).toBe(false);
  await act(async () => { vi.advanceTimersByTime(1_000); });
  expect(sinais[0].aborted).toBe(true);
  expect(destino.querySelector('dialog[open] [role="alert"]')?.textContent).toContain('demorou demais');
  expect(botao('Ficou boa')?.disabled).toBe(false);
  expect(botao('Tirar de novo')?.disabled).toBe(false);
  await click('Ficou boa');
  expect(sinais).toHaveLength(2);
});

async function enviarExtra() {
  const acionamentos = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});
  await montar({ ...completo, descricao: null });
  await digitar(destino.querySelector<HTMLTextAreaElement>('textarea')!, 'Descrição');
  vi.stubGlobal('fetch', vi.fn(async (c: string) => {
    if (c.endsWith('/descricao')) return Response.json(completo);
    throw new Error('conexão caiu');
  }));
  await click('Salvar descrição');
  await click('Da galeria');
  const campo = acionamentos.mock.instances.at(-1) as HTMLInputElement;
  await act(async () => {
    Object.defineProperty(campo, 'files', { configurable: true, value: [new File(['foto'], 'foto.jpg', { type: 'image/jpeg' })] });
    campo.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

it('extras: falha de rede não é dada como imagem ilegível', async () => {
  await enviarExtra();
  expect(alerta()).toContain('Sem conexão');
  expect(alerta()).not.toContain('ler essa imagem');
  expect(botao('Da galeria')?.disabled).toBe(false);
});

it('extras: imagem ilegível continua com a mensagem de leitura', async () => {
  vi.mocked(arquivoParaJpeg).mockRejectedValueOnce(new Error('ilegível'));
  await enviarExtra();
  expect(alerta()).toContain('Não consegui ler essa imagem');
  expect(botao('Da galeria')?.disabled).toBe(false);
});
