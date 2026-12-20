import React from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { exigirSessao } from '@/lib/sessao';
import { resolverLojaAtivaDoUsuario } from '@/lib/loja-da-sessao';
import { gerar3dHabilitado } from '@/lib/gerar-3d';
import { obterDependenciasBilling, ehModoTeste } from '@/lib/billing';
import { LISTA_PACKS_CREDITOS, lotesDeCreditos } from '@provotica/billing';
import { ComprarPacote } from './comprar-pacote';
import './creditos.css';

export const metadata: Metadata = { title: 'Créditos de 3D' };
export const dynamic = 'force-dynamic';

const DESCRICAO: Record<string, string> = {
  boas_vindas: 'Boas-vindas',
  compra_pack: 'Compra de pacote',
  consumo: 'Geração de 3D',
  devolucao: 'Devolução por falha na geração',
  expiracao: 'Créditos vencidos',
};

function reais(centavos: number): string {
  return (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function data(d: Date | string | null | undefined): string {
  if (!d) return '—';
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' }).format(d instanceof Date ? d : new Date(d));
}

function diasAte(d: Date | string | null | undefined, agora: Date): number | null {
  if (!d) return null;
  const alvo = (d instanceof Date ? d : new Date(d)).getTime();
  return Math.ceil((alvo - agora.getTime()) / 86400000);
}

// Os lotes dependem de todos os movimentos; o extrato vem em paginas de ate 100.
async function movimentosCompletos(repo: ReturnType<typeof obterDependenciasBilling>['repo'], lojaId: string) {
  const todos: Awaited<ReturnType<typeof repo.extratoDaLoja>> = [];
  for (;;) {
    const antesDeId = todos[todos.length - 1]?.id;
    const pagina = await repo.extratoDaLoja(lojaId, { limite: 100, ...(antesDeId ? { antesDeId } : {}) });
    todos.push(...pagina);
    if (pagina.length < 100) return todos;
  }
}

export default async function CreditosPage() {
  if (!gerar3dHabilitado()) redirect('/painel');
  const sessao = await exigirSessao();
  const loja = await resolverLojaAtivaDoUsuario(sessao.usuario.id);
  if (!loja) redirect('/cadastro');

  const deps = obterDependenciasBilling();
  const agora = deps.agora();
  const [saldo, movimentos] = await Promise.all([deps.repo.saldoDaLoja(loja.id), movimentosCompletos(deps.repo, loja.id)]);
  const extrato = movimentos.slice(0, 100);
  const lotes = lotesDeCreditos(movimentos, { maisNovoPrimeiro: true }).filter(
    (l) => l.restam > 0 || (diasAte(l.expiraEm, agora) ?? 1) > -30,
  );

  const maior = LISTA_PACKS_CREDITOS[LISTA_PACKS_CREDITOS.length - 1].quantidade;
  const pacotes = LISTA_PACKS_CREDITOS.map((p) => ({
    quantidade: p.quantidade,
    preco: reais(p.precoCentavos),
    porCredito: reais(Math.round(p.precoCentavos / p.quantidade)),
    destaque: p.quantidade === maior ? 'Menor preço' : undefined,
  }));

  return (
    <div className="pc">
      <header className="pc-topo">
        <h1>Créditos de 3D</h1>
        <p className="pc-muted">Só a Provótica gera o 3D das armações, a 1 crédito por armação.</p>
      </header>

      <section className="pc-saldo" aria-label="Saldo disponível">
        <div>
          <span className="pc-rotulo">Saldo disponível</span>
          <span className="pc-numero">{saldo.total}</span>
          <span className="pc-claro">
            {saldo.total === 1 ? 'crédito. Dá para gerar o 3D de 1 armação.' : `créditos. Dá para gerar o 3D de ${saldo.total} armações.`}
          </span>
        </div>
        <dl className="pc-partes">
          <div>
            <dt>Boas-vindas</dt>
            <dd>{saldo.boasVindas}</dd>
          </div>
          <div>
            <dt>Comprados</dt>
            <dd>{saldo.pack}</dd>
          </div>
        </dl>
      </section>

      <section className="pc-card" aria-labelledby="titulo-lotes">
        <h2 id="titulo-lotes" className="pc-h2">
          Seus lotes
        </h2>
        {lotes.length === 0 ? (
          <p className="pc-muted">Você ainda não tem créditos. Compre um pacote abaixo.</p>
        ) : (
          <div className="pc-rolar">
            <table className="pc-tabela">
              <thead>
                <tr>
                  <th scope="col">Origem</th>
                  <th scope="col">Restam</th>
                  <th scope="col">Vence em</th>
                  <th scope="col">Situação</th>
                </tr>
              </thead>
              <tbody>
                {lotes.map((l, i) => {
                  const dias = diasAte(l.expiraEm, agora);
                  const situacao =
                    l.restam === 0
                      ? { texto: 'Usado', classe: 'pc-pill' }
                      : dias !== null && dias <= 0
                        ? { texto: 'Vencido', classe: 'pc-pill pc-pill-ruim' }
                        : dias !== null && dias <= 15
                          ? { texto: `Vence em ${dias} dias`, classe: 'pc-pill pc-pill-alerta' }
                          : { texto: 'Válido', classe: 'pc-pill pc-pill-ok' };
                  return (
                    <tr key={i}>
                      <td>
                        <b>{l.origem === 'boas_vindas' ? 'Boas-vindas' : 'Pacote comprado'}</b>
                        <span className="pc-sub">Recebido em {data(l.criadoEm)}</span>
                      </td>
                      <td>
                        {l.restam} de {l.recebido}
                      </td>
                      <td>{data(l.expiraEm)}</td>
                      <td>
                        <span className={situacao.classe}>{situacao.texto}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="pc-muted pc-nota">
          Créditos de boas-vindas valem 90 dias e são usados primeiro. Créditos comprados vencem em 12 meses.
        </p>
      </section>

      <ComprarPacote pacotes={pacotes} ehModoTeste={ehModoTeste()} />

      <section className="pc-card" aria-labelledby="titulo-historico">
        <h2 id="titulo-historico" className="pc-h2">
          Histórico
        </h2>
        {extrato.length === 0 ? (
          <p className="pc-muted">Nenhuma movimentação ainda.</p>
        ) : (
          <div className="pc-rolar">
            <table className="pc-tabela">
              <thead>
                <tr>
                  <th scope="col">Data</th>
                  <th scope="col">Descrição</th>
                  <th scope="col">Créditos</th>
                </tr>
              </thead>
              <tbody>
                {extrato.map((m, i) => (
                  <tr key={m.id ?? i}>
                    <td>{data(m.criadoEm)}</td>
                    <td>{DESCRICAO[m.tipo] ?? m.tipo}</td>
                    <td className={m.quantidade > 0 ? 'pc-mais' : 'pc-menos'}>
                      {m.quantidade > 0 ? `+${m.quantidade}` : m.quantidade}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="pc-muted">Se você cancelar, seus modelos 3D ficam guardados por 12 meses.</p>
    </div>
  );
}
