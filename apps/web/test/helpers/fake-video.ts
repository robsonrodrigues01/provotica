import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

export const FAKE_VIDEO_PATH = '/tmp/rosto_fake.mjpeg';
export const PORTRAIT_PATH = path.join(
  os.homedir(),
  'Library/Mobile Documents/com~apple~CloudDocs/Provótica/identity/assets/photography/portrait.jpg'
);

/**
 * Garante que o arquivo MJPEG sintético para câmera falsa existe em /tmp/rosto_fake.mjpeg.
 * Criado a partir de portrait.jpg redimensionado para 640x480 e concatenado 90 vezes.
 */
export function garantirVideoFake(): string {
  if (fs.existsSync(FAKE_VIDEO_PATH) && fs.statSync(FAKE_VIDEO_PATH).size > 100_000) {
    return FAKE_VIDEO_PATH;
  }

  if (!fs.existsSync(PORTRAIT_PATH)) {
    throw new Error(`Arquivo base de foto facial não encontrado em: ${PORTRAIT_PATH}`);
  }

  const scriptPython = `
import os
from PIL import Image
import io

src = "${PORTRAIT_PATH}"
dst = "${FAKE_VIDEO_PATH}"

im = Image.open(src)
im_resized = im.convert('RGB').resize((640, 480))
buf = io.BytesIO()
im_resized.save(buf, format='JPEG', quality=85)
jpeg_bytes = buf.getvalue()

with open(dst, 'wb') as f:
    for _ in range(90):
        f.write(jpeg_bytes)
`;

  execFileSync('python3', ['-c', scriptPython]);

  if (!fs.existsSync(FAKE_VIDEO_PATH)) {
    throw new Error(`Falha ao gerar arquivo de vídeo sintético em: ${FAKE_VIDEO_PATH}`);
  }

  return FAKE_VIDEO_PATH;
}
