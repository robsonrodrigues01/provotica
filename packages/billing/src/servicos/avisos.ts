// packages/billing/src/servicos/avisos.ts
// Servico de notificacoes e emails com idempotencia por registrarAviso

import type { RepositorioBilling } from "./deps";

export interface EnviarEmailParams {
  lojaId: string;
  para?: string;
  assunto: string;
  texto: string;
  tipo: string;
  referencia: string;
}

export interface NotificadorBilling {
  enviarEmail(dados: EnviarEmailParams): Promise<boolean>;
}

export function criarNotificadorPadrao(
  repo: RepositorioBilling,
  env?: Record<string, string | undefined>
): NotificadorBilling {
  const ambiente = env ?? (typeof process !== "undefined" ? process.env : {});
  const resendApiKey = ambiente.RESEND_API_KEY;
  const emailFrom = ambiente.EMAIL_FROM || "Provotica <notificacoes@provotica.com.br>";

  return {
    async enviarEmail(dados: EnviarEmailParams): Promise<boolean> {
      const { lojaId, assunto, texto, tipo, referencia } = dados;

      // Idempotencia: verifica se o aviso ja foi registrado para este tipo e referencia
      const novo = await repo.registrarAviso(lojaId, tipo, referencia);
      if (!novo) {
        return false;
      }

      // Obtem destinatario se nao informado
      let destinatario = dados.para;
      if (!destinatario && typeof repo.obterEmailDonoLoja === "function") {
        destinatario = (await repo.obterEmailDonoLoja(lojaId)) ?? undefined;
      }
      if (!destinatario) {
        destinatario = "financeiro@provotica.com.br";
      }

      let enviadoViaResend = false;

      if (resendApiKey) {
        try {
          const res = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${resendApiKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from: emailFrom,
              to: destinatario,
              subject: assunto,
              text: texto,
            }),
          });
          if (res.ok) {
            enviadoViaResend = true;
          }
        } catch {
          // Fallback para gravacao em tabela
        }
      }

      // Grava na tabela emails_saida para auditoria
      await repo.gravarEmailSaida({
        lojaId,
        para: destinatario,
        assunto,
        corpo: texto,
        driver: enviadoViaResend ? "resend" : "banco",
      });

      // Log seguro sem expor dados pessoais nem segredos
      if (!enviadoViaResend) {
        console.log(`[billing:email] aviso registrado para loja ${lojaId}: ${tipo} (${referencia})`);
      }

      return true;
    },
  };
}
