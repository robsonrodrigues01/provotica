import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { rm, mkdir } from 'node:fs/promises';
import postgres, { type Sql } from 'postgres';
import {
  criarLoja,
  getSqlOwner,
  closeAll,
  type LojaUsuario,
} from '@provotica/db';

// 1. Configuracao de diretorio temporario para o driver de armazenamento local
const tempStorageDir = join(
  tmpdir(),
  `provotica-storage-test-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
);
process.env.STORAGE_LOCAL_DIR = tempStorageDir;
// Estes testes sao do armazenamento LOCAL: forca o driver e nunca grava no bucket real.
process.env.STORAGE_DRIVER = 'local';

// 2. Mock de sessao do usuario
let usuarioAutenticado: { id: string; email: string; name: string } | null = null;

vi.mock('@/lib/sessao', () => ({
  obterSessao: vi.fn(async () => {
    if (!usuarioAutenticado) return null;
    return { usuario: usuarioAutenticado };
  }),
  exigirSessao: vi.fn(async () => {
    if (!usuarioAutenticado) throw new Error('Redirect /entrar');
    return { usuario: usuarioAutenticado };
  }),
}));

// Import dos route handlers
import { POST as postSolicitar } from '../app/api/upload/solicitar/route';
import { PUT as putUploadLocal } from '../app/api/upload/local/route';
import { GET as getArquivos } from '../app/api/arquivos/[...chave]/route';
import { GET as getProdutos, POST as postProdutos } from '../app/api/produtos/route';
import {
  GET as getProdutoId,
  PATCH as patchProdutoId,
  DELETE as deleteProdutoId,
} from '../app/api/produtos/[id]/route';
import {
  GET as getConfiguracoes,
  PUT as putConfiguracoes,
} from '../app/api/configuracoes/route';

function rand(): string {
  return Math.random().toString(36).slice(2, 9);
}

// Arquivos de teste com assinaturas reais (magic bytes)
const JPEG_VALIDO = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
  0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
]);
const PNG_VALIDO = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01,
]);
const GLB_VALIDO = Buffer.from([
  0x67, 0x6c, 0x54, 0x46, 0x02, 0x00, 0x00, 0x00, 0x20, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
]);
const TEXTO_FALSO_JPG = Buffer.from(
  'Isto eh um arquivo de texto comum fingindo ser uma imagem jpeg'
);

let sqlDono: Sql;
const lojasParaLimpar = new Set<string>();
let testUserId: string;
let testLoja: { id: string; slug: string };

/**
 * Helper para realizar o ciclo de upload local completo (solicitar -> PUT local)
 */
async function realizarUploadLocal(
  finalidade: 'foto_frente' | 'foto_lado' | 'foto_extra' | 'glb' | 'logo',
  contentType: string,
  conteudo: Buffer
): Promise<string> {
  const reqSol = new NextRequest('http://app.localhost:3000/api/upload/solicitar', {
    method: 'POST',
    body: JSON.stringify({
      finalidade,
      contentType,
      tamanho: conteudo.length,
    }),
  });
  const resSol = await postSolicitar(reqSol);
  expect(resSol.status).toBe(200);
  const dataSol = await resSol.json();
  const chave = dataSol.chave;
  const uploadUrl = dataSol.upload.url;

  const alvoPut = /^https?:\/\//.test(uploadUrl) ? uploadUrl : `http://app.localhost:3000${uploadUrl}`;
  const reqPut = new NextRequest(alvoPut, {
    method: 'PUT',
    body: new Uint8Array(conteudo),
  });
  const resPut = await putUploadLocal(reqPut);
  expect(resPut.status).toBe(200);

  return chave;
}

beforeAll(async () => {
  await mkdir(tempStorageDir, { recursive: true });

  const envPath = join(process.cwd(), '.env.local');
  if (typeof process.loadEnvFile === 'function') {
    try {
      process.loadEnvFile(envPath);
    } catch {
      // Ignora se ja carregado
    }
  }

  sqlDono = getSqlOwner();

  // Cria usuario e loja de teste com plano essencial (limite 20)
  testUserId = `usr-api-${rand()}`;
  usuarioAutenticado = {
    id: testUserId,
    email: `${testUserId}@example.com`,
    name: 'Usuario Teste API',
  };

  const slug = `loja-api-${rand()}`;
  const lojaId = await criarLoja({
    userId: testUserId,
    nome: 'Ótica Teste API',
    whatsapp: '11988887777',
    slug,
    plano: 'essencial',
  });
  lojasParaLimpar.add(lojaId);
  testLoja = { id: lojaId, slug };
});

afterAll(async () => {
  // Limpeza no banco
  if (sqlDono) {
    const ids = Array.from(lojasParaLimpar);
    if (ids.length > 0) {
      await sqlDono`DELETE FROM configuracoes_loja WHERE loja_id IN ${sqlDono(ids)}`;
      await sqlDono`DELETE FROM produto_fotos WHERE loja_id IN ${sqlDono(ids)}`;
      await sqlDono`DELETE FROM produtos WHERE loja_id IN ${sqlDono(ids)}`;
      await sqlDono`DELETE FROM slugs_bloqueados WHERE loja_id IN ${sqlDono(ids)}`;
      await sqlDono`DELETE FROM lojas WHERE id IN ${sqlDono(ids)}`;
    }
    await sqlDono.end();
  }
  await closeAll();

  // Limpeza de arquivos temporarios
  await rm(tempStorageDir, { recursive: true, force: true }).catch(() => {});
});

describe('Rotas de API Fase 2 (Ponte)', () => {
  describe('POST /api/upload/solicitar', () => {
    it('1. Deve rejeitar solicitacao com finalidade invalida (422)', async () => {
      const req = new NextRequest('http://app.localhost:3000/api/upload/solicitar', {
        method: 'POST',
        body: JSON.stringify({
          finalidade: 'finalidade_inexistente',
          contentType: 'image/jpeg',
          tamanho: 1024,
        }),
      });
      const res = await postSolicitar(req);
      expect(res.status).toBe(422);
      const data = await res.json();
      expect(data.erro).toBeTruthy();
    });

    it('2. Deve rejeitar tamanho invalido ou negativo (422)', async () => {
      const req = new NextRequest('http://app.localhost:3000/api/upload/solicitar', {
        method: 'POST',
        body: JSON.stringify({
          finalidade: 'foto_frente',
          contentType: 'image/jpeg',
          tamanho: -50,
        }),
      });
      const res = await postSolicitar(req);
      expect(res.status).toBe(422);
    });

    it('3. Deve recusar GLB declarado com 25 MB + 1 byte (422)', async () => {
      const tamanhoExcedente = 25 * 1024 * 1024 + 1;
      const req = new NextRequest('http://app.localhost:3000/api/upload/solicitar', {
        method: 'POST',
        body: JSON.stringify({
          finalidade: 'glb',
          contentType: 'model/gltf-binary',
          tamanho: tamanhoExcedente,
        }),
      });
      const res = await postSolicitar(req);
      expect(res.status).toBe(422);
      const data = await res.json();
      expect(data.erro).toContain('limite');
    });

    it('4. Deve recusar mime de GIF (422)', async () => {
      const req = new NextRequest('http://app.localhost:3000/api/upload/solicitar', {
        method: 'POST',
        body: JSON.stringify({
          finalidade: 'foto_frente',
          contentType: 'image/gif',
          tamanho: 2048,
        }),
      });
      const res = await postSolicitar(req);
      expect(res.status).toBe(422);
      const data = await res.json();
      expect(data.erro).toContain('não permitido');
    });

    it('5. Deve devolver 401 se nao autenticado', async () => {
      const anterior = usuarioAutenticado;
      usuarioAutenticado = null;
      try {
        const req = new NextRequest('http://app.localhost:3000/api/upload/solicitar', {
          method: 'POST',
          body: JSON.stringify({
            finalidade: 'foto_frente',
            contentType: 'image/jpeg',
            tamanho: 1024,
          }),
        });
        const res = await postSolicitar(req);
        expect(res.status).toBe(401);
      } finally {
        usuarioAutenticado = anterior;
      }
    });
  });

  describe('Upload Local e Servir Arquivos', () => {
    it('Deve realizar upload local e servir o arquivo via GET /api/arquivos/[...chave]', async () => {
      const chave = await realizarUploadLocal('foto_frente', 'image/jpeg', JPEG_VALIDO);
      expect(chave).toContain(testLoja.id);

      const reqGet = new NextRequest(`http://app.localhost:3000/api/arquivos/${chave}`);
      const resGet = await getArquivos(reqGet, {
        params: Promise.resolve({ chave: chave.split('/') }),
      });

      expect(resGet.status).toBe(200);
      expect(resGet.headers.get('content-type')).toBe('image/jpeg');
      expect(resGet.headers.get('cache-control')).toContain('immutable');

      const arrayBuf = await resGet.arrayBuffer();
      expect(Buffer.from(arrayBuf).equals(JPEG_VALIDO)).toBe(true);
    });

    it('Deve bloquear tentativa de path traversal com ".." em /api/arquivos', async () => {
      const reqGet = new NextRequest('http://app.localhost:3000/api/arquivos/../segredo.txt');
      const resGet = await getArquivos(reqGet, {
        params: Promise.resolve({ chave: ['..', 'segredo.txt'] }),
      });
      expect(resGet.status).toBe(400);
    });
  });

  describe('Validacao de Arquivos em Produtos (POST /api/produtos)', () => {
    it('Deve recusar chave que pertence a outra loja (422)', async () => {
      const outraLojaId = '00000000-0000-0000-0000-000000000000';
      const chaveOutraLoja = `lojas/${outraLojaId}/foto_frente/fake.jpg`;

      const req = new NextRequest('http://app.localhost:3000/api/produtos', {
        method: 'POST',
        body: JSON.stringify({
          marca: 'Ray-Ban',
          nome: 'Aviator',
          fotoFrenteChave: chaveOutraLoja,
          fotoLadoChave: `lojas/${testLoja.id}/foto_lado/lado.jpg`,
        }),
      });

      const res = await postProdutos(req);
      expect(res.status).toBe(422);
      const data = await res.json();
      expect(data.erros?.fotoFrenteChave).toBeTruthy();
    });

    it('Deve recusar arquivo com extensao certa mas conteudo errado (texto como .jpg) (422)', async () => {
      // Faz upload de texto com extensao jpeg
      const chaveTexto = await realizarUploadLocal(
        'foto_frente',
        'image/jpeg',
        TEXTO_FALSO_JPG
      );
      const chaveLadoValida = await realizarUploadLocal(
        'foto_lado',
        'image/png',
        PNG_VALIDO
      );

      const req = new NextRequest('http://app.localhost:3000/api/produtos', {
        method: 'POST',
        body: JSON.stringify({
          marca: 'Oakley',
          nome: 'Holbrook',
          fotoFrenteChave: chaveTexto,
          fotoLadoChave: chaveLadoValida,
        }),
      });

      const res = await postProdutos(req);
      expect(res.status).toBe(422);
      const data = await res.json();
      expect(data.erros?.fotoFrenteChave).toContain('não corresponde ao formato');
    });
  });

  describe('Fluxo Completo de Produto (POST, GET, PATCH, DELETE)', () => {
    let produtoIdCriado: string;
    let chaveFrente: string;
    let chaveLado: string;
    let chaveGlb: string;

    it('Deve criar produto de ponta a ponta com fotos e GLB', async () => {
      chaveFrente = await realizarUploadLocal('foto_frente', 'image/jpeg', JPEG_VALIDO);
      chaveLado = await realizarUploadLocal('foto_lado', 'image/png', PNG_VALIDO);
      chaveGlb = await realizarUploadLocal('glb', 'model/gltf-binary', GLB_VALIDO);

      const req = new NextRequest('http://app.localhost:3000/api/produtos', {
        method: 'POST',
        body: JSON.stringify({
          marca: 'Chilli Beans',
          nome: 'Vintage Round',
          tipo: 'solar',
          publico: 'unissex',
          precoCentavos: 28990,
          descontoPercentual: 10,
          fotoFrenteChave: chaveFrente,
          fotoLadoChave: chaveLado,
          glbChave: chaveGlb,
          medidaFrenteMm: 140,
          medidaHasteMm: 145,
          medidaPonteMm: 18,
          corArmacao: 'Dourado',
          corLente: 'Verde',
          material: 'Metal',
        }),
      });

      const res = await postProdutos(req);
      expect(res.status).toBe(201);
      const data = await res.json();
      expect(data.id).toBeTruthy();
      expect(data.urlFotoFrente).toContain(chaveFrente);
      expect(data.urlFotoLado).toContain(chaveLado);
      expect(data.urlGlb).toContain(chaveGlb);

      produtoIdCriado = data.id;
    });

    it('Deve obter produto criado por id com URLs publicas calculadas', async () => {
      const req = new NextRequest(
        `http://app.localhost:3000/api/produtos/${produtoIdCriado}`
      );
      const res = await getProdutoId(req, {
        params: Promise.resolve({ id: produtoIdCriado }),
      });

      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.id).toBe(produtoIdCriado);
      expect(data.marca).toBe('Chilli Beans');
      expect(data.nome).toBe('Vintage Round');
      expect(data.precoCentavos).toBe(28990);
      expect(data.urlFotoFrente).toBeTruthy();
      expect(data.urlFotoLado).toBeTruthy();
      expect(data.urlGlb).toBeTruthy();
    });

    it('Deve listar produtos da loja incluindo o produto criado', async () => {
      const res = await getProdutos();
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(Array.isArray(data)).toBe(true);
      const encontrado = data.find((p: any) => p.id === produtoIdCriado);
      expect(encontrado).toBeTruthy();
      expect(encontrado.marca).toBe('Chilli Beans');
      expect(encontrado.urlFotoFrente).toBeTruthy();
    });

    it('Deve atualizar produto com PATCH alterando campos e substituindo imagem', async () => {
      const novaFotoFrente = await realizarUploadLocal(
        'foto_frente',
        'image/jpeg',
        JPEG_VALIDO
      );

      const req = new NextRequest(
        `http://app.localhost:3000/api/produtos/${produtoIdCriado}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            nome: 'Vintage Round Gold Edition',
            precoCentavos: 31990,
            fotoFrenteChave: novaFotoFrente,
          }),
        }
      );

      const res = await patchProdutoId(req, {
        params: Promise.resolve({ id: produtoIdCriado }),
      });

      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.nome).toBe('Vintage Round Gold Edition');
      expect(data.precoCentavos).toBe(31990);
      expect(data.fotoFrenteChave).toBe(novaFotoFrente);
      expect(data.urlFotoFrente).toContain(novaFotoFrente);
    });

    it('Deve remover produto com DELETE e retornar 404 em consultas posteriores', async () => {
      const reqDel = new NextRequest(
        `http://app.localhost:3000/api/produtos/${produtoIdCriado}`,
        { method: 'DELETE' }
      );
      const resDel = await deleteProdutoId(reqDel, {
        params: Promise.resolve({ id: produtoIdCriado }),
      });
      expect(resDel.status).toBe(200);

      const reqGet = new NextRequest(
        `http://app.localhost:3000/api/produtos/${produtoIdCriado}`
      );
      const resGet = await getProdutoId(reqGet, {
        params: Promise.resolve({ id: produtoIdCriado }),
      });
      expect(resGet.status).toBe(404);
    });
  });

  describe('Configuracoes da Loja (GET/PUT /api/configuracoes)', () => {
    it('Deve obter configuracoes com urlLogo', async () => {
      const res = await getConfiguracoes();
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.corPrincipal).toBe('#002BFD');
      expect(data.layout).toBe('classico');
      expect(data.urlLogo).toBeNull();
    });

    it('Deve atualizar configuracoes com nova cor e layout', async () => {
      const req = new NextRequest('http://app.localhost:3000/api/configuracoes', {
        method: 'PUT',
        body: JSON.stringify({
          corPrincipal: '#FF0055',
          layout: 'moderno',
          mostrarPreco: false,
          freteAtivo: true,
          freteTexto: 'Frete Grátis Sul e Sudeste',
        }),
      });

      const res = await putConfiguracoes(req);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.corPrincipal).toBe('#FF0055');
      expect(data.layout).toBe('moderno');
      expect(data.mostrarPreco).toBe(false);
      expect(data.freteAtivo).toBe(true);
      expect(data.freteTexto).toBe('Frete Grátis Sul e Sudeste');
    });
  });

  describe('Limite do Plano (409)', () => {
    it('Deve retornar 409 { codigo: "limite_do_plano", mensagem: "Limite do plano atingido" } ao exceder limite', async () => {
      // Plano essencial permite no maximo 20 armacoes.
      // Preenchemos ate atingir 20 produtos via conexao do dono:
      const prodsAtuais = await sqlDono<{ count: string }[]>`
        SELECT count(*) AS count FROM produtos WHERE loja_id = ${testLoja.id}
      `;
      const qtdAtual = Number(prodsAtuais[0]?.count || 0);
      const faltam = 20 - qtdAtual;

      if (faltam > 0) {
        await sqlDono`
          INSERT INTO produtos (
            loja_id, marca, nome, preco_centavos, foto_frente_chave, foto_lado_chave
          )
          SELECT
            ${testLoja.id},
            'Marca Lote',
            'Modelo ' || s,
            10000,
            'lojas/' || ${testLoja.id} || '/foto_frente/frente.jpg',
            'lojas/' || ${testLoja.id} || '/foto_lado/lado.jpg'
          FROM generate_series(1, ${faltam}) AS s
        `;
      }

      // Agora tenta criar o 21º produto via POST /api/produtos:
      const chaveFrente21 = await realizarUploadLocal(
        'foto_frente',
        'image/jpeg',
        JPEG_VALIDO
      );
      const chaveLado21 = await realizarUploadLocal(
        'foto_lado',
        'image/png',
        PNG_VALIDO
      );

      const req21 = new NextRequest('http://app.localhost:3000/api/produtos', {
        method: 'POST',
        body: JSON.stringify({
          marca: 'Excesso',
          nome: 'Produto 21',
          fotoFrenteChave: chaveFrente21,
          fotoLadoChave: chaveLado21,
        }),
      });

      const res21 = await postProdutos(req21);
      expect(res21.status).toBe(409);
      const data21 = await res21.json();
      expect(data21.codigo).toBe('limite_do_plano');
      expect(data21.mensagem).toBe('Limite do plano atingido');
    });
  });
});
