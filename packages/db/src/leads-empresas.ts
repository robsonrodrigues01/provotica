import { randomUUID } from 'node:crypto';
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
}

export interface LeadEmpresaRegistrado {
  id: string;
  criadoEm: string;
}

export async function registrarLeadEmpresa(
  dados: NovoLeadEmpresa,
): Promise<LeadEmpresaRegistrado> {
  // id e data gerados aqui: o papel do app nao tem SELECT, entao nao ha RETURNING.
  const lead = { id: randomUUID(), criadoEm: new Date() };
  return reintentarConexao(async () => {
    const sql = process.env.DATABASE_URL_APP ? getSqlApp() : getSqlOwner();
    await sql`
      INSERT INTO leads_empresas (
        id, criado_em, nome, email, empresa, cargo,
        volume_skus, numero_lojas, plataforma, objetivo, consentimento
      )
      VALUES (
        ${lead.id}, ${lead.criadoEm}, ${dados.nome}, ${dados.email}, ${dados.empresa}, ${dados.cargo},
        ${dados.volumeSkus}, ${dados.numeroLojas}, ${dados.plataforma}, ${dados.objetivo}, ${dados.consentimento}
      )
      ON CONFLICT DO NOTHING
    `;
    return { id: lead.id, criadoEm: lead.criadoEm.toISOString() };
  });
}
