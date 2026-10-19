import { describe, it, expect } from "vitest";
import {
  pixChegou,
  pagamentoConfirmado,
  atrasoAviso,
  lojaForaDoAr,
  cancelamentoAgendado,
  creditosEntregues,
  mensagensAviso,
} from "../src/mensagens";

describe("Mensagens e Notificações (@provotica/billing)", () => {
  // Regex para detectar emojis pictograficos
  const regexEmoji = /\p{Extended_Pictographic}/u;
  // Regex para travessao (em-dash, en-dash)
  const regexTravessao = /[—–]/;

  function verificarRegrasTexto(resultado: { assunto: string; texto: string }) {
    expect(resultado.assunto).toBeDefined();
    expect(resultado.texto).toBeDefined();
    expect(resultado.assunto.length).toBeGreaterThan(0);
    expect(resultado.texto.length).toBeGreaterThan(0);

    // Sem travessao
    expect(resultado.assunto).not.toMatch(regexTravessao);
    expect(resultado.texto).not.toMatch(regexTravessao);

    // Sem emoji
    expect(resultado.assunto).not.toMatch(regexEmoji);
    expect(resultado.texto).not.toMatch(regexEmoji);
  }

  it("deve gerar mensagem correta para pixChegou", () => {
    const msg = pixChegou({
      plano: "Profissional",
      valor: 29900,
      vencimento: "20/05/2026",
      linkPagamento: "https://app.provotica.com.br/cobranca/123",
    });
    verificarRegrasTexto(msg);
    expect(msg.assunto).toBe("Sua cobrança Pix chegou");
    expect(msg.texto).toContain("Profissional");
    expect(msg.texto).toContain("R$ 299,00");
    expect(msg.texto).toContain("20/05/2026");
    expect(msg.texto).toContain("https://app.provotica.com.br/cobranca/123");
  });

  it("deve gerar mensagem correta para pixChegou com valor em string e sem link", () => {
    const msg = pixChegou({
      plano: "Essencial",
      valor: "R$ 199,00",
      vencimento: "15/06/2026",
    });
    verificarRegrasTexto(msg);
    expect(msg.texto).toContain("Essencial");
    expect(msg.texto).toContain("R$ 199,00");
  });

  it("deve gerar mensagem correta para pagamentoConfirmado", () => {
    const msg1 = pagamentoConfirmado();
    verificarRegrasTexto(msg1);
    expect(msg1.assunto).toBe("Pagamento confirmado");
    expect(msg1.texto).toContain("confirmado com sucesso");

    const msg2 = pagamentoConfirmado({ plano: "Rede" });
    verificarRegrasTexto(msg2);
    expect(msg2.texto).toContain("Rede");
  });

  it("deve gerar mensagem correta para atrasoAviso", () => {
    const msg = atrasoAviso({
      foraDoArEm: "15/05/2026 às 00:00",
    });
    verificarRegrasTexto(msg);
    expect(msg.assunto).toBe("Aviso de pagamento em atraso");
    expect(msg.texto).toContain("15/05/2026 às 00:00");
    expect(msg.texto).toContain("painel foi bloqueado");
    expect(msg.texto).toContain("catálogo público permanece no ar");
  });

  it("deve gerar mensagem correta para lojaForaDoAr", () => {
    const msg = lojaForaDoAr();
    verificarRegrasTexto(msg);
    expect(msg.assunto).toBe("Sua loja está temporariamente fora do ar");
    expect(msg.texto).toContain("prazo para regularização do pagamento expirou");
  });

  it("deve gerar mensagem correta para cancelamentoAgendado", () => {
    const msg = cancelamentoAgendado({
      fim: "30/06/2026",
    });
    verificarRegrasTexto(msg);
    expect(msg.assunto).toBe("Cancelamento de assinatura agendado");
    expect(msg.texto).toContain("30/06/2026");
    expect(msg.texto).toContain("fim do ciclo atual");
  });

  it("deve gerar mensagem correta para creditosEntregues", () => {
    const msg1 = creditosEntregues();
    verificarRegrasTexto(msg1);
    expect(msg1.assunto).toBe("Créditos de 3D disponíveis");
    expect(msg1.texto).toContain("geração de modelos 3D");

    const msg2 = creditosEntregues({ quantidade: 20 });
    verificarRegrasTexto(msg2);
    expect(msg2.texto).toContain("Foram adicionados 20 créditos à sua conta.");
  });

  it("deve disponibilizar todas as funcoes atraves do objeto mensagensAviso", () => {
    expect(mensagensAviso.pixChegou).toBe(pixChegou);
    expect(mensagensAviso.pagamentoConfirmado).toBe(pagamentoConfirmado);
    expect(mensagensAviso.atrasoAviso).toBe(atrasoAviso);
    expect(mensagensAviso.lojaForaDoAr).toBe(lojaForaDoAr);
    expect(mensagensAviso.cancelamentoAgendado).toBe(cancelamentoAgendado);
    expect(mensagensAviso.creditosEntregues).toBe(creditosEntregues);
  });
});
