import { registroTxtDominio } from '@/lib/api-publica';
import { notFound } from 'next/navigation';
import { exigirConsole } from '@/lib/console-empresa';
import { listarWebhooks } from '@/lib/webhooks-empresa';
import * as db from '@provotica/db';
import { ANGULOS_API, ROTULO_ANGULO, EVENTOS_WEBHOOK } from '@provotica/shared';
import { Tabela } from '../tabela';
import { Acao } from '../acao';
const titulos = {
  chaves: 'Chaves de API',
  dominios: 'Domínios',
  webhooks: 'Webhooks',
  jobs: 'Jobs 3D',
  biblioteca: 'Biblioteca',
  sandbox: 'Sandbox',
};
export default async function Tela({
  params,
  searchParams,
}: {
  params: Promise<{ tela: string }>;
  searchParams: Promise<{ sku?: string; status?: string }>;
}) {
  const { tela } = await params;
  if (!Object.hasOwn(titulos, tela)) notFound();
  const r = tela as keyof typeof titulos;
  const { empresaId: e, ambiente: a, papel } = await exigirConsole(r);
  const conta = e + ':' + a;
  const titulo = <h1>{titulos[r]}</h1>;
  if (r === 'jobs' || r === 'sandbox' || r === 'biblioteca') {
    const { sku, status } = await searchParams;
    return (
      <>
        {titulo}
        {r === 'sandbox' && (
          <>
            <p>Explore o fluxo com marca d’água, sem gastar a franquia.</p>
            {a === 'live' ? (
              <p>Selecione Teste no menu para começar.</p>
            ) : (
              <ol>
                <li>
                  <a href="/console/chaves">Criar chave de teste</a>
                </li>
                <li>
                  <a href="/console/jobs">Enviar armação</a>
                </li>
                <li>
                  <a
                    href={papel === 'admin' ? '/console/embed' : '/docs/embed'}
                  >
                    Testar o provador
                  </a>
                </li>
              </ol>
            )}
            <h2>Atividade no teste</h2>
          </>
        )}
        {r === 'jobs' && (
          <details className="bloco">
            <summary>Enviar armação</summary>
            <p>JPG ou PNG, até 4,5 MB no total. Siga a ordem dos ângulos.</p>
            <Acao acao="enviar" conta={conta} label="Enviar armação">
              <input name="sku" placeholder="SKU" aria-label="SKU" required />
              {ANGULOS_API.map((k, i) => (
                <label key={k}>
                  {ROTULO_ANGULO[k]} {i >= 3 ? '(opcional)' : ''}
                  <input
                    type="file"
                    accept="image/png,image/jpeg"
                    required={i < 3}
                    name="photos"
                  />
                </label>
              ))}
            </Acao>
          </details>
        )}
        <Tabela
          empresaId={e}
          ambiente={r === 'sandbox' ? 'test' : a}
          modo={r}
          sku={typeof sku === 'string' ? sku : ''}
          status={typeof status === 'string' ? status : ''}
        />
      </>
    );
  }
  if (r === 'webhooks') {
    const [hooks, entregas] = await Promise.all([
      listarWebhooks(e, a),
      db.listarEntregasWebhook(e, { ambiente: a }),
    ]);
    return (
      <>
        {titulo}
        <Acao conta={conta} acao="webhook" label="Adicionar endpoint">
          <input
            name="url"
            type="url"
            placeholder="https://"
            aria-label="URL do endpoint"
            required
          />
          {EVENTOS_WEBHOOK.map((ev) => (
            <label key={ev}>
              <input type="checkbox" name="evento" value={ev} defaultChecked />{' '}
              {ev}
            </label>
          ))}
        </Acao>
        {hooks.map((w) => (
          <div className="bloco" key={w.id}>
            <strong>{w.url}</strong>
            <p>
              {w.eventos.join(', ')} · {w.segredoMascarado}
            </p>
            <Acao
              acao="rotacionar"
              conta={conta}
              id={w.id}
              label="Trocar segredo"
            />
            <Acao
              acao="excluir"
              conta={conta}
              id={w.id}
              label="Excluir endpoint"
            />
          </div>
        ))}
        <h2>Histórico de entregas</h2>
        {!entregas.length && 'Sem entregas.'}
        {entregas.map((d) => (
          <div className="bloco" key={d.id}>
            {d.tipo} · {d.sku} · {d.url}
            <p>
              {new Date(d.criadoEm).toLocaleString('pt-BR')} · {d.status} · HTTP{' '}
              {d.httpStatus ?? '—'} · {d.tentativas} de 5 tentativas
            </p>
            {d.erro}
            {d.status === 'falhou' && (
              <Acao acao="reenviar" conta={conta} id={d.id} label="Reenviar" />
            )}
          </div>
        ))}
      </>
    );
  }
  const marcas = await db.withEmpresa(
    e,
    (tx) =>
      tx`SELECT id,nome FROM empresa_marcas WHERE status='ativa' ORDER BY nome`,
  );
  const seletor = (
    <select name="marca" aria-label="Marca">
      <option value="">Toda a empresa</option>
      {marcas.map((m) => (
        <option key={m.id} value={m.id}>
          {m.nome}
        </option>
      ))}
    </select>
  );
  if (r === 'chaves')
    return (
      <>
        {titulo}
        <p>A chave aparece uma vez só. Guarde a secreta apenas no servidor.</p>
        <Acao conta={conta} acao="criar" label="Criar chave">
          <input
            name="nome"
            placeholder="Nome"
            aria-label="Nome"
            required
            maxLength={80}
          />
          <select name="tipo" aria-label="Tipo">
            <option value="secreta">Secreta</option>
            <option value="publicavel">Publicável</option>
          </select>
          {seletor}
        </Acao>
        {(await db.listarChavesApi(e, a)).map((c) => (
          <div key={c.id} className="bloco">
            <strong>{c.nome}</strong> · <code>{c.mascara}</code>
            <p>
              Último uso ·{' '}
              {c.ultimoUsoEm
                ? new Date(c.ultimoUsoEm).toLocaleString('pt-BR')
                : 'Nunca'}
            </p>
            {c.revogadaEm ? (
              'Revogada'
            ) : (
              <Acao conta={conta} acao="revogar" id={c.id} label="Revogar" />
            )}
          </div>
        ))}
      </>
    );
  return (
    <>
      {titulo}
      <p>
        Informe o domínio sem protocolo nem caminho. Cadastre cada subdomínio
        separadamente.
      </p>
      <Acao conta={conta} acao="adicionar" label="Adicionar domínio">
        <input
          name="dominio"
          placeholder="loja.exemplo.com"
          aria-label="Domínio"
          required
        />
        {seletor}
      </Acao>
      {(await db.listarDominios(e, a)).map((d) => (
        <div key={d.id} className="bloco">
          <strong>{d.dominio}</strong>
          {d.verificadoEm ? (
            ' · Verificado'
          ) : (
            <>
              <p>
                Adicione um registro TXT em {registroTxtDominio(d).nome} com o
                valor <code>{registroTxtDominio(d).valor}</code>
              </p>
              <Acao
                conta={conta}
                acao="verificar"
                id={d.id}
                label="Verificar"
              />
            </>
          )}
          <Acao conta={conta} acao="remover" id={d.id} label="Remover" />
        </div>
      ))}
    </>
  );
}
