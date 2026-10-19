// Rastreador cliente para coleta de eventos anonimos no catalogo publico
// Usa navigator.sendBeacon com fallback fetch keepalive.
// Nunca lanca excecoes e nao bloqueia a navegacao.

import type { TipoEvento } from './eventos-guarda';

export interface DadosEvento {
  produtoId?: string | null;
  termo?: string | null;
}

/**
 * Envia um evento anonimo para a rota /api/eventos.
 * Nao lanca excecoes e nao atrasa a experiencia do usuario.
 */
export function registrar(tipo: TipoEvento, dados?: DadosEvento): void {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    const payload: Record<string, unknown> = { tipo };
    if (dados?.produtoId) {
      payload.produtoId = dados.produtoId;
    }
    if (dados?.termo) {
      payload.termo = dados.termo;
    }

    const json = JSON.stringify(payload);

    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      try {
        const blob = new Blob([json], { type: 'application/json' });
        const enviado = navigator.sendBeacon('/api/eventos', blob);
        if (enviado) {
          return;
        }
      } catch {
        // Segue para fallback fetch
      }
    }

    if (typeof fetch === 'function') {
      fetch('/api/eventos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: json,
        keepalive: true,
      }).catch(() => {
        // Falhas na rede sao tratadas de forma silenciosa
      });
    }
  } catch {
    // Nunca lanca excecao
  }
}

/**
 * Registra um evento no maximo uma vez por aba usando sessionStorage.
 * Seguro contra falhas ou restricoes de armazenamento.
 */
export function registrarUmaVezPorAba(
  chave: string,
  tipo: TipoEvento,
  dados?: DadosEvento
): void {
  if (typeof window === 'undefined') {
    return;
  }

  const storageChave = `pv_ev_${chave}`;

  try {
    if (window.sessionStorage.getItem(storageChave)) {
      return;
    }
    window.sessionStorage.setItem(storageChave, '1');
  } catch {
    // Em caso de erro de leitura/escrita no sessionStorage, prossegue com o registro
  }

  registrar(tipo, dados);
}
