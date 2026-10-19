import React from 'react';
import { urlSite } from '@provotica/shared';

interface RodapeLegalProps {
  className?: string;
  style?: React.CSSProperties;
}

export function RodapeLegal({ className, style }: RodapeLegalProps) {
  return (
    <nav
      aria-label="Informações legais"
      className={className}
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'center',
        alignItems: 'center',
        gap: '12px 20px',
        fontSize: '0.8125rem',
        color: 'inherit',
        ...style,
      }}
    >
      <a
        href={urlSite('/termos')}
        style={{
          color: 'inherit',
          opacity: 0.85,
          textDecoration: 'underline',
          display: 'inline-flex',
          alignItems: 'center',
          minHeight: '44px',
          padding: '2px 4px',
        }}
      >
        Termos de uso
      </a>
      <a
        href={urlSite('/privacidade')}
        style={{
          color: 'inherit',
          opacity: 0.85,
          textDecoration: 'underline',
          display: 'inline-flex',
          alignItems: 'center',
          minHeight: '44px',
          padding: '2px 4px',
        }}
      >
        Política de privacidade
      </a>
      <a
        href={urlSite('/reembolso')}
        style={{
          color: 'inherit',
          opacity: 0.85,
          textDecoration: 'underline',
          display: 'inline-flex',
          alignItems: 'center',
          minHeight: '44px',
          padding: '2px 4px',
        }}
      >
        Política de reembolso
      </a>
    </nav>
  );
}

export default RodapeLegal;
