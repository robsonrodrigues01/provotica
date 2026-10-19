import { describe, it, expect, vi } from 'vitest';
import { abrirCamera, pararCamera } from '../../src/deteccao/camera';
import { ErroProvador } from '../../src/tipos';

describe('camera.ts - Mapeamento de erros e controle de stream', () => {
  it('lanca camera_negada quando usuario ou sistema recusa permissao (NotAllowedError)', async () => {
    const mediaDevicesFake = {
      getUserMedia: vi.fn().mockRejectedValue({ name: 'NotAllowedError' }),
    } as unknown as MediaDevices;

    await expect(
      abrirCamera({
        mediaDevices: mediaDevicesFake,
        contexto: { isSecureContext: true, hostname: 'localhost' },
      })
    ).rejects.toThrowError(ErroProvador);

    try {
      await abrirCamera({
        mediaDevices: mediaDevicesFake,
        contexto: { isSecureContext: true, hostname: 'localhost' },
      });
    } catch (erro) {
      expect(erro).toBeInstanceOf(ErroProvador);
      expect((erro as ErroProvador).codigo).toBe('camera_negada');
      expect((erro as ErroProvador).mensagem).toMatch(/permissão/i);
    }
  });

  it('lanca camera_negada em SecurityError', async () => {
    const mediaDevicesFake = {
      getUserMedia: vi.fn().mockRejectedValue({ name: 'SecurityError' }),
    } as unknown as MediaDevices;

    try {
      await abrirCamera({
        mediaDevices: mediaDevicesFake,
        contexto: { isSecureContext: true, hostname: 'localhost' },
      });
    } catch (erro) {
      expect((erro as ErroProvador).codigo).toBe('camera_negada');
    }
  });

  it('lanca sem_camera quando nenhum dispositivo e encontrado (NotFoundError)', async () => {
    const mediaDevicesFake = {
      getUserMedia: vi.fn().mockRejectedValue({ name: 'NotFoundError' }),
    } as unknown as MediaDevices;

    try {
      await abrirCamera({
        mediaDevices: mediaDevicesFake,
        contexto: { isSecureContext: true, hostname: 'localhost' },
      });
    } catch (erro) {
      expect((erro as ErroProvador).codigo).toBe('sem_camera');
      expect((erro as ErroProvador).mensagem).toMatch(/Não encontramos uma câmera/i);
    }
  });

  it('tenta fallback quando ha OverconstrainedError e se persistir lanca sem_camera', async () => {
    const getUserMedia = vi
      .fn()
      .mockRejectedValueOnce({ name: 'OverconstrainedError' })
      .mockRejectedValueOnce({ name: 'OverconstrainedError' });

    const mediaDevicesFake = { getUserMedia } as unknown as MediaDevices;

    try {
      await abrirCamera({
        mediaDevices: mediaDevicesFake,
        contexto: { isSecureContext: true, hostname: 'localhost' },
      });
    } catch (erro) {
      expect(getUserMedia).toHaveBeenCalledTimes(2);
      expect((erro as ErroProvador).codigo).toBe('sem_camera');
    }
  });

  it('retorna stream com sucesso no fallback de OverconstrainedError', async () => {
    const streamFake = { id: 'stream-1' } as unknown as MediaStream;
    const getUserMedia = vi
      .fn()
      .mockRejectedValueOnce({ name: 'OverconstrainedError' })
      .mockResolvedValueOnce(streamFake);

    const mediaDevicesFake = { getUserMedia } as unknown as MediaDevices;

    const stream = await abrirCamera({
      mediaDevices: mediaDevicesFake,
      contexto: { isSecureContext: true, hostname: 'localhost' },
    });

    expect(stream).toBe(streamFake);
    expect(getUserMedia).toHaveBeenCalledTimes(2);
  });

  it('lanca camera_ocupada quando outro aplicativo usa a camera (NotReadableError)', async () => {
    const mediaDevicesFake = {
      getUserMedia: vi.fn().mockRejectedValue({ name: 'NotReadableError' }),
    } as unknown as MediaDevices;

    try {
      await abrirCamera({
        mediaDevices: mediaDevicesFake,
        contexto: { isSecureContext: true, hostname: 'localhost' },
      });
    } catch (erro) {
      expect((erro as ErroProvador).codigo).toBe('camera_ocupada');
      expect((erro as ErroProvador).mensagem).toMatch(/Outro app está usando a câmera/i);
    }
  });

  it('lanca sem_suporte quando mediaDevices ou getUserMedia nao existem', async () => {
    await expect(
      abrirCamera({
        mediaDevices: undefined,
        contexto: { isSecureContext: true, hostname: 'localhost' },
      })
    ).rejects.toThrowError(ErroProvador);

    try {
      await abrirCamera({
        mediaDevices: {} as MediaDevices,
        contexto: { isSecureContext: true, hostname: 'localhost' },
      });
    } catch (erro) {
      expect((erro as ErroProvador).codigo).toBe('sem_suporte');
      expect((erro as ErroProvador).mensagem).toMatch(/Este navegador ainda não consegue/i);
    }
  });

  it('lanca contexto_inseguro quando host nao for local e isSecureContext for false', async () => {
    const mediaDevicesFake = {
      getUserMedia: vi.fn().mockResolvedValue({}),
    } as unknown as MediaDevices;

    try {
      await abrirCamera({
        mediaDevices: mediaDevicesFake,
        contexto: { isSecureContext: false, hostname: 'minhaotica.com.br' },
      });
    } catch (erro) {
      expect((erro as ErroProvador).codigo).toBe('contexto_inseguro');
      expect((erro as ErroProvador).mensagem).toMatch(/endereço seguro \(https\)/i);
    }
  });

  it('aceita localhost, 127.0.0.1 e *.localhost como seguros mesmo com isSecureContext false', async () => {
    const streamFake = { id: 'stream-ok' } as unknown as MediaStream;
    const mediaDevicesFake = {
      getUserMedia: vi.fn().mockResolvedValue(streamFake),
    } as unknown as MediaDevices;

    // localhost
    const res1 = await abrirCamera({
      mediaDevices: mediaDevicesFake,
      contexto: { isSecureContext: false, hostname: 'localhost' },
    });
    expect(res1).toBe(streamFake);

    // 127.0.0.1
    const res2 = await abrirCamera({
      mediaDevices: mediaDevicesFake,
      contexto: { isSecureContext: false, hostname: '127.0.0.1' },
    });
    expect(res2).toBe(streamFake);

    // subdominio .localhost (ex: otica-demo.localhost)
    const res3 = await abrirCamera({
      mediaDevices: mediaDevicesFake,
      contexto: { isSecureContext: false, hostname: 'otica-demo.localhost' },
    });
    expect(res3).toBe(streamFake);
  });

  it('pararCamera para todas as trilhas do MediaStream', () => {
    const parar1 = vi.fn();
    const parar2 = vi.fn();
    const streamFake = {
      getTracks: vi.fn().mockReturnValue([{ stop: parar1 }, { stop: parar2 }]),
    } as unknown as MediaStream;

    pararCamera(streamFake);

    expect(parar1).toHaveBeenCalledTimes(1);
    expect(parar2).toHaveBeenCalledTimes(1);
  });

  it('pararCamera tolera stream nulo ou indefinido sem lancar excecao', () => {
    expect(() => pararCamera(null)).not.toThrow();
    expect(() => pararCamera(undefined)).not.toThrow();
  });
});
