'use client';

import React, { useState } from 'react';

type Linguagem = 'node' | 'php' | 'curl';

const ABAS: Array<{ id: Linguagem; label: string }> = [
  { id: 'node', label: 'Node' },
  { id: 'php', label: 'PHP' },
  { id: 'curl', label: 'curl' },
];

export function SdkTabs() {
  const [aba, setAba] = useState<Linguagem>('node');

  return (
    <>
      <div className="pv-docs-tabs" role="tablist" aria-label="Linguagem do exemplo">
        {ABAS.map((item) => {
          const ativa = aba === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={ativa}
              aria-controls={`sdk-panel-${item.id}`}
              id={`sdk-tab-${item.id}`}
              className={`pv-docs-tab${ativa ? ' on' : ''}`}
              onClick={() => setAba(item.id)}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <div
        id="sdk-panel-node"
        role="tabpanel"
        aria-labelledby="sdk-tab-node"
        className={aba === 'node' ? undefined : 'pv-docs-panel-hidden'}
      >
        <pre className="pv-docs-code">
          <code>
            <span className="k">import</span> {'{ Provotica }'}{' '}
            <span className="k">from</span> <span className="s">&quot;@provotica/sdk&quot;</span>;
            {'\n\n'}
            <span className="c">{'// Use sua chave secreta sk_test_... ou sk_live_... no servidor'}</span>
            {'\n'}
            <span className="k">const</span> client = <span className="k">new</span>{' '}
            Provotica(process.env.PROVOTICA_SECRET_KEY);
            {'\n\n'}
            <span className="k">const</span> job = <span className="k">await</span>{' '}
            client.frames.create({'{'}
            {'\n  '}sku: <span className="s">&quot;ARM-0042&quot;</span>,
            {'\n  '}photos: [<span className="s">&quot;frente.jpg&quot;</span>,{' '}
            <span className="s">&quot;lateral.jpg&quot;</span>,{' '}
            <span className="s">&quot;tres-quartos.jpg&quot;</span>],
            {'\n'}
            {'}'});
            {'\n\n'}
            <span className="k">const</span> done = <span className="k">await</span>{' '}
            client.jobs.wait(job.id);
            {'\n'}
            console.log(done.glb_url);
          </code>
        </pre>

        <h2>Receber o webhook (Node)</h2>
        <pre className="pv-docs-code" style={{ marginTop: 12 }}>
          <code>
            app.post(<span className="s">&quot;/hooks/provotica&quot;</span>, (req, res) =&gt; {'{'}
            {'\n  '}
            <span className="k">const</span> ev = client.webhooks.verify(
            {'\n    '}req.rawBody,
            {'\n    '}req.headers[<span className="s">&quot;provotica-signature&quot;</span>],
            {'\n    '}process.env.PROVOTICA_WEBHOOK_SECRET <span className="c">{'// whsec_...'}</span>
            {'\n  '});
            {'\n  '}
            <span className="k">if</span> (ev.type === <span className="s">&quot;job.done&quot;</span>){' '}
            saveModel(ev.sku, ev.glb_url);
            {'\n  '}res.sendStatus(200);
            {'\n'}
            {'}'});
          </code>
        </pre>
      </div>

      <div
        id="sdk-panel-php"
        role="tabpanel"
        aria-labelledby="sdk-tab-php"
        className={aba === 'php' ? undefined : 'pv-docs-panel-hidden'}
      >
        <pre className="pv-docs-code">
          <code>
            {'<?php\n'}
            <span className="k">$ch</span> = curl_init(
            <span className="s">&quot;https://api.provotica.com.br/v1/frames&quot;</span>);
            {'\n'}curl_setopt_array($ch, [
            {'\n  '}CURLOPT_POST =&gt; <span className="k">true</span>,
            {'\n  '}CURLOPT_RETURNTRANSFER =&gt; <span className="k">true</span>,
            {'\n  '}CURLOPT_HTTPHEADER =&gt; [
            {'\n    '}
            <span className="s">&quot;Authorization: Bearer sk_test_...&quot;</span>,
            {'\n  '}],
            {'\n  '}CURLOPT_POSTFIELDS =&gt; [
            {'\n    '}
            <span className="s">&quot;sku&quot;</span> =&gt;{' '}
            <span className="s">&quot;ARM-0042&quot;</span>,
            {'\n    '}
            <span className="s">&quot;photos[0]&quot;</span> =&gt;{' '}
            <span className="k">new</span> CURLFile(<span className="s">&quot;frente.jpg&quot;</span>),
            {'\n    '}
            <span className="s">&quot;photos[1]&quot;</span> =&gt;{' '}
            <span className="k">new</span> CURLFile(<span className="s">&quot;lateral.jpg&quot;</span>),
            {'\n  '}],
            {'\n'}]);
            {'\n'}
            <span className="k">$job</span> = json_decode(curl_exec($ch),{' '}
            <span className="k">true</span>);
            {'\n'}echo $job[<span className="s">&quot;job_id&quot;</span>];
          </code>
        </pre>

        <h2>Validar assinatura do webhook (PHP)</h2>
        <pre className="pv-docs-code" style={{ marginTop: 12 }}>
          <code>
            {'<?php\n'}
            <span className="k">$rawBody</span> = file_get_contents(
            <span className="s">&quot;php://input&quot;</span>);
            {'\n'}
            <span className="k">$sigHeader</span> = $_SERVER[
            <span className="s">&quot;HTTP_PROVOTICA_SIGNATURE&quot;</span>] ??{' '}
            <span className="s">&quot;&quot;</span>;
            {'\n'}
            <span className="k">$secret</span> = getenv(
            <span className="s">&quot;PROVOTICA_WEBHOOK_SECRET&quot;</span>);{' '}
            <span className="c">{'// whsec_...'}</span>
            {'\n'}
            <span className="k">$expected</span> = hash_hmac(
            <span className="s">&quot;sha256&quot;</span>, $timestamp .{' '}
            <span className="s">&quot;.&quot;</span> . $rawBody, $secret);
            {'\n'}
            <span className="k">if</span> (!hash_equals($expected, $v1)) {'{'} http_response_code(401); exit; {'}'}
          </code>
        </pre>
      </div>

      <div
        id="sdk-panel-curl"
        role="tabpanel"
        aria-labelledby="sdk-tab-curl"
        className={aba === 'curl' ? undefined : 'pv-docs-panel-hidden'}
      >
        <pre className="pv-docs-code">
          <code>
            <span className="c">{'# 1. Enviar fotos de uma armação (chave secreta sk_test_ ou sk_live_)'}</span>
            {'\n'}curl -X POST https://api.provotica.com.br/v1/frames \{'\n'}
            {'  '}-H &quot;Authorization: Bearer <span className="s">sk_test_...</span>&quot; \{'\n'}
            {'  '}-F sku=&quot;<span className="s">ARM-0042</span>&quot; \{'\n'}
            {'  '}-F photos=@frente.jpg \{'\n'}
            {'  '}-F photos=@lateral.jpg \{'\n'}
            {'  '}-F photos=@tres-quartos.jpg{'\n\n'}
            <span className="c">{'# 2. Consultar o job até status = done'}</span>
            {'\n'}curl https://api.provotica.com.br/v1/jobs/<span className="s">job_8f2a</span> \{'\n'}
            {'  '}-H &quot;Authorization: Bearer <span className="s">sk_test_...</span>&quot;{'\n\n'}
            <span className="c">{'# 3. Baixar o modelo GLB pronto pelo SKU'}</span>
            {'\n'}curl https://api.provotica.com.br/v1/frames/<span className="s">ARM-0042</span>/model \{'\n'}
            {'  '}-H &quot;Authorization: Bearer <span className="s">sk_test_...</span>&quot;
          </code>
        </pre>
      </div>
    </>
  );
}
