'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  INSTRUCAO_POSICAO,
  ROTULO_POSICAO,
  avaliarQuadro,
  nitidez,
  NITIDEZ_MINIMA,
  type PosicaoFoto,
  type QuadroAvaliado,
} from '@provotica/shared';

const LARGURA_ANALISE = 96;
const ALTURA_ANALISE = 54;
const MAX_LADO_FOTO = 2000;
const ESPERA_AUTOMATICA_MS = 1500;

// Contornos da armacao por posicao (viewBox 0 0 220 90), os mesmos do design.
const CONTORNO: Record<PosicaoFoto, { d: string; espelhar?: boolean }> = {
  frente: {
    d: 'M8 10H212L204 58Q198 82 168 82H148Q124 82 120 56Q116 44 110 44Q104 44 100 56Q96 82 72 82H52Q22 82 16 58Z M30 24H92V46Q92 66 72 66H52Q30 66 30 46Z M128 24H190V46Q190 66 168 66H148Q128 66 128 46Z',
  },
  tras: {
    d: 'M8 10H212L204 58Q198 82 168 82H148Q124 82 120 56Q116 44 110 44Q104 44 100 56Q96 82 72 82H52Q22 82 16 58Z M30 24H92V46Q92 66 72 66H52Q30 66 30 46Z M128 24H190V46Q190 66 168 66H148Q128 66 128 46Z',
  },
  lateral_esquerda: {
    d: 'M12 30H176Q204 30 210 12M150 30Q172 32 172 56Q172 80 148 80H128Q108 80 108 56V30',
  },
  lateral_direita: {
    d: 'M12 30H176Q204 30 210 12M150 30Q172 32 172 56Q172 80 148 80H128Q108 80 108 56V30',
    espelhar: true,
  },
  cima: { d: 'M10 58Q110 8 210 58M10 58V74M210 58V74M96 38Q110 32 124 38' },
};

/** Reduz a imagem para no maximo MAX_LADO_FOTO e devolve um JPEG (as fotos do celular passam de 5 MB). */
export async function reduzirParaJpeg(fonte: CanvasImageSource, largura: number, altura: number): Promise<{ blob: Blob; nitida: boolean }> {
  const escala = Math.min(1, MAX_LADO_FOTO / Math.max(largura, altura));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(largura * escala);
  canvas.height = Math.round(altura * escala);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(fonte, 0, 0, canvas.width, canvas.height);

  const pequeno = document.createElement('canvas');
  pequeno.width = 160;
  pequeno.height = Math.max(3, Math.round((160 * canvas.height) / canvas.width));
  const pctx = pequeno.getContext('2d', { willReadFrequently: true })!;
  pctx.drawImage(canvas, 0, 0, pequeno.width, pequeno.height);
  const dados = pctx.getImageData(0, 0, pequeno.width, pequeno.height).data;
  const cinza = new Uint8ClampedArray(pequeno.width * pequeno.height);
  for (let i = 0; i < cinza.length; i++) cinza[i] = (dados[i * 4] * 299 + dados[i * 4 + 1] * 587 + dados[i * 4 + 2] * 114) / 1000;
  const nitida = nitidez(cinza, pequeno.width, pequeno.height) >= NITIDEZ_MINIMA;

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('sem_imagem'))), 'image/jpeg', 0.9),
  );
  return { blob, nitida };
}

/** Le um arquivo escolhido (galeria ou camera nativa) e o reduz. */
export async function arquivoParaJpeg(arquivo: File): Promise<{ blob: Blob; nitida: boolean }> {
  const bitmap = await createImageBitmap(arquivo);
  try {
    return await reduzirParaJpeg(bitmap, bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
  }
}

interface CameraProps {
  posicao: PosicaoFoto;
  numero: number;
  total: number;
  onFoto: (foto: { blob: Blob; nitida: boolean }) => void;
  onFechar: () => void;
  onSemCamera: () => void;
}

export function Camera({ posicao, numero, total, onFoto, onFechar, onSemCamera }: CameraProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const anteriorRef = useRef<Uint8ClampedArray | undefined>(undefined);
  const verdesRef = useRef(0);
  const capturandoRef = useRef(false);

  const [pronta, setPronta] = useState(false);
  const [avaliacao, setAvaliacao] = useState<QuadroAvaliado | null>(null);
  const [retrato, setRetrato] = useState(false);

  const capturar = useCallback(async () => {
    const video = videoRef.current;
    if (!video || capturandoRef.current || !video.videoWidth) return;
    capturandoRef.current = true;
    try {
      onFoto(await reduzirParaJpeg(video, video.videoWidth, video.videoHeight));
    } finally {
      capturandoRef.current = false;
    }
  }, [onFoto]);

  useEffect(() => {
    let ativo = true;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        onSemCamera();
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        });
        if (!ativo) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current!;
        video.srcObject = stream;
        await video.play().catch(() => {});
        setPronta(true);
      } catch {
        if (ativo) onSemCamera();
      }
    })();

    return () => {
      ativo = false;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
    // onSemCamera muda a cada render do pai; a camera so liga uma vez por posicao.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const atualizar = () => setRetrato(window.innerHeight > window.innerWidth);
    atualizar();
    window.addEventListener('resize', atualizar);
    return () => window.removeEventListener('resize', atualizar);
  }, []);

  // A cada 200 ms olha um quadro pequeno: luz, nitidez e tremor. Tudo certo por 1,5 s dispara sozinho.
  useEffect(() => {
    if (!pronta) return;
    const canvas = document.createElement('canvas');
    canvas.width = LARGURA_ANALISE;
    canvas.height = ALTURA_ANALISE;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

    const timer = setInterval(() => {
      const video = videoRef.current;
      if (!video || !video.videoWidth) return;
      ctx.drawImage(video, 0, 0, LARGURA_ANALISE, ALTURA_ANALISE);
      const dados = ctx.getImageData(0, 0, LARGURA_ANALISE, ALTURA_ANALISE).data;
      const cinza = new Uint8ClampedArray(LARGURA_ANALISE * ALTURA_ANALISE);
      for (let i = 0; i < cinza.length; i++) cinza[i] = (dados[i * 4] * 299 + dados[i * 4 + 1] * 587 + dados[i * 4 + 2] * 114) / 1000;

      const r = avaliarQuadro({ cinza, largura: LARGURA_ANALISE, altura: ALTURA_ANALISE, anterior: anteriorRef.current });
      anteriorRef.current = cinza;
      setAvaliacao(r);

      verdesRef.current = r.tudoCerto ? verdesRef.current + 200 : 0;
      if (verdesRef.current >= ESPERA_AUTOMATICA_MS) {
        verdesRef.current = 0;
        void capturar();
      }
    }, 200);
    return () => clearInterval(timer);
  }, [pronta, capturar]);

  const contorno = CONTORNO[posicao];
  const selos = [
    { ok: avaliacao?.luz === 'ok', texto: avaliacao?.luz === 'escura' ? 'Pouca luz' : avaliacao?.luz === 'clara' ? 'Luz forte demais' : 'Luz ok' },
    { ok: Boolean(avaliacao?.nitida), texto: avaliacao?.nitida ? 'Nítida' : 'Sem foco' },
    { ok: Boolean(avaliacao?.estavel), texto: avaliacao?.estavel ? 'Sem tremor' : 'Segure firme' },
  ];

  return (
    <div className="ar-cam" role="dialog" aria-modal="true" aria-label={`Foto ${numero} de ${total}: ${ROTULO_POSICAO[posicao]}`}>
      {retrato ? <div className="ar-cam-girar">Gire o celular para a horizontal</div> : null}
      <div className="ar-cam-palco">
        <video ref={videoRef} playsInline muted autoPlay aria-hidden="true" />
        <div className="ar-cam-topo">
          <button type="button" className="ar-cam-fechar" onClick={onFechar} aria-label="Fechar a câmera">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
          <span className="ar-cam-bolha">
            {numero} de {total}
          </span>
          <span className="ar-cam-bolha" style={{ flex: 1, textAlign: 'center' }}>
            {INSTRUCAO_POSICAO[posicao]}
          </span>
        </div>
        <svg
          className={`ar-cam-silhueta${avaliacao?.tudoCerto ? ' ok' : ''}`}
          viewBox="0 0 220 90"
          aria-hidden="true"
          style={contorno.espelhar ? { transform: 'translateY(-50%) scaleX(-1)' } : undefined}
        >
          <path d={contorno.d} fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" fillRule="evenodd" />
        </svg>
        <div className="ar-cam-selos" role="status" aria-live="polite">
          {selos.map((s) => (
            <span key={s.texto} className={`ar-cam-selo${s.ok ? ' ok' : ''}`}>
              <i />
              {s.texto}
            </span>
          ))}
        </div>
      </div>
      <div className="ar-cam-rodape">
        <button type="button" className="ar-cam-disparo" onClick={() => void capturar()} disabled={!pronta} aria-label="Tirar a foto" />
      </div>
    </div>
  );
}
