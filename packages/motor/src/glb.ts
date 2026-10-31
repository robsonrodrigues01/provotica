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
