import { describe, it, expect } from 'vitest';
import {
  MENSAGEM_PADRAO_QUERO_ESTE,
  montarMensagemQueroEste,
} from '../src/mensagem.js';

describe('Mensagens e WhatsApp (@provotica/shared)', () => {
  it('deve ter mensagem padrao definida', () => {
    expect(MENSAGEM_PADRAO_QUERO_ESTE).toBe('Olá! Tenho interesse neste modelo.');
  });

  it('deve montar mensagem com placeholders substituidos corretamente', () => {
    const template = 'Olá! Adorei o {modelo} e gostaria de saber se tem na loja. Link: {link}';
    const resultado = montarMensagemQueroEste(
      'Ray-Ban Aviador',
      'http://otica.localhost:3000/rayban',
      template
    );

    expect(resultado).toBe(
      'Olá! Adorei o Ray-Ban Aviador e gostaria de saber se tem na loja. Link: http://otica.localhost:3000/rayban'
    );
    expect(resultado).toContain('Ray-Ban Aviador');
    expect(resultado).toContain('http://otica.localhost:3000/rayban');
    // Nao deve ter anexo duplicado porque ja estavam no texto
    expect(resultado).not.toContain('\nModelo:');
  });

  it('deve anexar modelo e link se nao existirem placeholders no template', () => {
    const template = 'Olá! Quero tirar uma dúvida com a equipe.';
    const resultado = montarMensagemQueroEste(
      'Oakley Holbrook',
      'http://otica.localhost:3000/oakley',
      template
    );

    expect(resultado).toBe(
      'Olá! Quero tirar uma dúvida com a equipe.\nModelo: Oakley Holbrook\nLink: http://otica.localhost:3000/oakley'
    );
  });

  it('deve usar template padrao quando template for vazio, nulo ou espacos', () => {
    const resVazio = montarMensagemQueroEste('Prada 01', 'http://otica.localhost:3000/prada', '');
    expect(resVazio).toBe(
      'Olá! Tenho interesse neste modelo.\nModelo: Prada 01\nLink: http://otica.localhost:3000/prada'
    );

    const resEspacos = montarMensagemQueroEste(
      'Prada 01',
      'http://otica.localhost:3000/prada',
      '    '
    );
    expect(resEspacos).toBe(
      'Olá! Tenho interesse neste modelo.\nModelo: Prada 01\nLink: http://otica.localhost:3000/prada'
    );

    const resNull = montarMensagemQueroEste(
      'Prada 01',
      'http://otica.localhost:3000/prada',
      null
    );
    expect(resNull).toBe(
      'Olá! Tenho interesse neste modelo.\nModelo: Prada 01\nLink: http://otica.localhost:3000/prada'
    );

    const resUndefined = montarMensagemQueroEste(
      'Prada 01',
      'http://otica.localhost:3000/prada'
    );
    expect(resUndefined).toBe(
      'Olá! Tenho interesse neste modelo.\nModelo: Prada 01\nLink: http://otica.localhost:3000/prada'
    );
  });

  it('deve substituir multiplas ocorrencias de {modelo} repetido', () => {
    const template = 'O {modelo} é sensacional! Gostaria de reservar o {modelo}. Link: {link}';
    const resultado = montarMensagemQueroEste(
      'Armação Vogue 200',
      'http://otica.localhost:3000/vogue',
      template
    );

    expect(resultado).toBe(
      'O Armação Vogue 200 é sensacional! Gostaria de reservar o Armação Vogue 200. Link: http://otica.localhost:3000/vogue'
    );
    expect(resultado.split('Armação Vogue 200').length - 1).toBe(2);
    expect(resultado).not.toContain('{modelo}');
  });

  it('deve anexar apenas o link se o modelo ja estiver presente no texto mas o link nao', () => {
    const template = 'Olá! Quero saber o preço do modelo {modelo}.';
    const resultado = montarMensagemQueroEste(
      'Armação Vogue 200',
      'http://otica.localhost:3000/vogue',
      template
    );

    expect(resultado).toBe(
      'Olá! Quero saber o preço do modelo Armação Vogue 200.\nLink: http://otica.localhost:3000/vogue'
    );
  });

  it('deve anexar apenas o modelo se o link ja estiver presente no texto mas o modelo nao', () => {
    const template = 'Olá! Vi essa armação no link {link}.';
    const resultado = montarMensagemQueroEste(
      'Armação Vogue 200',
      'http://otica.localhost:3000/vogue',
      template
    );

    expect(resultado).toBe(
      'Olá! Vi essa armação no link http://otica.localhost:3000/vogue.\nModelo: Armação Vogue 200'
    );
  });
});
