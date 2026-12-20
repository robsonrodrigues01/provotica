// Persistencia do onboarding guiado por Loja (sob RLS withLoja)
import { withLoja } from "./connection";
import { ErroLoja, tratarErroPostgres } from "./lojas";

/** Estado bruto salvo para a Loja; quem chama normaliza (normalizarEstadoOnboarding). */
export async function obterOnboarding(lojaId: string): Promise<unknown> {
  return withLoja(lojaId, async (sql) => {
    try {
      const rows = await sql<{ onboarding_estado: unknown }[]>`
        SELECT onboarding_estado FROM configuracoes_loja WHERE loja_id = ${lojaId}
      `;
      return rows[0]?.onboarding_estado ?? null;
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

export async function salvarOnboarding(lojaId: string, estado: object): Promise<void> {
  await withLoja(lojaId, async (sql) => {
    try {
      await sql`
        INSERT INTO configuracoes_loja (loja_id, onboarding_estado)
        VALUES (${lojaId}, ${sql.json(estado as never)})
        ON CONFLICT (loja_id) DO UPDATE SET onboarding_estado = EXCLUDED.onboarding_estado
      `;
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

/** Atualiza o WhatsApp da Loja ativa. */
export async function atualizarWhatsappLoja(lojaId: string, whatsapp: string): Promise<string> {
  const digitos = whatsapp.replace(/\D/g, "");
  if (!/^[0-9]{10,13}$/.test(digitos)) {
    throw new ErroLoja("whatsapp_invalido", "WhatsApp inválido");
  }

  return withLoja(lojaId, async (sql) => {
    try {
      const rows = await sql<{ whatsapp: string }[]>`
        UPDATE lojas SET whatsapp = ${digitos} WHERE id = ${lojaId} RETURNING whatsapp
      `;
      if (rows.length === 0) {
        throw new ErroLoja("sem_permissao", "Loja não encontrada");
      }
      return rows[0].whatsapp;
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}
