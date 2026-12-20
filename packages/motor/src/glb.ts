// GLB 2.0 minimo (uma caixa) para o motor falso: prova o caminho inteiro sem o motor real.

export interface MedidasCaixa {
  larguraMm: number;
  alturaMm: number;
  profundidadeMm: number;
}

const FACES: [number[], number[][]][] = [
  [[0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]],
  [[0, 0, -1], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]],
  [[1, 0, 0], [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]]],
  [[-1, 0, 0], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]]],
  [[0, 1, 0], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]]],
  [[0, -1, 0], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]],
];

function preencher(buffer: Buffer, byte: number): Buffer {
  const resto = buffer.length % 4;
  return resto === 0 ? buffer : Buffer.concat([buffer, Buffer.alloc(4 - resto, byte)]);
}

export function glbCaixa({ larguraMm, alturaMm, profundidadeMm }: MedidasCaixa): Buffer {
  const meio = [larguraMm / 2000, alturaMm / 2000, profundidadeMm / 2000];

  const posicoes: number[] = [];
  const normais: number[] = [];
  const indices: number[] = [];
  FACES.forEach(([normal, cantos], i) => {
    for (const canto of cantos) {
      posicoes.push(canto[0] * meio[0], canto[1] * meio[1], canto[2] * meio[2]);
      normais.push(...normal);
    }
    const base = i * 4;
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });

  const bufPos = Buffer.from(new Float32Array(posicoes).buffer);
  const bufNor = Buffer.from(new Float32Array(normais).buffer);
  const bufIdx = preencher(Buffer.from(new Uint16Array(indices).buffer), 0);
  const binario = Buffer.concat([bufPos, bufNor, bufIdx]);

  const json = {
    asset: { version: '2.0', generator: 'provotica-motor-falso' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: 'armacao-falsa' }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [0.1, 0.1, 0.12, 1], metallicFactor: 0.2, roughnessFactor: 0.6 } }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 24, type: 'VEC3', min: meio.map((v) => -v), max: meio },
      { bufferView: 1, componentType: 5126, count: 24, type: 'VEC3' },
      { bufferView: 2, componentType: 5123, count: indices.length, type: 'SCALAR' },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: bufPos.length, target: 34962 },
      { buffer: 0, byteOffset: bufPos.length, byteLength: bufNor.length, target: 34962 },
      { buffer: 0, byteOffset: bufPos.length + bufNor.length, byteLength: indices.length * 2, target: 34963 },
    ],
    buffers: [{ byteLength: binario.length }],
  };

  return montarGlb(json, binario);
}

function montarGlb(json: unknown, binario: Buffer): Buffer {
  const chunkJson = preencher(Buffer.from(JSON.stringify(json), 'utf8'), 0x20);
  const chunkBin = preencher(binario, 0);
  const total = 12 + 8 + chunkJson.length + 8 + chunkBin.length;

  const cabecalho = Buffer.alloc(12);
  cabecalho.write('glTF', 0, 'ascii');
  cabecalho.writeUInt32LE(2, 4);
  cabecalho.writeUInt32LE(total, 8);

  const cabJson = Buffer.alloc(8);
  cabJson.writeUInt32LE(chunkJson.length, 0);
  cabJson.write('JSON', 4, 'ascii');
  const cabBin = Buffer.alloc(8);
  cabBin.writeUInt32LE(chunkBin.length, 0);
  cabBin.write('BIN\0', 4, 'ascii');

  return Buffer.concat([cabecalho, cabJson, chunkJson, cabBin, chunkBin]);
}

// "TESTE" em pontos 5x7, uma linha de texto por fileira.
const LETRA = {
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
};
const TEXTO = ['T', 'E', 'S', 'T', 'E'] as const;

/**
 * Marca d'agua do sandbox: escreve "TESTE" na frente do modelo, como geometria, sem tocar no resto do GLB.
 * shortcut: usa a caixa das malhas sem aplicar a transformacao dos nos; ajustar se o motor real gerar nos com escala.
 */
export function marcarGlb(glb: Buffer): Buffer {
  const fimJson = 20 + glb.readUInt32LE(12);
  const json = JSON.parse(glb.subarray(20, fimJson).toString('utf8'));
  if (glb.toString('ascii', 0, 4) !== 'glTF' || glb.readUInt32LE(fimJson + 4) !== 0x004e4942 || json.buffers[0].uri) {
    throw new Error('glb_sem_bloco_binario');
  }
  const binario = preencher(glb.subarray(fimJson + 8, fimJson + 8 + glb.readUInt32LE(fimJson)), 0);

  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const malha of json.meshes) {
    for (const { attributes } of malha.primitives) {
      const a = json.accessors[attributes.POSITION];
      for (let i = 0; i < 3; i++) {
        min[i] = Math.min(min[i], a.min[i]);
        max[i] = Math.max(max[i], a.max[i]);
      }
    }
  }

  const colunas = TEXTO.length * 6 - 1;
  const ponto = (max[0] - min[0]) / colunas;
  const topo = (min[1] + max[1]) / 2 + 3.5 * ponto;
  const z = max[2] + ponto;
  const vertices: number[] = [];
  TEXTO.forEach((letra, n) =>
    LETRA[letra].forEach((linha, l) =>
      [...linha].forEach((bit, c) => {
        if (bit === '0') return;
        const x0 = min[0] + (n * 6 + c) * ponto;
        const y1 = topo - l * ponto;
        const [x1, y0] = [x0 + ponto, y1 - ponto];
        vertices.push(x0, y0, z, x1, y0, z, x1, y1, z, x0, y0, z, x1, y1, z, x0, y1, z);
      }),
    ),
  );
  const marca = Buffer.from(new Float32Array(vertices).buffer);
  // min/max precisam ser os valores gravados em float32.
  const eixo = (i: number) => Array.from(new Float32Array(vertices.filter((_, k) => k % 3 === i)));
  const eixos = [eixo(0), eixo(1), eixo(2)];

  (json.materials ??= []).push({
    name: 'marca-dagua',
    doubleSided: true,
    emissiveFactor: [0.9, 0, 0.2],
    pbrMetallicRoughness: { baseColorFactor: [0.9, 0, 0.2, 1], metallicFactor: 0, roughnessFactor: 1 },
  });
  json.bufferViews.push({ buffer: 0, byteOffset: binario.length, byteLength: marca.length, target: 34962 });
  json.accessors.push({
    bufferView: json.bufferViews.length - 1,
    componentType: 5126,
    count: vertices.length / 3,
    type: 'VEC3',
    min: eixos.map((v) => Math.min(...v)),
    max: eixos.map((v) => Math.max(...v)),
  });
  json.meshes.push({
    name: 'marca-dagua',
    primitives: [{ attributes: { POSITION: json.accessors.length - 1 }, material: json.materials.length - 1 }],
  });
  json.nodes.push({ name: 'marca-dagua', mesh: json.meshes.length - 1 });
  json.scenes[json.scene ?? 0].nodes.push(json.nodes.length - 1);
  json.buffers[0].byteLength = binario.length + marca.length;
  return montarGlb(json, Buffer.concat([binario, marca]));
}
