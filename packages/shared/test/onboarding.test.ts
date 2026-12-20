import { describe, it, expect } from 'vitest';
import {
  PASSOS_ONBOARDING,
  normalizarEstadoOnboarding,
  marcarPassoConcluido,
  calcularProgressoOnboarding,
  validarWhatsappOnboarding,
} from '../src/onboarding';

describe('onboarding guiado (domínio puro)', () => {
  it('define exatamente os 4 passos obrigatórios na ordem esperada', () => {
    expect(PASSOS_ONBOARDING.map((p) => p.titulo)).toEqual([
      'Confirmar o e-mail',
      'Escolher o endereço da loja',
      'Layout, cores e WhatsApp',
      'Publicar a loja',
    ]);
    expect(PASSOS_ONBOARDING.map((p) => p.numero)).toEqual([1, 2, 3, 4]);
  });

  it('normaliza estado vazio começando no Passo 1 de 4 quando e-mail não foi confirmado', () => {
    const estado = normalizarEstadoOnboarding(null);
    expect(estado).toEqual({
      passoAtual: 1,
      concluidos: [],
      publicadaEm: null,
      adiadoEm: null,
    });
    const progresso = calcularProgressoOnboarding(estado);
    expect(progresso.rotuloPasso).toBe('Passo 1 de 4');
    expect(progresso.rotuloConcluidos).toBe('0 passos concluídos');
    expect(progresso.completo).toBe(false);
  });

  it('marca o passo 1 como concluído e avança para Passo 2 de 4 quando e-mail já está verificado', () => {
    const estado = normalizarEstadoOnboarding({}, { emailVerificado: true });
    expect(estado.concluidos).toEqual(['email']);
    expect(estado.passoAtual).toBe(2);
    const progresso = calcularProgressoOnboarding(estado);
    expect(progresso.rotuloPasso).toBe('Passo 2 de 4');
    expect(progresso.rotuloConcluidos).toBe('1 passo concluído');
  });

  it('avança passo a passo e preserva etapas concluídas ao pular e retomar', () => {
    let estado = normalizarEstadoOnboarding(null);
    estado = marcarPassoConcluido(estado, 'email');
    expect(estado.passoAtual).toBe(2);
    expect(estado.concluidos).toEqual(['email']);

    estado = marcarPassoConcluido(estado, 'endereco');
    expect(estado.passoAtual).toBe(3);
    expect(estado.concluidos).toEqual(['email', 'endereco']);

    // Simula recarregar depois de "Fazer depois"
    const retomado = normalizarEstadoOnboarding({
      ...estado,
      adiadoEm: '2026-12-20T10:00:00.000Z',
    });
    expect(retomado.passoAtual).toBe(3);
    expect(retomado.concluidos).toEqual(['email', 'endereco']);
    expect(calcularProgressoOnboarding(retomado).rotuloPasso).toBe('Passo 3 de 4');
    expect(calcularProgressoOnboarding(retomado).rotuloConcluidos).toBe('2 passos concluídos');

    estado = marcarPassoConcluido(retomado, 'aparencia');
    expect(estado.passoAtual).toBe(4);

    estado = marcarPassoConcluido(estado, 'publicar');
    expect(estado.passoAtual).toBe(4);
    expect(calcularProgressoOnboarding(estado)).toMatchObject({
      concluidosCount: 4,
      total: 4,
      percentual: 100,
      completo: true,
    });
  });

  it('valida WhatsApp aceitando 10 a 13 dígitos e rejeitando valores curtos ou inválidos', () => {
    expect(validarWhatsappOnboarding('(11) 99999-1234')).toEqual({
      ok: true,
      digitos: '11999991234',
    });
    expect(validarWhatsappOnboarding('+55 11 99999-1234')).toEqual({
      ok: true,
      digitos: '5511999991234',
    });
    expect(validarWhatsappOnboarding('12345')).toMatchObject({ ok: false });
    expect(validarWhatsappOnboarding('')).toMatchObject({ ok: false });
  });
});
