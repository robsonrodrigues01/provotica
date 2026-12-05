'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  INSTRUCAO_POSICAO,
  MATERIAIS,
  POSICOES_FOTO,
  ROTULO_POSICAO,
  fotosCompletas,
  interpretarMedidas,
  proximaPosicao,
  validarFichaGuiada,
  type PosicaoFoto,
} from '@provotica/shared';
import type { cadastroParaApi } from '@/lib/cadastro-guiado';
import { NovaArmacao } from '../nova-armacao';
import { Visualizador3D } from '@/app/(loja)/loja-site/[slug]/p/[id]/visualizador-3d';
import { Camera, arquivoParaJpeg } from './camera';

type CadastroApi = ReturnType<typeof cadastroParaApi>;
type Etapa = 'preparar' | 'fotos' | 'dados' | 'descricao' | 'extras' | 'revisao' | 'gerando' | 'pendente' | 'pronta';
type TipoExtra = 'em_uso' | 'na_caixa' | 'detalhe' | 'ambiente';
const TIPOS_EXTRA: [TipoExtra, string][] = [
  ['em_uso', 'Em uso'],
  ['na_caixa', 'Na caixa'],
  ['detalhe', 'Detalhe'],
  ['ambiente', 'Ambiente'],
];
type SubDados = 'marca' | 'material' | 'medidas' | 'preco';

const NOME_MATERIAL: Record<string, string> = { acetato: 'Acetato', metal: 'Metal', titanio: 'Titânio', nylon: 'Nylon', misto: 'Misto' };
const PROGRESSO: Record<Etapa, number> = { preparar: 5, fotos: 25, dados: 50, descricao: 70, extras: 78, revisao: 85, gerando: 95, pendente: 95, pronta: 100 };
const SO_LEITOR: React.CSSProperties = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', margin: -1 };
const ENVIO_FOTO_MS = 45_000;
const ETAPAS_GERANDO = ['Fotos recebidas', 'Tratando as fotos', 'Montando o 3D', 'Conferindo'];

function fichaPreenchida(c: CadastroApi): boolean {
  return validarFichaGuiada({
    marca: c.marca,
    modelo: c.modelo,
    material: c.material ?? undefined,
    frenteMm: c.frenteMm ?? undefined,
    ponteMm: c.ponteMm ?? undefined,
    hasteMm: c.hasteMm ?? undefined,
  }).ok;
}

function etapaInicial(c: CadastroApi, gerar3d: boolean): Etapa {
  const tiradas = c.capturas.map((x) => x.posicao);
  if (c.status === 'gerando') return 'pendente';
  if (c.status === 'pronta' || c.status === 'publicada') return 'pronta';
  if (gerar3d && c.status === 'refazer_foto') return 'fotos';
  if (!fotosCompletas(tiradas)) return tiradas.length === 0 ? 'preparar' : 'fotos';
  if (!fichaPreenchida(c)) return 'dados';
  return c.descricao ? 'revisao' : 'descricao';
}

/** Ao reabrir um rascunho, volta para o primeiro passo da ficha que ainda falta. */
function subInicial(c: CadastroApi): SubDados {
  if (!c.marca || !c.modelo) return 'marca';
  if (!c.material) return 'material';
  if (!c.frenteMm || !c.ponteMm || !c.hasteMm) return 'medidas';
  return 'preco';
}

function reais(centavos: number | null): string {
  return centavos === null ? '' : (centavos / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 });
}

function paraCentavos(texto: string): number | null {
  const limpo = texto.replace(/[^\d,]/g, '').replace(',', '.');
  if (!limpo) return null;
  const n = Number(limpo);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

/** No computador, mostra um QR para continuar o cadastro no celular (a câmera do celular é o caminho certo). */
function ContinuarNoCelular() {
  const [qr, setQr] = useState<string | null>(null);
  const [endereco, setEndereco] = useState('');
  const [computador, setComputador] = useState(false);

  useEffect(() => {
    if (!window.matchMedia('(pointer: fine)').matches) return;
    setComputador(true);
    setEndereco(window.location.href);
    import('qrcode')
      .then((m) => m.toDataURL(window.location.href, { margin: 1, width: 180 }))
      .then(setQr)
      .catch(() => setQr(null));
  }, []);

  if (!computador) return null;
  return (
    <section className="ar-card" aria-labelledby="t-celular" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
      {qr ? <img src={qr} alt="QR code para abrir este cadastro no celular" width={140} height={140} /> : null}
      <div style={{ flex: '1 1 220px' }}>
        <h2 id="t-celular">Continue no celular</h2>
        <p className="ar-muted">
          As fotos ficam melhores com a câmera do celular. Aponte a câmera para o código e entre com a mesma conta.
        </p>
        <p className="ar-dica" style={{ wordBreak: 'break-all' }}>{endereco}</p>
      </div>
    </section>
  );
}

export function Assistente({ inicial, saldo, urlLoja, gerar3d }: { inicial: CadastroApi; saldo: number; urlLoja: string; gerar3d: boolean }) {
  const router = useRouter();
  const [saindo, setSaindo] = useState(false);
  const [cadastro, setCadastro] = useState(inicial);
  const [etapa, setEtapa] = useState<Etapa>(() => etapaInicial(inicial, gerar3d));
  const [saldoAtual, setSaldoAtual] = useState(saldo);
  const [aviso, setAviso] = useState<{ tipo: 'erro' | 'ok'; texto: string } | null>(
    gerar3d && inicial.status === 'refazer_foto' && inicial.geracaoErro ? { tipo: 'erro', texto: inicial.geracaoErro } : null,
  );

  // Fotos
  const [cameraAberta, setCameraAberta] = useState(false);
  const [semCamera, setSemCamera] = useState(false);
  const [foco, setFoco] = useState<PosicaoFoto | null>(null);
  const [previa, setPrevia] = useState<{ blob: Blob; url: string; nitida: boolean; posicao: PosicaoFoto } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const arquivoCaptura = useRef<HTMLInputElement>(null);
  const botaoCaptura = useRef<HTMLButtonElement>(null);
  const continuarFotos = useRef<HTMLButtonElement>(null);
  const tituloAposFotos = useRef<HTMLHeadingElement>(null);
  const controlesCamera = useRef<HTMLDivElement>(null);
  const dialogoPrevia = useRef<HTMLDialogElement>(null);
  const confirmarPrevia = useRef<HTMLButtonElement>(null);
  const controlesPrevia = useRef<HTMLDivElement>(null);
  const retomarFoco = useRef(false);

  // Ficha
  const [sub, setSub] = useState<SubDados>(() => subInicial(inicial));
  const [marca, setMarca] = useState(inicial.marca);
  const [modelo, setModelo] = useState(inicial.modelo);
  const [material, setMaterial] = useState(inicial.material ?? '');
  const [frente, setFrente] = useState(inicial.frenteMm?.toString() ?? '');
  const [ponte, setPonte] = useState(inicial.ponteMm?.toString() ?? '');
  const [haste, setHaste] = useState(inicial.hasteMm?.toString() ?? '');
  const [preco, setPreco] = useState(reais(inicial.precoCentavos));
  const [errosFicha, setErrosFicha] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);

  // Descricao e geracao
  const [texto, setTexto] = useState(inicial.descricao ?? '');
  const reservaObservada = useRef(inicial.status === 'gerando');
  const [escrevendo, setEscrevendo] = useState(false);
  const [semCreditos, setSemCreditos] = useState(false);
  const [passoGeracao, setPassoGeracao] = useState(0);
  const [tipoExtra, setTipoExtra] = useState<TipoExtra>('em_uso');
  const [enviandoExtra, setEnviandoExtra] = useState(false);
  const arquivoExtraCamera = useRef<HTMLInputElement>(null);
  const arquivoExtraGaleria = useRef<HTMLInputElement>(null);

  const tiradas = cadastro.capturas.map((c) => c.posicao);
  const posicaoAtual: PosicaoFoto | null = foco ?? proximaPosicao(tiradas);
  const fotoDe = (p: PosicaoFoto) => cadastro.capturas.find((c) => c.posicao === p);

  const api = useCallback(
    async (caminho: string, init?: RequestInit) => {
      try {
        const res = await fetch(`/api/cadastro-guiado/${cadastro.id}${caminho}`, init);
        const dados = await res.json().catch(() => ({}));
        return { ok: res.ok, status: res.status, dados, rede: false };
      } catch {
        // Falha de rede não lança: quem chama mostra o erro e destrava a tela. `rede` separa "sem resposta" de erro HTTP.
        return { ok: false, status: 0, dados: { erro: 'Sem conexão. Tente de novo.' } as Record<string, any>, rede: true };
      }
    },
    [cadastro.id],
  );

  // ---------- Fotos ----------
  useEffect(() => {
    if (!previa) return;
    const dialogo = dialogoPrevia.current!;
    dialogo.showModal();
    return () => dialogo.close();
  }, [previa]);

  useEffect(() => {
    if (previa) {
      (enviando ? controlesPrevia.current : confirmarPrevia.current)?.focus();
      return;
    }
    if (!retomarFoco.current) return;
    retomarFoco.current = false;
    const proximo = controlesCamera.current?.querySelector('button')
      ?? botaoCaptura.current ?? continuarFotos.current ?? tituloAposFotos.current;
    proximo?.focus();
  }, [previa, enviando, cameraAberta, semCamera, etapa]);

  const receberFoto = useCallback(
    (foto: { blob: Blob; nitida: boolean }) => {
      if (!posicaoAtual) return;
      setCameraAberta(false);
      setAviso(null);
      setPrevia({ ...foto, url: URL.createObjectURL(foto.blob), posicao: posicaoAtual });
    },
    [posicaoAtual],
  );

  const descartarPrevia = () => {
    if (previa) URL.revokeObjectURL(previa.url);
    retomarFoco.current = true;
    setAviso(null);
    setPrevia(null);
  };

  const refazerFoto = () => {
    descartarPrevia();
    if (!semCamera) setCameraAberta(true);
  };

  const confirmarFoto = async () => {
    if (!previa || enviando) return;
    setEnviando(true);
    setAviso(null);
    const controle = new AbortController();
    let expirou = false;
    const timer = setTimeout(() => { expirou = true; controle.abort(); }, ENVIO_FOTO_MS);
    let res;
    try {
      res = await api(`/captura?posicao=${previa.posicao}`, {
        method: 'POST',
        headers: { 'Content-Type': 'image/jpeg' },
        body: previa.blob,
        signal: controle.signal,
      });
    } finally {
      clearTimeout(timer);
      setEnviando(false);
    }
    if (res.rede) {
      setAviso({
        tipo: 'erro',
        texto: expirou
          ? 'O envio da foto demorou demais e foi interrompido. Tente de novo ou tire a foto de novo.'
          : 'Não foi possível enviar a foto. Confira a conexão e tente de novo.',
      });
      return;
    }
    if (!res.ok) {
      setAviso({ tipo: 'erro', texto: res.dados.erro || 'Não foi possível enviar a foto. Tente de novo.' });
      return;
    }
    descartarPrevia();
    setCadastro(res.dados);
    setFoco(null);
    const faltam = proximaPosicao(res.dados.capturas.map((c: { posicao: string }) => c.posicao));
    if (faltam && !semCamera) setCameraAberta(true);
  };

  const aoEscolherArquivo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    if (!arquivo || !posicaoAtual) return;
    try {
      receberFoto(await arquivoParaJpeg(arquivo));
    } catch {
      setAviso({ tipo: 'erro', texto: 'Não consegui ler essa imagem. Escolha outra foto.' });
    }
  };

  // ---------- Ficha ----------
  const preencherMedidasDoTexto = (valor: string) => {
    const lidas = interpretarMedidas(valor);
    if (!lidas) return;
    setFrente(String(lidas.frenteMm));
    setPonte(String(lidas.ponteMm));
    setHaste(String(lidas.hasteMm));
  };

  const montarFicha = () => ({
    marca: marca.trim(),
    modelo: modelo.trim(),
    material,
    frenteMm: frente === '' ? undefined : Number(frente),
    ponteMm: ponte === '' ? undefined : Number(ponte),
    hasteMm: haste === '' ? undefined : Number(haste),
    precoCentavos: paraCentavos(preco),
  });

  const avancarDados = async () => {
    const ficha = montarFicha();
    const { erros } = validarFichaGuiada(ficha);
    const doPasso: Record<SubDados, string[]> = {
      marca: ['marca', 'modelo'],
      material: ['material'],
      medidas: ['frenteMm', 'ponteMm', 'hasteMm'],
      preco: ['precoCentavos'],
    };
    const dosCampos = Object.fromEntries(Object.entries(erros).filter(([k]) => doPasso[sub].includes(k))) as Record<string, string>;
    setErrosFicha(dosCampos);
    if (Object.keys(dosCampos).length > 0) return;

    if (sub === 'marca') return setSub('material');
    if (sub === 'material') return setSub('medidas');
    if (sub === 'medidas') return setSub('preco');

    setSalvando(true);
    let res;
    try {
      res = await api('/ficha', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ficha),
      });
    } finally {
      setSalvando(false);
    }
    if (!res.ok) {
      setErrosFicha(res.dados.erros ?? {});
      setAviso({ tipo: 'erro', texto: res.dados.erro || 'Confira os dados e tente de novo.' });
      return;
    }
    setAviso(null);
    setCadastro(res.dados);
    setEtapa('descricao');
  };

  const voltarDados = () => {
    const anterior: Partial<Record<SubDados, SubDados>> = { material: 'marca', medidas: 'material', preco: 'medidas' };
    if (anterior[sub]) setSub(anterior[sub]!);
    else setEtapa('fotos');
  };

  // ---------- Descricao ----------
  const escrever = useCallback(async () => {
    setEscrevendo(true);
    setAviso(null);
    let res;
    try {
      res = await api('/descrever', { method: 'POST' });
    } finally {
      setEscrevendo(false);
    }
    if (!res.ok) {
      setAviso({ tipo: 'erro', texto: 'A IA não conseguiu escrever agora. Você pode escrever a descrição.' });
      return;
    }
    setCadastro(res.dados);
    setTexto(res.dados.descricao ?? '');
  }, [api]);

  const jaEscreveu = useRef(false);
  useEffect(() => {
    if (gerar3d && etapa === 'descricao' && !cadastro.descricao && !jaEscreveu.current) {
      jaEscreveu.current = true;
      void escrever();
    }
  }, [gerar3d, etapa, cadastro.descricao, escrever]);

  const salvarDescricao = async () => {
    setSalvando(true);
    let res;
    try {
      res = await api('/descricao', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ descricao: texto }),
      });
    } finally {
      setSalvando(false);
    }
    if (!res.ok) {
      setAviso({ tipo: 'erro', texto: res.dados.erro || 'Não foi possível salvar a descrição.' });
      return;
    }
    setAviso(null);
    setCadastro(res.dados);
    setEtapa('extras');
  };

  // ---------- Fotos extras ----------
  const aoEscolherExtra = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    if (!arquivo) return;
    setEnviandoExtra(true);
    setAviso(null);
    try {
      let blob: Blob;
      try {
        ({ blob } = await arquivoParaJpeg(arquivo));
      } catch {
        setAviso({ tipo: 'erro', texto: 'Não consegui ler essa imagem. Escolha outra foto.' });
        return;
      }
      const res = await api(`/extras?tipo=${tipoExtra}`, { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: blob });
      if (!res.ok) setAviso({ tipo: 'erro', texto: res.dados.erro || 'Não foi possível enviar a foto.' });
      else setCadastro(res.dados);
    } finally {
      setEnviandoExtra(false);
    }
  };

  const removerExtra = async (fotoId: string) => {
    const res = await api(`/extras/${fotoId}`, { method: 'DELETE' });
    if (res.ok) setCadastro(res.dados);
    else setAviso({ tipo: 'erro', texto: res.dados.erro || 'Não foi possível remover a foto.' });
  };

  // ---------- Geracao ----------
  const gerar = async () => {
    reservaObservada.current = false;
    setAviso(null);
    setSemCreditos(false);
    setPassoGeracao(0);
    setEtapa('gerando');
    const res = await api('/gerar', { method: 'POST' });
    // Sem resposta, a cobrança pode ter ocorrido: segue como pendente, não como erro.
    if (res.rede) {
      setEtapa('pendente');
      return;
    }
    if (res.dados.cadastro) setCadastro(res.dados.cadastro);

    if (res.ok && res.dados.cadastro) {
      setSaldoAtual((s) => Math.max(0, s - 1));
      setEtapa('pronta');
      return;
    }
    if (res.dados.cadastro?.status === 'gerando'
      || (!res.dados.cadastro && (res.ok || res.status >= 500) && res.dados.erro !== 'gerar_3d_indisponivel')) {
      reservaObservada.current = res.dados.cadastro?.status === 'gerando';
      setEtapa('pendente');
      return;
    }
    if (res.status === 402) {
      setSemCreditos(true);
      setEtapa('revisao');
      return;
    }
    if (res.dados.erro === 'foto_ruim' || res.dados.erro === 'foto_ausente') {
      setFoco(res.dados.posicao ?? null);
      setAviso({ tipo: 'erro', texto: res.dados.cadastro?.geracaoErro ?? 'Uma das fotos precisa ser refeita.' });
      setEtapa('fotos');
      return;
    }
    setAviso({ tipo: 'erro', texto: res.dados.cadastro?.geracaoErro ?? res.dados.mensagem ?? 'Não foi possível gerar o 3D agora. Confira o saldo antes de tentar novamente.' });
    setEtapa('revisao');
  };

  // Animacao das etapas enquanto o motor trabalha.
  useEffect(() => {
    if (etapa !== 'gerando') return;
    const t = setInterval(() => setPassoGeracao((p) => Math.min(p + 1, ETAPAS_GERANDO.length - 1)), 1200);
    return () => clearInterval(t);
  }, [etapa]);

  // O estado confirmado pode chegar depois da resposta da geração.
  useEffect(() => {
    if (etapa !== 'pendente') return;
    let ativo = true;
    const t = setInterval(async () => {
      const res = await api('').catch(() => null);
      if (!ativo || !res?.ok || !res.dados.status) return;
      if (res.dados.status === 'gerando') {
        reservaObservada.current = true;
        return;
      }
      const proxima = etapaInicial(res.dados, gerar3d);
      // Um rascunho ainda pode ser o estado anterior à chegada do POST.
      if (proxima !== 'pronta' && !reservaObservada.current) return;
      ativo = false;
      setCadastro(res.dados);
      if (proxima !== 'pronta') {
        setAviso({
          tipo: 'erro',
          texto: res.dados.geracaoErro ?? 'A geração não está em andamento. Confira o saldo antes de tentar novamente.',
        });
      }
      setEtapa(proxima);
    }, 3000);
    return () => { ativo = false; clearInterval(t); };
  }, [etapa, api, gerar3d]);

  const publicar = async () => {
    setSalvando(true);
    let res;
    try {
      res = await api('/publicar', { method: 'POST' });
    } finally {
      setSalvando(false);
    }
    if (!res.ok) {
      setAviso({ tipo: 'erro', texto: res.dados.erro || 'Não foi possível publicar.' });
      return;
    }
    setAviso({ tipo: 'ok', texto: 'Publicada! A armação já aparece na sua loja.' });
    setCadastro(res.dados);
    setEtapa('pronta');
  };

  // "Salvar e sair" grava o que esta na tela (ficha em andamento ou descricao editada) antes de ir embora.
  const salvarESair = async () => {
    setSaindo(true);
    setAviso(null);
    let res: { ok: boolean; dados: { erro?: string } } | null = null;
    if (etapa === 'dados') {
      res = await api('/ficha', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...montarFicha(), parcial: true }),
      });
    } else if (etapa === 'descricao' && texto.trim() !== '') {
      res = await api('/descricao', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ descricao: texto }),
      });
    }
    if (res && !res.ok) {
      setAviso({ tipo: 'erro', texto: res.dados.erro || 'Confira os dados antes de sair: algum campo está fora do permitido.' });
      setSaindo(false);
      return;
    }
    router.push('/painel/armacoes');
  };

  const resumo = useMemo(
    () => [
      ['Marca e modelo', [cadastro.marca, cadastro.modelo].filter(Boolean).join(' ')],
      ['Material', NOME_MATERIAL[cadastro.material ?? ''] ?? '—'],
      ['Medidas', cadastro.frenteMm ? `${cadastro.frenteMm}□${cadastro.ponteMm} ${cadastro.hasteMm}` : '—'],
      ['Preço', cadastro.precoCentavos !== null ? `R$ ${reais(cadastro.precoCentavos)}` : 'Não informado'],
    ],
    [cadastro],
  );

  const tituloSub: Record<SubDados, string> = {
    marca: 'Qual a marca e o modelo?',
    material: 'De que material é a armação?',
    medidas: 'Quais as medidas?',
    preco: 'Quanto custa?',
  };

  return (
    <div className="ar">
      <div className="ar-passo">
        <button type="button" className="ar-link" onClick={salvarESair} disabled={saindo}>
          {saindo ? 'Salvando...' : 'Salvar e sair'}
        </button>
        <div className="ar-progresso" role="progressbar" aria-label="Andamento do cadastro" aria-valuemin={0} aria-valuemax={100} aria-valuenow={PROGRESSO[etapa]}>
          <i style={{ width: `${PROGRESSO[etapa]}%` }} />
        </div>
      </div>

      {aviso && !previa ? (
        <div role={aviso.tipo === 'erro' ? 'alert' : 'status'} className={`ar-alerta ${aviso.tipo === 'erro' ? 'ar-alerta-erro' : 'ar-alerta-ok'}`}>
          {aviso.texto}
        </div>
      ) : null}

      {etapa === 'preparar' ? <ContinuarNoCelular /> : null}

      {/* ---------- Preparar ---------- */}
      {etapa === 'preparar' && (
        <section className="ar-card" aria-labelledby="t-preparar">
          <h1 id="t-preparar">Prepare a armação</h1>
          <p className="ar-muted">{gerar3d ? 'Quatro cuidados que deixam o 3D bem melhor.' : 'Quatro cuidados para fotografar a armação.'}</p>
          <ul className="ar-lista">
            {[
              ['Celular deitado (horizontal)', 'As fotos são tiradas com o celular na horizontal.'],
              ['Fundo liso e claro', 'Uma folha branca ou uma mesa clara.'],
              ['Boa luz', 'Perto de uma janela, sem sombra forte.'],
              ['Armação limpa e sem etiqueta', 'Tire adesivos e limpe as marcas. Deixe as lentes de demonstração.'],
            ].map(([t, d]) => (
              <li key={t} className="ar-item">
                <span>
                  <b>{t}</b>
                  <span className="ar-sub">{d}</span>
                </span>
              </li>
            ))}
          </ul>
          <button type="button" className="ar-btn ar-btn-p ar-btn-bloco" onClick={() => setEtapa('fotos')}>
            Começar as fotos
          </button>
        </section>
      )}

      {/* ---------- Fotos ---------- */}
      {etapa === 'fotos' && (
        <section className="ar-card" aria-labelledby="t-fotos">
          <h1 id="t-fotos">{posicaoAtual ? `Foto: ${ROTULO_POSICAO[posicaoAtual]}` : 'As 5 fotos estão prontas'}</h1>
          {posicaoAtual ? (
            <p className="ar-muted">
              {INSTRUCAO_POSICAO[posicaoAtual]}. {tiradas.length} de 5 fotos tiradas.
            </p>
          ) : (
            <p className="ar-muted">Toque numa foto para tirar de novo, ou continue.</p>
          )}

          <ol className="ar-fila-posicoes" aria-label="Posições das fotos" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {POSICOES_FOTO.map((p) => {
              const foto = fotoDe(p);
              return (
                <li key={p}>
                  <button
                    type="button"
                    className={`ar-posicao${foto ? ' feita' : ''}`}
                    aria-current={p === posicaoAtual ? 'step' : undefined}
                    onClick={() => setFoco(p)}
                  >
                    {foto ? <img src={foto.url} alt="" width={36} height={27} style={{ borderRadius: 4, objectFit: 'cover' }} /> : null}
                    {ROTULO_POSICAO[p]}
                    {foto ? ' ✓' : ''}
                  </button>
                </li>
              );
            })}
          </ol>

          {posicaoAtual ? (
            <>
              {!semCamera ? (
                <button type="button" className="ar-btn ar-btn-p ar-btn-bloco" onClick={() => setCameraAberta(true)}>
                  Abrir a câmera
                </button>
              ) : (
                <p className="ar-alerta ar-alerta-erro" role="status">
                  A câmera não abriu. Use o botão abaixo para tirar a foto com o aplicativo de câmera do celular.
                </p>
              )}
              <button
                ref={botaoCaptura}
                type="button"
                className={`ar-btn ${semCamera ? 'ar-btn-p' : 'ar-btn-o'} ar-btn-bloco`}
                disabled={enviando}
                onClick={() => arquivoCaptura.current?.click()}
              >
                {semCamera ? 'Tirar ou escolher a foto' : 'Escolher uma foto da galeria'}
              </button>
              <input ref={arquivoCaptura} type="file" accept="image/*" capture={semCamera ? 'environment' : undefined} hidden disabled={enviando} onChange={aoEscolherArquivo} />
            </>
          ) : null}

          {fotosCompletas(tiradas) ? (
            <button
              ref={continuarFotos}
              type="button"
              className="ar-btn ar-btn-l ar-btn-bloco"
              onClick={() => {
                retomarFoco.current = true;
                setEtapa(!fichaPreenchida(cadastro) ? 'dados' : cadastro.descricao ? 'revisao' : 'descricao');
              }}
            >
              Continuar
            </button>
          ) : null}
        </section>
      )}

      {cameraAberta && posicaoAtual && !previa ? (
        <div ref={controlesCamera}>
          <Camera
            posicao={posicaoAtual}
            numero={POSICOES_FOTO.indexOf(posicaoAtual) + 1}
            total={5}
            onFoto={receberFoto}
            onFechar={() => {
              retomarFoco.current = true;
              setCameraAberta(false);
            }}
            onSemCamera={() => {
              retomarFoco.current = true;
              setCameraAberta(false);
              setSemCamera(true);
            }}
          />
        </div>
      ) : null}

      {previa ? (
        <dialog
          ref={dialogoPrevia}
          className="ar-cam"
          aria-modal="true"
          aria-label="Conferir a foto"
          // Fechamento nativo com a prévia ainda aberta esconderia o erro do envio: reabre.
          onClose={(event) => { if (!event.currentTarget.open) event.currentTarget.showModal(); }}
          onCancel={(event) => {
            event.preventDefault();
            if (!enviando) descartarPrevia();
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Tab') return;
            if (enviando) {
              event.preventDefault();
              return;
            }
            const primeiro = event.currentTarget.querySelector<HTMLButtonElement>('button:not(:disabled)');
            const ultimo = confirmarPrevia.current;
            if (event.shiftKey ? event.target === primeiro : event.target === ultimo) {
              event.preventDefault();
              (event.shiftKey ? ultimo : primeiro)?.focus();
            }
          }}
        >
          <div className="ar-cam-prev">
            <img src={previa.url} alt={`Foto tirada: ${ROTULO_POSICAO[previa.posicao]}`} />
          </div>
          <div ref={controlesPrevia} tabIndex={-1} className="ar-cam-acoes" style={{ flexDirection: 'column' }}>
            <p role="status" style={SO_LEITOR}>{enviando ? 'Enviando a foto' : ''}</p>
            {aviso && <p role="alert" className="ar-alerta ar-alerta-erro">{aviso.texto}</p>}
            {!previa.nitida ? (
              <p role="alert" className="ar-alerta ar-alerta-erro">
                Foto desfocada. Apoie o celular e espere o foco antes do disparo.
              </p>
            ) : (
              <p className="ar-muted">
                {ROTULO_POSICAO[previa.posicao]}: {tiradas.length + (fotoDe(previa.posicao) ? 0 : 1)} de 5
              </p>
            )}
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <button type="button" className="ar-btn ar-btn-o" onClick={refazerFoto} disabled={enviando}>
                Tirar de novo
              </button>
              <button ref={confirmarPrevia} type="button" className={`ar-btn ${previa.nitida ? 'ar-btn-p' : 'ar-btn-o'}`} onClick={confirmarFoto} disabled={enviando}>
                {enviando ? 'Enviando...' : previa.nitida ? 'Ficou boa' : 'Usar mesmo assim'}
              </button>
            </div>
          </div>
        </dialog>
      ) : null}

      {/* ---------- Dados ---------- */}
      {etapa === 'dados' && (
        <section className="ar-card" aria-labelledby="t-dados">
          <p className="ar-muted">Dados da armação, {['marca', 'material', 'medidas', 'preco'].indexOf(sub) + 1} de 4</p>
          <h1 ref={tituloAposFotos} tabIndex={-1} id="t-dados">{tituloSub[sub]}</h1>

          {sub === 'marca' && (
            <>
              <div className="ar-campo">
                <label htmlFor="f-marca">Marca</label>
                <input id="f-marca" value={marca} onChange={(e) => setMarca(e.target.value)} autoComplete="off" aria-invalid={Boolean(errosFicha.marca)} />
                {errosFicha.marca ? <span className="ar-erro">{errosFicha.marca}</span> : null}
              </div>
              <div className="ar-campo">
                <label htmlFor="f-modelo">Modelo ou referência</label>
                <input id="f-modelo" value={modelo} onChange={(e) => setModelo(e.target.value)} autoComplete="off" aria-describedby="f-modelo-dica" aria-invalid={Boolean(errosFicha.modelo)} />
                <span id="f-modelo-dica" className="ar-dica">
                  Aviador, Clubmaster ou a referência do fabricante.
                </span>
                {errosFicha.modelo ? <span className="ar-erro">{errosFicha.modelo}</span> : null}
              </div>
            </>
          )}

          {sub === 'material' && (
            <div className="ar-campo">
              <span id="f-material-rotulo" style={{ fontSize: 14, fontWeight: 600 }}>
                Material
              </span>
              <div className="ar-chips" role="group" aria-labelledby="f-material-rotulo">
                {MATERIAIS.map((m) => (
                  <button key={m} type="button" className="ar-chip" aria-pressed={material === m} onClick={() => setMaterial(m)}>
                    {NOME_MATERIAL[m]}
                  </button>
                ))}
              </div>
              {errosFicha.material ? <span className="ar-erro">{errosFicha.material}</span> : null}
            </div>
          )}

          {sub === 'medidas' && (
            <>
              <p className="ar-muted">
                Com as medidas, a armação aparece no tamanho real no rosto do cliente. Elas ficam gravadas na parte de dentro da haste: lente, ponte e haste, em milímetros.
              </p>
              <div className="ar-campo">
                <label htmlFor="f-gravado">Digite como está gravado (opcional)</label>
                <input id="f-gravado" placeholder="52□18 140" onChange={(e) => preencherMedidasDoTexto(e.target.value)} autoComplete="off" />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
                {(
                  [
                    ['f-frente', 'Lente', frente, setFrente, 'frenteMm'],
                    ['f-ponte', 'Ponte', ponte, setPonte, 'ponteMm'],
                    ['f-haste', 'Haste', haste, setHaste, 'hasteMm'],
                  ] as const
                ).map(([id, rotulo, valor, set, chave]) => (
                  <div className="ar-campo" key={id}>
                    <label htmlFor={id}>{rotulo} (mm)</label>
                    <input id={id} inputMode="numeric" value={valor} onChange={(e) => set(e.target.value.replace(/\D/g, ''))} aria-invalid={Boolean(errosFicha[chave])} />
                  </div>
                ))}
              </div>
              {['frenteMm', 'ponteMm', 'hasteMm'].map((c) => (errosFicha[c] ? <span key={c} className="ar-erro">{errosFicha[c]}</span> : null))}
            </>
          )}

          {sub === 'preco' && (
            <div className="ar-campo">
              <label htmlFor="f-preco">Preço em reais (opcional)</label>
              <input id="f-preco" inputMode="decimal" placeholder="289,00" value={preco} onChange={(e) => setPreco(e.target.value)} />
              {errosFicha.precoCentavos ? <span className="ar-erro">{errosFicha.precoCentavos}</span> : null}
            </div>
          )}

          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <button type="button" className="ar-btn ar-btn-o" onClick={voltarDados}>
              Voltar
            </button>
            <button type="button" className="ar-btn ar-btn-p" style={{ flex: 1 }} onClick={avancarDados} disabled={salvando}>
              {salvando ? 'Salvando...' : sub === 'preco' ? 'Salvar e continuar' : 'Continuar'}
            </button>
          </div>
        </section>
      )}

      {/* ---------- Descricao ---------- */}
      {etapa === 'descricao' && (
        <section className="ar-card" aria-labelledby="t-desc">
          <h1 ref={tituloAposFotos} tabIndex={-1} id="t-desc">Descrição da armação</h1>
          {escrevendo ? (
            <p role="status" className="ar-alerta ar-alerta-ia">
              A IA está olhando as fotos e escrevendo…
            </p>
          ) : (
            <>
              <div className="ar-campo">
                <label htmlFor="f-desc">{gerar3d ? 'Toque no texto para editar' : 'Escreva a descrição para o catálogo'}</label>
                <textarea id="f-desc" value={texto} maxLength={1000} onChange={(e) => setTexto(e.target.value)} />
              </div>
              {gerar3d && (
                <>
                  {cadastro.descricao && <p className="ar-dica">Revise o texto antes de publicar.</p>}
                  <button type="button" className="ar-link" onClick={() => void escrever()}>
                    Refazer com a IA
                  </button>
                </>
              )}
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <button type="button" className="ar-btn ar-btn-o" onClick={() => { setSub('preco'); setEtapa('dados'); }}>
                  Voltar
                </button>
                <button type="button" className="ar-btn ar-btn-p" style={{ flex: 1 }} onClick={salvarDescricao} disabled={salvando || texto.trim() === ''}>
                  {salvando ? 'Salvando...' : 'Salvar descrição'}
                </button>
              </div>
            </>
          )}
        </section>
      )}

      {/* ---------- Fotos extras ---------- */}
      {etapa === 'extras' && (
        <section className="ar-card" aria-labelledby="t-extras">
          <h1 id="t-extras">Quer mostrar mais fotos?</h1>
          <p className="ar-muted">
            Opcional. Mostre a armação em uma modelo, em uso, na caixa ou em detalhe. Elas aparecem na loja{gerar3d ? ' depois das fotos tratadas e não entram na geração do 3D' : ' junto com as fotos principais'}.
          </p>
          <div className="ar-campo">
            <span id="f-tipo-extra" style={{ fontSize: 14, fontWeight: 600 }}>
              Tipo da foto
            </span>
            <div className="ar-chips" role="group" aria-labelledby="f-tipo-extra">
              {TIPOS_EXTRA.map(([chave, rotulo]) => (
                <button key={chave} type="button" className="ar-chip" aria-pressed={tipoExtra === chave} onClick={() => setTipoExtra(chave)}>
                  {rotulo}
                </button>
              ))}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <button type="button" className="ar-btn ar-btn-p" style={{ flex: '1 1 160px' }} disabled={enviandoExtra} onClick={() => arquivoExtraCamera.current?.click()}>
              {enviandoExtra ? 'Enviando...' : 'Tirar foto'}
            </button>
            <input ref={arquivoExtraCamera} type="file" accept="image/*" capture="environment" hidden disabled={enviandoExtra} onChange={aoEscolherExtra} />
            <button type="button" className="ar-btn ar-btn-o" style={{ flex: '1 1 160px' }} disabled={enviandoExtra} onClick={() => arquivoExtraGaleria.current?.click()}>
              Da galeria
            </button>
            <input ref={arquivoExtraGaleria} type="file" accept="image/*" hidden disabled={enviandoExtra} onChange={aoEscolherExtra} />
          </div>

          {cadastro.extras.length > 0 ? (
            <ul className="ar-grade" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              {cadastro.extras.map((x) => (
                <li key={x.id}>
                  <figure className="ar-foto" style={{ margin: 0 }}>
                    <img src={x.url} alt={`Foto extra: ${TIPOS_EXTRA.find(([c]) => c === x.tipo)?.[1] ?? 'sem tipo'}`} />
                    <figcaption>{TIPOS_EXTRA.find(([c]) => c === x.tipo)?.[1] ?? 'Extra'}</figcaption>
                  </figure>
                  <button type="button" className="ar-link" onClick={() => removerExtra(x.id)}>
                    Remover
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <button type="button" className="ar-btn ar-btn-o" onClick={() => setEtapa('descricao')}>
              Voltar
            </button>
            <button type="button" className="ar-btn ar-btn-p" style={{ flex: 1 }} onClick={() => setEtapa('revisao')}>
              {cadastro.extras.length > 0 ? 'Continuar' : 'Pular'}
            </button>
          </div>
        </section>
      )}

      {/* ---------- Revisao ---------- */}
      {etapa === 'revisao' && (
        <section className="ar-card" aria-labelledby="t-rev">
          <h1 ref={tituloAposFotos} tabIndex={-1} id="t-rev">Revisão e envio</h1>
          <div className="ar-grade">
            {POSICOES_FOTO.map((p) => {
              const foto = fotoDe(p);
              return (
                <figure key={p} className="ar-foto" style={{ margin: 0 }}>
                  {foto ? <img src={foto.url} alt={`Foto: ${ROTULO_POSICAO[p]}`} /> : null}
                  <figcaption>{ROTULO_POSICAO[p]}</figcaption>
                </figure>
              );
            })}
          </div>
          <dl className="ar-linhas">
            {resumo.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
            <div>
              <dt>Descrição</dt>
              <dd style={{ maxWidth: '60%' }}>{cadastro.descricao ? `${cadastro.descricao.slice(0, 80)}…` : '—'}</dd>
            </div>
            {gerar3d && (
              <div>
                <dt>Seu saldo</dt>
                <dd>{saldoAtual === 1 ? '1 crédito' : `${saldoAtual} créditos`}</dd>
              </div>
            )}
          </dl>

          {!gerar3d ? (
            <button type="button" className="ar-btn ar-btn-p ar-btn-bloco" onClick={publicar} disabled={salvando}>
              {salvando ? 'Publicando...' : 'Publicar na loja'}
            </button>
          ) : semCreditos || saldoAtual < 1 ? (
            <div className="ar-alerta ar-alerta-erro" role="alert">
              Você não tem créditos para gerar o 3D. Compre um pacote e volte: o cadastro fica salvo.
              <div style={{ marginTop: 10 }}>
                <Link href="/painel/creditos" className="ar-btn ar-btn-p">
                  Comprar créditos
                </Link>
              </div>
            </div>
          ) : (
            <button type="button" className="ar-btn ar-btn-p ar-btn-bloco" onClick={gerar}>
              Gerar 3D (1 crédito)
            </button>
          )}
          <button type="button" className="ar-btn ar-btn-o ar-btn-bloco" onClick={() => setEtapa('dados')}>
            Corrigir dados
          </button>
          <Link href="/painel/armacoes" className="ar-link" style={{ textAlign: 'center' }}>
            {gerar3d ? 'Salvar sem 3D por enquanto' : 'Salvar como rascunho'}
          </Link>
        </section>
      )}

      {/* ---------- Gerando ---------- */}
      {etapa === 'gerando' && (
        <section className="ar-card" aria-labelledby="t-ger" aria-live="polite">
          <h1 id="t-ger">Montando o 3D</h1>
          <p className="ar-muted">Leva alguns minutos. Pode sair: o cadastro continua e fica na sua lista de armações.</p>
          <ol className="ar-etapas">
            {[...ETAPAS_GERANDO, 'Pronto'].map((t, i) => (
              <li key={t} className={i < passoGeracao ? 'feita' : i === passoGeracao ? 'atual' : ''}>
                <i />
                {t}
              </li>
            ))}
          </ol>
          <NovaArmacao rotulo="Cadastrar a próxima armação" />
          <Link href="/painel/armacoes" className="ar-link">
            Ver a lista
          </Link>
        </section>
      )}

      {etapa === 'pendente' && (
        <section className="ar-card" aria-labelledby="t-pendente" aria-live="polite">
          <h1 id="t-pendente">Confirmação pendente</h1>
          <p>O resultado da geração e a cobrança do crédito ainda precisam de confirmação. A tela consulta o cadastro automaticamente.</p>
          <Link href="/painel/armacoes" className="ar-link">Ver a lista de armações</Link>
        </section>
      )}

      {/* ---------- Pronta ---------- */}
      {etapa === 'pronta' && (
        <section className="ar-card" aria-labelledby="t-pronta">
          <span className="ar-pill ar-pill-ok" style={{ alignSelf: 'flex-start', marginLeft: 0 }}>
            {cadastro.glbUrl ? '3D pronto' : 'Publicada'}
          </span>
          <h1 id="t-pronta">{[cadastro.marca, cadastro.modelo].filter(Boolean).join(' ') || 'Armação pronta'}</h1>
          {cadastro.glbUrl && <p className="ar-muted">Fundo branco, recorte limpo, luz e cor corrigidas.</p>}
          {cadastro.glbUrl ? (
            <div className="ar-viewer">
              <Visualizador3D src={cadastro.glbUrl} alt={`Modelo 3D de ${[cadastro.marca, cadastro.modelo].filter(Boolean).join(' ')}`} className="ar-viewer-int" />
            </div>
          ) : null}
          <div className="ar-grade">
            {POSICOES_FOTO.map((p) => {
              const foto = fotoDe(p);
              const url = foto?.urlTratada ?? foto?.url;
              return (
                <figure key={p} className="ar-foto" style={{ margin: 0 }}>
                  {url ? <img src={url} alt={`${foto?.urlTratada ? 'Foto tratada' : 'Foto'}: ${ROTULO_POSICAO[p]}`} /> : null}
                  <figcaption>{p === 'frente' ? 'Frente (capa)' : ROTULO_POSICAO[p]}</figcaption>
                </figure>
              );
            })}
          </div>
          {cadastro.extras.length > 0 ? (
            <>
              <h2>Fotos extras</h2>
              <div className="ar-grade">
                {cadastro.extras.map((x) => (
                  <figure key={x.id} className="ar-foto" style={{ margin: 0 }}>
                    <img src={x.url} alt={`Foto extra: ${TIPOS_EXTRA.find(([c]) => c === x.tipo)?.[1] ?? 'sem tipo'}`} />
                  </figure>
                ))}
              </div>
            </>
          ) : null}
          <dl className="ar-linhas">
            {resumo.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
            {cadastro.corArmacao ? (
              <div>
                <dt>Cor (vista pela IA)</dt>
                <dd>{cadastro.corArmacao}</dd>
              </div>
            ) : null}
          </dl>

          {cadastro.status === 'publicada' ? (
            <>
              <a className="ar-btn ar-btn-p ar-btn-bloco" href={`${urlLoja}/p/${cadastro.id}`} target="_blank" rel="noreferrer">
                Ver na loja
              </a>
            </>
          ) : (
            <button type="button" className="ar-btn ar-btn-p ar-btn-bloco" onClick={publicar} disabled={salvando}>
              {salvando ? 'Publicando...' : 'Publicar na loja'}
            </button>
          )}
          {cadastro.glbUrl ? (
            <a className="ar-btn ar-btn-o ar-btn-bloco" href={cadastro.glbUrl} download>
              Baixar o 3D (.glb)
            </a>
          ) : null}
          <NovaArmacao rotulo="Cadastrar a próxima armação" />
          <Link href="/painel/armacoes" className="ar-link" style={{ textAlign: 'center' }}>
            Ver a lista
          </Link>
        </section>
      )}
    </div>
  );
}
