'use client';

import React, { useState } from 'react';

type Linguagem = 'node' | 'php' | 'curl';

const ABAS: Array<{ id: Linguagem; label: string }> = [
  { id: 'node', label: 'Node' },
  { id: 'php', label: 'PHP' },
  { id: 'curl', label: 'curl' },
];

const EXEMPLO_NODE = `// Node 20 ou mais novo, sem dependências. Use a chave secreta só no servidor.
import { openAsBlob } from "node:fs";

const API = "https://api.provotica.com.br/v1";
const headers = { Authorization: "Bearer " + process.env.PROVOTICA_SECRET_KEY };

const form = new FormData();
form.append("sku", "ARM-0042");
// A ordem importa: frente, lateral, três quartos.
for (const foto of ["frente.jpg", "lateral.jpg", "tres-quartos.jpg"]) {
  form.append("photos", await openAsBlob(foto), foto);
}

const res = await fetch(API + "/frames", { method: "POST", headers, body: form });
if (!res.ok) throw new Error((await res.json()).message);
const { job_id } = await res.json();

// Consulte de tempos em tempos, ou espere o webhook job.done.
const job = await (await fetch(API + "/jobs/" + job_id, { headers })).json();
console.log(job.status, job.glb_url);`;

const WEBHOOK_NODE = `import { createHmac, timingSafeEqual } from "node:crypto";
import express from "express";

const app = express();

// O corpo precisa chegar cru: a assinatura é calculada sobre os bytes recebidos.
app.post("/hooks/provotica", express.raw({ type: "application/json" }), (req, res) => {
  const { t, v1 = "" } = Object.fromEntries(
    (req.get("provotica-signature") ?? "").split(",").map((p) => p.split("=")),
  );
  const esperado = createHmac("sha256", process.env.PROVOTICA_WEBHOOK_SECRET) // whsec_...
    .update(t + "." + req.body)
    .digest();
  const recebido = Buffer.from(v1, "hex");
  const recente = Math.abs(Date.now() / 1000 - Number(t)) < 300;
  if (!recente || recebido.length !== esperado.length || !timingSafeEqual(recebido, esperado)) {
    return res.sendStatus(401);
  }

  const ev = JSON.parse(req.body);
  if (ev.type === "job.done") saveModel(ev.sku, ev.glb_url);
  if (ev.type === "job.failed") console.error(ev.sku, ev.reason);
  res.sendStatus(200);
});`;

const EXEMPLO_PHP = `<?php
$ch = curl_init("https://api.provotica.com.br/v1/frames");
curl_setopt_array($ch, [
  CURLOPT_POST => true,
  CURLOPT_RETURNTRANSFER => true,
  CURLOPT_HTTPHEADER => ["Authorization: Bearer sk_test_..."],
  CURLOPT_POSTFIELDS => [
    "sku" => "ARM-0042",
    // A ordem importa: frente, lateral, três quartos.
    "photos[0]" => new CURLFile("frente.jpg"),
    "photos[1]" => new CURLFile("lateral.jpg"),
    "photos[2]" => new CURLFile("tres-quartos.jpg"),
  ],
]);
$job = json_decode(curl_exec($ch), true);
echo $job["job_id"];`;

const WEBHOOK_PHP = `<?php
$rawBody = file_get_contents("php://input");
$secret = getenv("PROVOTICA_WEBHOOK_SECRET"); // whsec_...

$partes = [];
foreach (explode(",", $_SERVER["HTTP_PROVOTICA_SIGNATURE"] ?? "") as $par) {
  [$nome, $valor] = array_pad(explode("=", $par, 2), 2, "");
  $partes[$nome] = $valor;
}
$t = $partes["t"] ?? "";
$expected = hash_hmac("sha256", $t . "." . $rawBody, $secret);
if (abs(time() - (int) $t) > 300 || !hash_equals($expected, $partes["v1"] ?? "")) {
  http_response_code(401);
  exit;
}
$ev = json_decode($rawBody, true);`;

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
          <code>{EXEMPLO_NODE}</code>
        </pre>

        <h2>Receber o webhook (Node)</h2>
        <pre className="pv-docs-code" style={{ marginTop: 12 }}>
          <code>{WEBHOOK_NODE}</code>
        </pre>
      </div>

      <div
        id="sdk-panel-php"
        role="tabpanel"
        aria-labelledby="sdk-tab-php"
        className={aba === 'php' ? undefined : 'pv-docs-panel-hidden'}
      >
        <pre className="pv-docs-code">
          <code>{EXEMPLO_PHP}</code>
        </pre>

        <h2>Validar assinatura do webhook (PHP)</h2>
        <pre className="pv-docs-code" style={{ marginTop: 12 }}>
          <code>{WEBHOOK_PHP}</code>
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
