// Persistencia do onboarding guiado por Loja (sob RLS withLoja)
import { withLoja } from "./connection";
import { ErroLoja, tratarErroPostgres } from "./lojas";

export interface EstadoOnboardingDb {
  passoAtual: 1 | 2 | 3 | 4;
  concluidos: Array<"email" | "endereco" | "aparencia" | "publicar">;
  publicadaEm: string | null;
  adiadoEm: string | null;
}

const ESTADO_PADRAO: EstadoOnboardingDb = {
  passoAtual: 1,
  concluidos: [],
  publicadaEm: null,
  adiadoEm: null,
};

function normalizarDoBanco(bruto: unknown, concluidoEm: Date | string | null): EstadoOnboardingDb {
  const obj =
    bruto && typeof bruto === "object" ? (bruto as Record<string, unknown>) : {};
  const passoBruto = Number(obj.passoAtual);
  const passoAtual =
    passoBruto === 1 || passoBruto === 2 || passoBruto === 3 || passoBruto === 4
      ? passoBruto
      : 1;

  const validas = new Set(["email", "endereco", "aparencia", "publicar"]);
  const concluidos = Array.isArray(obj.concluidos)
    ? Array.from(
        new Set(
          obj.concluidos.filter(
            (v): v is "email" | "endereco" | "aparencia" | "publicar" =>
              typeof v === "string" && validas.has(v),
          ),
        ),
      )
    : [];

  const publicadaEm =
    typeof obj.publicadaEm === "string" && obj.publicadaEm.trim().length > 0
      ? obj.publicadaEm
      : concluidoEm
        ? new Date(concluidoEm).toISOString()
        : null;

  const adiadoEm =
    typeof obj.adiadoEm === "string" && obj.adiadoEm.trim().length > 0
      ? obj.adiadoEm
      : null;

  return {
    passoAtual,
    concluidos,
    publicadaEm,
    adiadoEm,
  };
}

/**
 * Le o estado de onboarding persistido para a Loja ativa.
 */
export async function obterOnboarding(lojaId: string): Promise<EstadoOnboardingDb> {
  return withLoja(lojaId, async (sql) => {
    try {
      const rows = await sql<
        {
          onboarding_estado: unknown;
          onboarding_concluido_em: Date | string | null;
        }[]
      >`
        SELECT onboarding_estado, onboarding_concluido_em
        FROM configuracoes_loja
        WHERE loja_id = ${lojaId}
      `;

      if (rows.length === 0) {
        return { ...ESTADO_PADRAO, concluidos: [] };
      }

      return normalizarDoBanco(
        rows[0].onboarding_estado,
        rows[0].onboarding_concluido_em,
      );
    } catch (err) {
      // Se a coluna ainda nao foi migrada num banco antigo, retorna estado padrao sem quebrar.
      if (err && typeof err === "object" && "code" in err && (err as { code?: unknown }).code === "42703") {
        return { ...ESTADO_PADRAO, concluidos: [] };
      }
      tratarErroPostgres(err);
    }
  });
}

/**
 * Persiste o estado de onboarding da Loja ativa (upsert protegido por RLS).
 */
export async function salvarOnboarding(
  lojaId: string,
  estado: EstadoOnboardingDb,
): Promise<EstadoOnboardingDb> {
  return withLoja(lojaId, async (sql) => {
    try {
      const payload = JSON.stringify(estado);
      const concluidoEm = estado.publicadaEm ? new Date(estado.publicadaEm) : null;

      await sql`
        INSERT INTO configuracoes_loja (
          loja_id,
          onboarding_estado,
          onboarding_concluido_em
        ) VALUES (
          ${lojaId},
          ${payload}::jsonb,
          ${concluidoEm}
        )
        ON CONFLICT (loja_id) DO UPDATE SET
          onboarding_estado = EXCLUDED.onboarding_estado,
          onboarding_concluido_em = COALESCE(EXCLUDED.onboarding_concluido_em, configuracoes_loja.onboarding_concluido_em)
      `;

      return estado;
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

/**
 * Atualiza o WhatsApp da Loja ativa (sob RLS withLoja).
 */
export async function atualizarWhatsappLoja(
  lojaId: string,
  whatsapp: string,
): Promise<string> {
  const digitos = whatsapp.replace(/\D/g, "");
  if (!/^[0-9]{10,13}$/.test(digitos)) {
    throw new ErroLoja("whatsapp_invalido", "WhatsApp inválido");
  }

  return withLoja(lojaId, async (sql) => {
    try {
      const rows = await sql<{ whatsapp: string }[]>`
        UPDATE lojas
        SET whatsapp = ${digitos}
        WHERE id = ${lojaId}
        RETURNING whatsapp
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
