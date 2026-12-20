import { getSqlApp, getSqlOwner, reintentarConexao } from './connection';

export interface NovoLeadEmpresa {
  nome: string;
  email: string;
  empresa: string;
  cargo: string;
  volumeSkus: string;
  numeroLojas: string;
  plataforma: string;
  objetivo: string;
  consentimento: true;
  origemIp?: string | null;
}

export interface LeadEmpresaRegistrado {
  id: string;
  criadoEm: string;
}

export async function registrarLeadEmpresa(
  dados: NovoLeadEmpresa,
): Promise<LeadEmpresaRegistrado> {
  return reintentarConexao(async () => {
    const sql = process.env.DATABASE_URL_APP ? getSqlApp() : getSqlOwner();
    const [linha] = await sql`
      INSERT INTO leads_empresas (
        nome,
        email,
        empresa,
        cargo,
        volume_skus,
        numero_lojas,
        plataforma,
        objetivo,
        consentimento,
        origem_ip
      )
      VALUES (
        ${dados.nome},
        ${dados.email},
        ${dados.empresa},
        ${dados.cargo},
        ${dados.volumeSkus},
        ${dados.numeroLojas},
        ${dados.plataforma},
        ${dados.objetivo},
        ${dados.consentimento},
        ${dados.origemIp ?? null}
      )
      RETURNING id, criado_em
    `;

    return {
      id: String(linha.id),
      criadoEm:
        linha.criado_em instanceof Date
          ? linha.criado_em.toISOString()
          : String(linha.criado_em),
    };
  });
}
