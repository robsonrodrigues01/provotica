'use client';

import { useState, useEffect, useCallback } from 'react';

const EVENTO_FAVORITOS_LOCAL = 'provotica:favoritos:atualizado';

function obterChaveStorage(slug: string): string {
  return `provotica:favoritos:${slug}`;
}

function lerFavoritosDoStorage(slug: string): string[] {
  if (typeof window === 'undefined') {
    return [];
  }
  try {
    const bruto = window.localStorage.getItem(obterChaveStorage(slug));
    if (!bruto) {
      return [];
    }
    const parsed = JSON.parse(bruto);
    if (Array.isArray(parsed)) {
      return parsed.filter((id): id is string => typeof id === 'string');
    }
  } catch {
    // Ignora erros de leitura de storage local
  }
  return [];
}

function gravarFavoritosNoStorage(slug: string, lista: string[]): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    const chave = obterChaveStorage(slug);
    window.localStorage.setItem(chave, JSON.stringify(lista));
    window.dispatchEvent(
      new CustomEvent(EVENTO_FAVORITOS_LOCAL, {
        detail: { slug, favoritos: lista },
      })
    );
  } catch {
    // Ignora erros de escrita no storage local
  }
}

export function useFavoritos(slug: string) {
  const [favoritos, setFavoritos] = useState<string[]>([]);
  const [carregado, setCarregado] = useState(false);

  useEffect(() => {
    const iniciais = lerFavoritosDoStorage(slug);
    setFavoritos(iniciais);
    setCarregado(true);

    const chave = obterChaveStorage(slug);

    function tratarStorage(e: StorageEvent) {
      if (e.key === chave) {
        try {
          const novos = e.newValue ? JSON.parse(e.newValue) : [];
          if (Array.isArray(novos)) {
            setFavoritos(novos);
          }
        } catch {
          // Ignora falha de parse
        }
      }
    }

    function tratarAtualizacaoLocal(e: Event) {
      const custom = e as CustomEvent<{ slug: string; favoritos: string[] }>;
      if (custom.detail && custom.detail.slug === slug) {
        setFavoritos(custom.detail.favoritos);
      }
    }

    window.addEventListener('storage', tratarStorage);
    window.addEventListener(EVENTO_FAVORITOS_LOCAL, tratarAtualizacaoLocal);

    return () => {
      window.removeEventListener('storage', tratarStorage);
      window.removeEventListener(EVENTO_FAVORITOS_LOCAL, tratarAtualizacaoLocal);
    };
  }, [slug]);

  const ehFavorito = useCallback(
    (produtoId: string): boolean => {
      return favoritos.includes(produtoId);
    },
    [favoritos]
  );

  const alternarFavorito = useCallback(
    (produtoId: string) => {
      setFavoritos((atuais) => {
        const existe = atuais.includes(produtoId);
        const novos = existe
          ? atuais.filter((id) => id !== produtoId)
          : [...atuais, produtoId];
        gravarFavoritosNoStorage(slug, novos);
        return novos;
      });
    },
    [slug]
  );

  const adicionarFavorito = useCallback(
    (produtoId: string) => {
      setFavoritos((atuais) => {
        if (atuais.includes(produtoId)) {
          return atuais;
        }
        const novos = [...atuais, produtoId];
        gravarFavoritosNoStorage(slug, novos);
        return novos;
      });
    },
    [slug]
  );

  const removerFavorito = useCallback(
    (produtoId: string) => {
      setFavoritos((atuais) => {
        if (!atuais.includes(produtoId)) {
          return atuais;
        }
        const novos = atuais.filter((id) => id !== produtoId);
        gravarFavoritosNoStorage(slug, novos);
        return novos;
      });
    },
    [slug]
  );

  return {
    favoritos,
    ehFavorito,
    alternarFavorito,
    adicionarFavorito,
    removerFavorito,
    carregado,
  };
}
