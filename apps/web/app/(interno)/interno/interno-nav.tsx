'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function InternoNav() {
  const pathname = usePathname() || '';
  const emContas = pathname === '/interno' || pathname.startsWith('/interno/contas');
  const emFila = pathname.startsWith('/interno/fila');

  return (
    <nav aria-label="Menu interno">
      <Link href="/interno/contas" className={`int-nav-item ${emContas ? 'on' : ''}`}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="9" cy="8" r="3.5" />
          <path d="M2 20c0-4 3-6 7-6s7 2 7 6M16 4.5a3.5 3.5 0 010 7M22 20c0-3-2-5-4.5-5.7" />
        </svg>
        Contas empresa
      </Link>
      <Link href="/interno/fila" className={`int-nav-item ${emFila ? 'on' : ''}`}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3l9 5-9 5-9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5" />
        </svg>
        Fila de produção de 3D
      </Link>
    </nav>
  );
}
