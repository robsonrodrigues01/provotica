import * as motor from '@provotica/tryon';
import type { Estilo } from './embed-config';

const {
  estilo,
  sku,
  origem,
  modelo,
}: { estilo: Estilo; sku: string; origem: string; modelo: string | null } =
  JSON.parse(document.getElementById('data')!.textContent!);
const lang = (
  new URLSearchParams(location.search).get('lang') || estilo.idioma
).split('-')[0];
document.documentElement.lang = lang;
const t = (pt: string, en: string, es: string) =>
  lang === 'en' ? en : lang === 'es' ? es : pt;
const send = (type: string, mode?: string) =>
  parent.postMessage({ type, mode }, origem);
document.body.innerHTML = `<button id="close" aria-label="${t('Fechar', 'Close', 'Cerrar')}">×</button>
<main>
<section id="choice">
<h2>${t('Como quer provar?', 'How would you like to try on?', '¿Cómo quieres probar?')}</h2>
<button id="camera">${t('Usar câmera', 'Use camera', 'Usar cámara')}</button>
<button id="photo">${t('Escolher foto', 'Choose photo', 'Elegir foto')}</button>
<input hidden id="file" type="file" accept="image/png,image/jpeg,image/webp">
</section>
<div hidden id="stage"></div>
<p role="status" id="message"></p>
<section id="actions" hidden>
<label>${t('Tamanho', 'Size', 'Tamaño')} <input type="range" min="70" max="160" step="5" value="100"> <output>100%</output></label>
<p><button id="buy">${t('Comprar', 'Buy', 'Comprar')}</button>
<button id="back">${t('Voltar', 'Back', 'Volver')}</button></p>
</section>
<p>${t('Sua imagem fica neste aparelho.', 'Your image stays on this device.', 'Tu imagen permanece en este dispositivo.')}</p>
</main>${estilo.selo ? '<footer>tecnologia Provótica</footer>' : ''}`;
const el = (id: string) => document.getElementById(id)!;
const stage = el('stage'),
  choice = el('choice'),
  message = el('message'),
  actions = el('actions');
for (const id of ['buy', 'camera'])
  Object.assign(el(id).style, { color: estilo.cor, background: estilo.fundo });
const unavailable = t(
  'Modelo indisponível',
  'Model unavailable',
  'Modelo no disponible',
);
const unsupported = t(
  'Navegador incompatível',
  'Unsupported browser',
  'Navegador incompatible',
);
const errors: Record<string, string> = {
  sem_camera: t('Sem câmera', 'Camera unavailable', 'Sin cámara'),
  camera_negada: t('Câmera bloqueada', 'Camera blocked', 'Cámara bloqueada'),
  camera_ocupada: t('Câmera ocupada', 'Camera busy', 'Cámara ocupada'),
  foto_invalida: t('Foto inválida', 'Invalid photo', 'Foto no válida'),
  sem_suporte: unsupported,
  contexto_inseguro: unsupported,
};
let app: ReturnType<typeof motor.criarProvador> | undefined;
el('close').onclick = () => send('close');
el('back').onclick = () => location.reload();
window.addEventListener('pagehide', () => app?.destruir());
async function start(photo?: File) {
  if (!modelo) return;
  const mode = photo ? 'photo' : 'camera';
  choice.hidden = true;
  stage.hidden = false;
  message.textContent = photo
    ? t('Preparando foto…', 'Preparing photo…', 'Preparando foto…')
    : t(
        'Permita o acesso à câmera',
        'Allow camera access',
        'Permite el acceso a la cámara',
      );
  let tried = false;
  try {
    app = motor.criarProvador({
      container: stage,
      urls: { modelo: '/tryon/face_landmarker.task', wasm: '/tryon/wasm' },
      dependencias: {
        criarDetector: motor.criarDetector,
        criarRenderizador: (container, opts) =>
          new motor.RenderizadorOculos(container, opts),
        abrirCamera: (opts) =>
          motor.abrirCamera({
            facingMode: 'user',
            larguraIdeal: opts?.largura,
          }),
        pararCamera: motor.pararCamera,
      },
      aoMudar: (state) => {
        if (state.fase === 'foto' || state.fase === 'camera') {
          message.textContent = state.temRosto
            ? ''
            : t('Centralize o rosto', 'Center your face', 'Centra tu rostro');
          if (state.temRosto && !tried) {
            tried = true;
            send('tried', mode);
          }
        }
      },
    });
    await app.carregarArmacao({ id: sku, nome: sku, glbUrl: modelo });
    if (photo) await app.usarFoto(photo);
    else await app.iniciarCamera();
    actions.hidden = false;
    el('buy').onclick = () => send('buy', mode);
  } catch (err) {
    app?.destruir();
    stage.replaceChildren();
    stage.hidden = true;
    choice.hidden = false;
    message.textContent =
      errors[(err as { codigo?: string })?.codigo ?? ''] ?? unavailable;
  }
}
const range = document.querySelector('input[type=range]') as HTMLInputElement;
range.oninput = () => {
  if (!app) return;
  const steps = (range.valueAsNumber - app.tamanhoPercent()) / 5;
  for (let i = 0; i < Math.abs(steps); i++)
    steps > 0 ? app.aumentar() : app.diminuir();
  document.querySelector('output')!.value = range.value + '%';
};
const file = el('file') as HTMLInputElement;
file.onchange = () => {
  if (file.files?.[0]) void start(file.files[0]);
  file.value = '';
};
el('camera').onclick = () => void start();
el('photo').onclick = () => file.click();
if (
  !modelo ||
  !window.WebAssembly ||
  !document.createElement('canvas').getContext('webgl2')
) {
  choice.hidden = true;
  message.textContent = modelo ? unsupported : unavailable;
}
