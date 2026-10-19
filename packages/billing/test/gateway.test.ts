import crypto from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import {
  ABACATEPAY_CHAVE_PUBLICA_WEBHOOK,
  ErroGateway,
  GatewayAbacatePay,
  GatewaySimulado,
  interpretarEvento,
  verificarWebhook,
} from '../src/gateway/index';

describe('Gateway de Pagamento (@provotica/billing/gateway)', () => {
  describe('webhook.ts: verificacao e interpretacao de eventos', () => {
    const segredoTeste = 'segredo_webhook_teste_123';
    const chaveHmacTeste = ABACATEPAY_CHAVE_PUBLICA_WEBHOOK;

    function assinarCorpo(corpo: string, chave = chaveHmacTeste): string {
      return crypto.createHmac('sha256', chave).update(Buffer.from(corpo, 'utf8')).digest('base64');
    }

    it('deve validar assinatura e segredo validos', () => {
      const corpo = JSON.stringify({ id: 'log_123', event: 'transparent.completed' });
      const assinatura = assinarCorpo(corpo);

      const resultado = verificarWebhook({
        corpoCru: corpo,
        headers: { 'x-webhook-signature': assinatura },
        query: { webhookSecret: segredoTeste },
        segredo: segredoTeste,
      });

      expect(resultado.ok).toBe(true);
      expect(resultado.motivo).toBeUndefined();
    });

    it('deve aceitar URLSearchParams e headers em caixa alta', () => {
      const corpo = JSON.stringify({ id: 'log_456' });
      const assinatura = assinarCorpo(corpo);
      const queryParams = new URLSearchParams();
      queryParams.set('webhookSecret', segredoTeste);

      const resultado = verificarWebhook({
        corpoCru: corpo,
        headers: { 'X-WEBHOOK-SIGNATURE': assinatura },
        query: queryParams,
        segredo: segredoTeste,
      });

      expect(resultado.ok).toBe(true);
    });

    it('deve recusar quando segredo da query estiver ausente', () => {
      const corpo = JSON.stringify({ id: 'log_123' });
      const assinatura = assinarCorpo(corpo);

      const resultado = verificarWebhook({
        corpoCru: corpo,
        headers: { 'x-webhook-signature': assinatura },
        query: {},
        segredo: segredoTeste,
      });

      expect(resultado.ok).toBe(false);
      expect(resultado.motivo).toBe('webhook_secret_ausente');
    });

    it('deve recusar quando segredo da query estiver errado', () => {
      const corpo = JSON.stringify({ id: 'log_123' });
      const assinatura = assinarCorpo(corpo);

      const resultado = verificarWebhook({
        corpoCru: corpo,
        headers: { 'x-webhook-signature': assinatura },
        query: { webhookSecret: 'segredo_incorreto' },
        segredo: segredoTeste,
      });

      expect(resultado.ok).toBe(false);
      expect(resultado.motivo).toBe('webhook_secret_invalido');
    });

    it('deve recusar quando header de assinatura estiver ausente', () => {
      const corpo = JSON.stringify({ id: 'log_123' });

      const resultado = verificarWebhook({
        corpoCru: corpo,
        headers: {},
        query: { webhookSecret: segredoTeste },
        segredo: segredoTeste,
      });

      expect(resultado.ok).toBe(false);
      expect(resultado.motivo).toBe('assinatura_ausente');
    });

    it('deve recusar quando assinatura HMAC estiver incorreta', () => {
      const corpo = JSON.stringify({ id: 'log_123' });

      const resultado = verificarWebhook({
        corpoCru: corpo,
        headers: { 'x-webhook-signature': 'assinatura_invalida_base64==' },
        query: { webhookSecret: segredoTeste },
        segredo: segredoTeste,
      });

      expect(resultado.ok).toBe(false);
      expect(resultado.motivo).toBe('assinatura_invalida');
    });

    it('deve recusar quando o corpo for adulterado em 1 byte', () => {
      const corpoOriginal = JSON.stringify({ id: 'log_123', amount: 1000 });
      const assinatura = assinarCorpo(corpoOriginal);
      const corpoAdulterado = JSON.stringify({ id: 'log_123', amount: 1001 });

      const resultado = verificarWebhook({
        corpoCru: corpoAdulterado,
        headers: { 'x-webhook-signature': assinatura },
        query: { webhookSecret: segredoTeste },
        segredo: segredoTeste,
      });

      expect(resultado.ok).toBe(false);
      expect(resultado.motivo).toBe('assinatura_invalida');
    });

    it('deve utilizar timingSafeEqual para comparacao em tempo constante', () => {
      const spyTimingSafe = vi.spyOn(crypto, 'timingSafeEqual');
      const corpo = JSON.stringify({ id: 'log_timing' });
      const assinatura = assinarCorpo(corpo);

      verificarWebhook({
        corpoCru: corpo,
        headers: { 'x-webhook-signature': assinatura },
        query: { webhookSecret: segredoTeste },
        segredo: segredoTeste,
      });

      expect(spyTimingSafe).toHaveBeenCalled();
      spyTimingSafe.mockRestore();
    });

    it('deve interpretar evento subscription.completed como assinatura_ativada', () => {
      const payload = {
        id: 'log_taQArRTApemxwcbw5EJeF3hS',
        event: 'subscription.completed',
        apiVersion: 2,
        devMode: false,
        data: {
          subscription: {
            id: 'subs_tAFqDWBhcEYTjQh2K0ZYDHau',
            amount: 29900,
            currency: 'BRL',
            method: 'CARD',
            status: 'ACTIVE',
          },
          payment: {
            id: 'char_xyz789',
            externalId: 'ext_pedido_456',
            amount: 29900,
          },
          checkout: {
            id: 'bill_jskd3TMfScHZDJe5NSZjTmQ4',
          },
        },
      };

      const evento = interpretarEvento(payload);
      expect(evento.tipo).toBe('assinatura_ativada');
      expect(evento.idEvento).toBe('log_taQArRTApemxwcbw5EJeF3hS');
      expect(evento.assinaturaId).toBe('subs_tAFqDWBhcEYTjQh2K0ZYDHau');
      expect(evento.cobrancaId).toBe('char_xyz789');
      expect(evento.externoId).toBe('ext_pedido_456');
      expect(evento.valorCentavos).toBe(29900);
      expect(evento.bruto).toEqual(payload);
    });

    it('deve interpretar evento subscription.renewed como assinatura_renovada', () => {
      const payload = {
        id: 'log_renew123',
        event: 'subscription.renewed',
        data: {
          subscription: {
            id: 'subs_123',
            amount: 19900,
          },
          payment: {
            id: 'char_renew_1',
            externalId: 'loja_ciclo_2',
            amount: 19900,
          },
        },
      };

      const evento = interpretarEvento(payload);
      expect(evento.tipo).toBe('assinatura_renovada');
      expect(evento.idEvento).toBe('log_renew123');
      expect(evento.assinaturaId).toBe('subs_123');
      expect(evento.cobrancaId).toBe('char_renew_1');
      expect(evento.externoId).toBe('loja_ciclo_2');
      expect(evento.valorCentavos).toBe(19900);
    });

    it('deve interpretar evento subscription.payment_failed como assinatura_falhou', () => {
      const payload = {
        id: 'log_fail123',
        event: 'subscription.payment_failed',
        data: {
          subscription: {
            id: 'subs_123',
            amount: 19900,
          },
          installmentId: 'intl_fail_1',
          retryNumber: 2,
        },
      };

      const evento = interpretarEvento(payload);
      expect(evento.tipo).toBe('assinatura_falhou');
      expect(evento.idEvento).toBe('log_fail123');
      expect(evento.assinaturaId).toBe('subs_123');
      expect(evento.cobrancaId).toBe('intl_fail_1');
      expect(evento.motivo).toBe('tentativa_2');
    });

    it('deve interpretar evento subscription.cancelled com cancelamento por retentativas', () => {
      const payload = {
        id: 'log_canc123',
        event: 'subscription.cancelled',
        data: {
          subscription: {
            id: 'subs_123',
            amount: 29900,
            status: 'CANCELLED',
            cancelPolicy: 'NOW',
            cancelledDueTo: 'max_payment_retries_exceeded',
          },
          payment: {
            id: 'char_last_1',
            externalId: 'ext_sub_1',
          },
        },
      };

      const evento = interpretarEvento(payload);
      expect(evento.tipo).toBe('assinatura_cancelada');
      expect(evento.idEvento).toBe('log_canc123');
      expect(evento.assinaturaId).toBe('subs_123');
      expect(evento.canceladaPor).toBe('max_payment_retries_exceeded');
      expect(evento.cobrancaId).toBe('char_last_1');
      expect(evento.externoId).toBe('ext_sub_1');
    });

    it('deve interpretar evento subscription.cancelled manual', () => {
      const payload = {
        id: 'log_canc_manual',
        event: 'subscription.cancelled',
        data: {
          subscription: {
            id: 'subs_999',
            amount: 19900,
            cancelledDueTo: null,
            cancelPolicy: 'NOW',
          },
        },
      };

      const evento = interpretarEvento(payload);
      expect(evento.tipo).toBe('assinatura_cancelada');
      expect(evento.canceladaPor).toBeUndefined();
      expect(evento.motivo).toBe('NOW');
    });

    it('deve interpretar evento subscription.plan_changed como assinatura_plano_alterado', () => {
      const payload = {
        id: 'log_plan_chg',
        event: 'subscription.plan_changed',
        data: {
          subscriptionId: 'subs_123',
          newAmount: 49900,
          status: 'PENDING',
        },
      };

      const evento = interpretarEvento(payload);
      expect(evento.tipo).toBe('assinatura_plano_alterado');
      expect(evento.assinaturaId).toBe('subs_123');
      expect(evento.valorCentavos).toBe(49900);
    });

    it('deve interpretar evento transparent.completed como pix_pago', () => {
      const payload = {
        id: 'log_pix_ok',
        event: 'transparent.completed',
        data: {
          transparent: {
            id: 'pix_char_abc123',
            externalId: 'pack_10_loja1',
            amount: 8910,
          },
        },
      };

      const evento = interpretarEvento(payload);
      expect(evento.tipo).toBe('pix_pago');
      expect(evento.cobrancaId).toBe('pix_char_abc123');
      expect(evento.externoId).toBe('pack_10_loja1');
      expect(evento.valorCentavos).toBe(8910);
    });

    it('deve interpretar evento transparent.refunded como pix_reembolsado', () => {
      const payload = {
        id: 'log_pix_ref',
        event: 'transparent.refunded',
        data: {
          transparent: {
            id: 'pix_char_abc123',
            externalId: 'pack_5_loja1',
            amount: 4703,
          },
          reason: 'Devolucao solicitada',
        },
      };

      const evento = interpretarEvento(payload);
      expect(evento.tipo).toBe('pix_reembolsado');
      expect(evento.cobrancaId).toBe('pix_char_abc123');
      expect(evento.externoId).toBe('pack_5_loja1');
      expect(evento.valorCentavos).toBe(4703);
      expect(evento.motivo).toBe('Devolucao solicitada');
    });

    it('deve interpretar evento checkout.refunded como pagamento_reembolsado', () => {
      const payload = {
        id: 'log_check_ref',
        event: 'checkout.refunded',
        data: {
          checkout: {
            id: 'bill_123',
            externalId: 'ext_bill_123',
            amount: 19900,
          },
          reason: 'Solicitacao do cliente',
        },
      };

      const evento = interpretarEvento(payload);
      expect(evento.tipo).toBe('pagamento_reembolsado');
      expect(evento.cobrancaId).toBe('bill_123');
      expect(evento.externoId).toBe('ext_bill_123');
      expect(evento.valorCentavos).toBe(19900);
      expect(evento.motivo).toBe('Solicitacao do cliente');
    });

    it('deve retornar tipo ignorado para eventos desconhecidos ou nao tratados', () => {
      const payloadDesconhecido = {
        id: 'log_unknown',
        event: 'payout.completed',
        data: {},
      };

      const evento = interpretarEvento(payloadDesconhecido);
      expect(evento.tipo).toBe('ignorado');
      expect(evento.idEvento).toBe('log_unknown');

      expect(interpretarEvento(null).tipo).toBe('ignorado');
      expect(interpretarEvento({}).tipo).toBe('ignorado');
    });
  });

  describe('GatewayAbacatePay: chamadas HTTP, validacao e seguranca', () => {
    it('deve recusar chave de producao abc_prod_ quando permitirProducao for falso', () => {
      expect(() => {
        new GatewayAbacatePay({
          apiKey: 'abc_prod_segredo1234567890',
          permitirProducao: false,
        });
      }).toThrowError(ErroGateway);

      try {
        new GatewayAbacatePay({
          apiKey: 'abc_prod_segredo1234567890',
          permitirProducao: false,
        });
      } catch (err: any) {
        expect(err.codigo).toBe('CHAVE_PRODUCAO_NAO_PERMITIDA');
      }
    });

    it('deve aceitar chave de producao abc_prod_ quando permitirProducao for explicitamente true', () => {
      expect(() => {
        new GatewayAbacatePay({
          apiKey: 'abc_prod_segredo1234567890',
          permitirProducao: true,
        });
      }).not.toThrow();
    });

    it('deve recusar inicializacao com chave ausente ao fazer requisicao', async () => {
      const gw = new GatewayAbacatePay({ apiKey: '' });
      await expect(
        gw.garantirCliente({ nome: 'Teste', email: 'teste@exemplo.com' })
      ).rejects.toThrowError(ErroGateway);
    });

    it('deve executar garantirCliente com URL, metodo, headers e corpo corretos', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ data: { id: 'cust_abc_999' } }),
      });

      const gw = new GatewayAbacatePay({
        apiKey: 'abc_dev_chave_valida_123',
        baseUrl: 'https://api.abacatepay.com/v2',
        fetchFn: mockFetch as any,
      });

      const resultado = await gw.garantirCliente({
        nome: 'Otica Central',
        email: 'contato@oticacentral.com',
        cpfCnpj: '12.345.678/0001-90',
        celular: '11999998888',
        externoId: 'loja_uuid_1',
      });

      expect(resultado.clienteId).toBe('cust_abc_999');
      expect(mockFetch).toHaveBeenCalledTimes(1);

      const [url, opcoes] = mockFetch.mock.calls[0];
      expect(url).toBe('https://api.abacatepay.com/v2/customers/create');
      expect(opcoes.method).toBe('POST');
      expect(opcoes.headers.Authorization).toBe('Bearer abc_dev_chave_valida_123');
      expect(opcoes.headers['Content-Type']).toBe('application/json');

      const bodyEnviado = JSON.parse(opcoes.body);
      expect(bodyEnviado).toEqual({
        name: 'Otica Central',
        email: 'contato@oticacentral.com',
        taxId: '12.345.678/0001-90',
        cellphone: '11999998888',
        metadata: { externoId: 'loja_uuid_1' },
      });
    });

    it('deve executar garantirProdutosDosPlanos com cache em memoria apos a primeira busca', async () => {
      const mockFetch = vi.fn().mockImplementation(async (url: string) => {
        if (url.includes('/products/list')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              data: [
                { id: 'prod_existente_essencial', externalId: 'plano_essencial_mensal' },
                { id: 'prod_existente_profissional', externalId: 'plano_profissional_mensal' },
                { id: 'prod_existente_rede', externalId: 'plano_rede_mensal' },
                { id: 'prod_existente_ilimitado', externalId: 'plano_ilimitado_mensal' },
              ],
            }),
          };
        }
        return { ok: false, status: 404 };
      });

      const gw = new GatewayAbacatePay({
        apiKey: 'abc_dev_chave_valida_123',
        fetchFn: mockFetch as any,
      });

      const res1 = await gw.garantirProdutosDosPlanos();
      expect(res1.essencial.produtoId).toBe('prod_existente_essencial');
      expect(res1.profissional.produtoId).toBe('prod_existente_profissional');
      expect(res1.rede.produtoId).toBe('prod_existente_rede');
      expect(res1.ilimitado.produtoId).toBe('prod_existente_ilimitado');
      expect(mockFetch).toHaveBeenCalledTimes(1);

      // Segunda chamada deve vir do cache em memoria sem chamadas fetch adicionais
      const res2 = await gw.garantirProdutosDosPlanos();
      expect(res2).toEqual(res1);
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('deve criar produtos faltantes em garantirProdutosDosPlanos', async () => {
      const mockFetch = vi.fn().mockImplementation(async (url: string, opts: any) => {
        if (url.includes('/products/list')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ data: [] }),
          };
        }
        if (url.includes('/products/create')) {
          const body = JSON.parse(opts.body);
          return {
            ok: true,
            status: 200,
            json: async () => ({ data: { id: `prod_criado_${body.externalId}` } }),
          };
        }
        return { ok: false, status: 404 };
      });

      const gw = new GatewayAbacatePay({
        apiKey: 'abc_dev_chave_valida_123',
        fetchFn: mockFetch as any,
      });

      const produtos = await gw.garantirProdutosDosPlanos();
      expect(produtos.essencial.produtoId).toBe('prod_criado_plano_essencial_mensal');
      expect(produtos.profissional.produtoId).toBe('prod_criado_plano_profissional_mensal');
      expect(produtos.rede.produtoId).toBe('prod_criado_plano_rede_mensal');
      expect(produtos.ilimitado.produtoId).toBe('prod_criado_plano_ilimitado_mensal');
      // 1 chamada de lista + 4 chamadas de criacao
      expect(mockFetch).toHaveBeenCalledTimes(5);
    });

    it('deve executar criarAssinaturaCartao com retryPolicy maxRetry 3 e retryEvery 1', async () => {
      const mockFetch = vi.fn().mockImplementation(async (url: string) => {
        if (url.includes('/products/list')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              data: [
                { id: 'prod_essencial_123', externalId: 'plano_essencial_mensal' },
                { id: 'prod_profissional_123', externalId: 'plano_profissional_mensal' },
                { id: 'prod_rede_123', externalId: 'plano_rede_mensal' },
                { id: 'prod_ilimitado_123', externalId: 'plano_ilimitado_mensal' },
              ],
            }),
          };
        }
        if (url.includes('/subscriptions/create')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              data: {
                id: 'bill_checkout_123',
                url: 'https://app.abacatepay.com/pay/bill_checkout_123',
              },
            }),
          };
        }
        return { ok: false, status: 404 };
      });

      const gw = new GatewayAbacatePay({
        apiKey: 'abc_dev_chave_valida_123',
        fetchFn: mockFetch as any,
      });

      const resultado = await gw.criarAssinaturaCartao({
        clienteId: 'cust_123',
        planoId: 'essencial',
        retornoUrl: 'http://app.localhost:3000/painel',
        concluidoUrl: 'http://app.localhost:3000/painel/sucesso',
        externoId: 'sub_loja_1',
      });

      expect(resultado.assinaturaId).toBe('bill_checkout_123');
      expect(resultado.checkoutUrl).toBe('https://app.abacatepay.com/pay/bill_checkout_123');

      const chamadaSubscription = mockFetch.mock.calls.find((call) =>
        call[0].includes('/subscriptions/create')
      );
      expect(chamadaSubscription).toBeDefined();
      const body = JSON.parse(chamadaSubscription![1].body);
      expect(body.retryPolicy).toEqual({ maxRetry: 3, retryEvery: 1 });
      expect(body.methods).toEqual(['CARD']);
      expect(body.customerId).toBe('cust_123');
      expect(body.externalId).toBe('sub_loja_1');
    });

    it('deve executar cancelarAssinatura e trocarPlanoAssinatura', async () => {
      const mockFetch = vi.fn().mockImplementation(async (url: string) => {
        if (url.includes('/products/list')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              data: [{ id: 'prod_rede_123', externalId: 'plano_rede_mensal' }],
            }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ data: { id: 'ok' } }),
        };
      });

      const gw = new GatewayAbacatePay({
        apiKey: 'abc_dev_chave_valida_123',
        fetchFn: mockFetch as any,
      });

      await gw.cancelarAssinatura('subs_abc123');
      expect(mockFetch).toHaveBeenCalledWith(
        'https://api.abacatepay.com/v2/subscriptions/cancel',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ id: 'subs_abc123' }),
        })
      );

      await gw.trocarPlanoAssinatura('subs_abc123', 'rede');
      expect(mockFetch).toHaveBeenCalledWith(
        'https://api.abacatepay.com/v2/subscriptions/change-plan',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ id: 'subs_abc123', productId: 'prod_rede_123', quantity: 1 }),
        })
      );
    });

    it('deve executar criarCobrancaPix retornando dados normalizados', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          data: {
            id: 'pix_char_999',
            brCode: '00020160014BR.GOV.BCB.PIX...',
            brCodeBase64: 'data:image/png;base64,abc==',
            expiresAt: '2026-10-25T12:00:00.000Z',
          },
        }),
      });

      const gw = new GatewayAbacatePay({
        apiKey: 'abc_dev_chave_valida_123',
        fetchFn: mockFetch as any,
      });

      const resultado = await gw.criarCobrancaPix({
        valorCentavos: 19900,
        expiraEmSegundos: 259200,
        descricao: 'Mensalidade Provotica',
        externoId: 'cob_loja_1',
      });

      expect(resultado.cobrancaId).toBe('pix_char_999');
      expect(resultado.brCode).toContain('BR.GOV.BCB.PIX');
      expect(resultado.brCodeImagemBase64).toBe('data:image/png;base64,abc==');
      expect(resultado.expiraEm).toEqual(new Date('2026-10-25T12:00:00.000Z'));
    });

    it('deve executar simularPagamentoPix e consultarCobranca', async () => {
      const mockFetch = vi.fn().mockImplementation(async (url: string) => {
        if (url.includes('/simulate-payment')) {
          return { ok: true, status: 200, json: async () => ({ success: true }) };
        }
        if (url.includes('/transparents/check')) {
          return { ok: true, status: 200, json: async () => ({ data: { status: 'PAID' } }) };
        }
        if (url.includes('/checkouts/get')) {
          return { ok: true, status: 200, json: async () => ({ data: { status: 'PAID' } }) };
        }
        return { ok: false, status: 404 };
      });

      const gw = new GatewayAbacatePay({
        apiKey: 'abc_dev_chave_valida_123',
        fetchFn: mockFetch as any,
      });

      await gw.simularPagamentoPix('pix_char_123');
      expect(mockFetch).toHaveBeenCalledWith(
        'https://api.abacatepay.com/v2/transparents/simulate-payment?id=pix_char_123',
        expect.anything()
      );

      const statusPix = await gw.consultarCobranca('pix_char_123');
      expect(statusPix.status).toBe('PAID');

      const statusBill = await gw.consultarCobranca('bill_123');
      expect(statusBill.status).toBe('PAID');
    });

    it('deve converter erro HTTP em ErroGateway com status e codigo corretos', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 422,
        json: async () => ({ error: 'Product must have a billing cycle' }),
      });

      const gw = new GatewayAbacatePay({
        apiKey: 'abc_dev_chave_valida_123',
        fetchFn: mockFetch as any,
      });

      try {
        await gw.cancelarAssinatura('subs_inexistente');
        expect.unreachable();
      } catch (err: any) {
        expect(err).toBeInstanceOf(ErroGateway);
        expect(err.codigo).toBe('HTTP_422');
        expect(err.httpStatus).toBe(422);
        expect(err.message).toBe('Product must have a billing cycle');
      }
    });

    it('nunca deve expor a chave de API em mensagens de erro nem logs', async () => {
      const chaveSecreta = 'abc_dev_SUPER_SECRETO_987654321';
      const spyConsoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      const spyConsoleLog = vi.spyOn(console, 'log').mockImplementation(() => {});

      const mockFetch = vi.fn().mockRejectedValue(
        new Error(`Falha de conexao com a chave ${chaveSecreta}`)
      );

      const gw = new GatewayAbacatePay({
        apiKey: chaveSecreta,
        fetchFn: mockFetch as any,
      });

      try {
        await gw.garantirCliente({ nome: 'Teste', email: 'teste@exemplo.com' });
      } catch (err: any) {
        expect(err.message).not.toContain(chaveSecreta);
        expect(err.message).toContain('[CHAVE_REDUZIDA]');
      }

      for (const call of spyConsoleError.mock.calls) {
        expect(JSON.stringify(call)).not.toContain(chaveSecreta);
      }
      for (const call of spyConsoleLog.mock.calls) {
        expect(JSON.stringify(call)).not.toContain(chaveSecreta);
      }

      spyConsoleError.mockRestore();
      spyConsoleLog.mockRestore();
    });
  });

  describe('GatewaySimulado: operacoes determinísticas em memoria', () => {
    it('deve manter idempotencia por externoId para assinaturas e cobrancas', async () => {
      const dataFixa = new Date('2026-10-19T10:00:00.000Z');
      const gw = new GatewaySimulado({
        relogio: () => dataFixa,
        segredoWebhook: 'segredo_sim_1',
      });

      // Idempotencia em garantirCliente
      const c1 = await gw.garantirCliente({
        nome: 'Otica Central',
        email: 'central@otica.com',
        externoId: 'loja_1',
      });
      const c2 = await gw.garantirCliente({
        nome: 'Otica Central Outro Nome',
        email: 'central@otica.com',
        externoId: 'loja_1',
      });
      expect(c1.clienteId).toBe(c2.clienteId);

      // Idempotencia em criarAssinaturaCartao
      const a1 = await gw.criarAssinaturaCartao({
        clienteId: c1.clienteId,
        planoId: 'profissional',
        retornoUrl: 'http://localhost/retorno',
        concluidoUrl: 'http://localhost/ok',
        externoId: 'ext_assinatura_1',
      });
      const a2 = await gw.criarAssinaturaCartao({
        clienteId: c1.clienteId,
        planoId: 'profissional',
        retornoUrl: 'http://localhost/retorno',
        concluidoUrl: 'http://localhost/ok',
        externoId: 'ext_assinatura_1',
      });
      expect(a1.assinaturaId).toBe(a2.assinaturaId);
      expect(a1.checkoutUrl).toBe(a2.checkoutUrl);

      // Idempotencia em criarCobrancaPix
      const p1 = await gw.criarCobrancaPix({
        valorCentavos: 8910,
        expiraEmSegundos: 3600,
        descricao: 'Pack 10 creditos',
        externoId: 'pack_cobranca_1',
      });
      const p2 = await gw.criarCobrancaPix({
        valorCentavos: 8910,
        expiraEmSegundos: 3600,
        descricao: 'Pack 10 creditos',
        externoId: 'pack_cobranca_1',
      });
      expect(p1.cobrancaId).toBe(p2.cobrancaId);
      expect(p1.brCode).toBe(p2.brCode);
    });

    it('deve emitir eventos assinados validaveis por verificarWebhook', () => {
      const gw = new GatewaySimulado({
        segredoWebhook: 'segredo_teste_42',
      });

      const eventoAssinado = gw.emitirEvento('pix_pago', {
        cobrancaId: 'pix_char_sim_123',
        valorCentavos: 19900,
        externoId: 'pedido_sim_1',
      });

      const verificacao = verificarWebhook({
        corpoCru: eventoAssinado.corpoCru,
        headers: eventoAssinado.headers,
        query: eventoAssinado.query,
        segredo: 'segredo_teste_42',
      });

      expect(verificacao.ok).toBe(true);

      const interpretado = interpretarEvento(JSON.parse(eventoAssinado.corpoCru));
      expect(interpretado.tipo).toBe('pix_pago');
      expect(interpretado.cobrancaId).toBe('pix_char_sim_123');
      expect(interpretado.valorCentavos).toBe(19900);
      expect(interpretado.externoId).toBe('pedido_sim_1');
    });

    it('deve simular falha de cartao emitindo evento com max_payment_retries_exceeded', async () => {
      const gw = new GatewaySimulado();
      const sub = await gw.criarAssinaturaCartao({
        clienteId: 'cust_1',
        planoId: 'essencial',
        retornoUrl: 'http://localhost/r',
        concluidoUrl: 'http://localhost/c',
        externoId: 'ext_sub_falha',
      });

      const eventoAssinado = gw.simularFalhaDeCartao(sub.assinaturaId);
      const interpretado = interpretarEvento(JSON.parse(eventoAssinado.corpoCru));

      expect(interpretado.tipo).toBe('assinatura_cancelada');
      expect(interpretado.canceladaPor).toBe('max_payment_retries_exceeded');
      expect(interpretado.assinaturaId).toBe(sub.assinaturaId);
    });

    it('deve simular renovacao emitindo evento de assinatura_renovada', async () => {
      const gw = new GatewaySimulado();
      const sub = await gw.criarAssinaturaCartao({
        clienteId: 'cust_1',
        planoId: 'profissional',
        retornoUrl: 'http://localhost/r',
        concluidoUrl: 'http://localhost/c',
      });

      const eventoAssinado = gw.simularRenovacao(sub.assinaturaId);
      const interpretado = interpretarEvento(JSON.parse(eventoAssinado.corpoCru));

      expect(interpretado.tipo).toBe('assinatura_renovada');
      expect(interpretado.assinaturaId).toBe(sub.assinaturaId);
      expect(interpretado.valorCentavos).toBe(29900);
    });

    it('deve simular pagamento de cobranca Pix e refletir em consultarCobranca', async () => {
      const gw = new GatewaySimulado();
      const pix = await gw.criarCobrancaPix({
        valorCentavos: 4703,
        expiraEmSegundos: 3600,
        descricao: 'Pack 5 creditos',
      });

      const antes = await gw.consultarCobranca(pix.cobrancaId);
      expect(antes.status).toBe('PENDING');

      await gw.simularPagamentoPix(pix.cobrancaId);

      const depois = await gw.consultarCobranca(pix.cobrancaId);
      expect(depois.status).toBe('PAID');
    });
  });
});
