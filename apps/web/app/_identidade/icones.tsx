import React from 'react';

// Simbolos do design: armacao (logo dos oculos) e icones de traco usados no site.
export function SpriteIcones() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        <symbol id="g" viewBox="0 0 220 90">
          <path
            fill="currentColor"
            fillRule="evenodd"
            d="M8 10H212L204 58Q198 82 168 82H148Q124 82 120 56Q116 44 110 44Q104 44 100 56Q96 82 72 82H52Q22 82 16 58Z M30 24H92V46Q92 66 72 66H52Q30 66 30 46Z M128 24H190V46Q190 66 168 66H148Q128 66 128 46Z"
          />
        </symbol>
        <symbol id="i-check" viewBox="0 0 24 24"><path d="M5 12l5 5 9-10" /></symbol>
        <symbol id="i-x" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></symbol>
        <symbol id="i-arrow" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6" /></symbol>
        <symbol id="i-store" viewBox="0 0 24 24"><path d="M3 9l1.5-5h15L21 9M3 9a3 3 0 006 0 3 3 0 006 0 3 3 0 006 0M5 21V12M19 21V12M3 21h18" /></symbol>
        <symbol id="i-cam" viewBox="0 0 24 24"><path d="M3 8a2 2 0 012-2h2l2-2h6l2 2h2a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2zM12 17a4 4 0 100-8 4 4 0 000 8z" /></symbol>
        <symbol id="i-cube" viewBox="0 0 24 24"><path d="M12 2l9 5v10l-9 5-9-5V7zM12 22V12M3 7l9 5 9-5" /></symbol>
        <symbol id="i-lock" viewBox="0 0 24 24"><path d="M6 11V8a6 6 0 0112 0v3M5 11h14v10H5z" /></symbol>
        <symbol id="i-chat" viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z" /></symbol>
        <symbol id="i-chart" viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-8M22 20H2" /></symbol>
        <symbol id="i-card" viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" /></symbol>
        <symbol id="i-mail" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></symbol>
        <symbol id="i-rot" viewBox="0 0 24 24"><path d="M20 12a8 8 0 11-3-6.2M20 4v5h-5" /></symbol>
        <symbol id="i-glasses" viewBox="0 0 24 24"><circle cx="6.5" cy="14" r="3.5" /><circle cx="17.5" cy="14" r="3.5" /><path d="M10 14h4M3 14l2-7M21 14l-2-7" /></symbol>
        <symbol id="i-image" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="2" /><path d="M21 16l-5-5-9-9" /></symbol>
        <symbol id="i-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></symbol>
        <symbol id="i-bolt" viewBox="0 0 24 24"><path d="M13 2L4 14h7l-1 8 9-12h-7z" /></symbol>
        <symbol id="i-shield" viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d="M9 12l2 2 4-4" /></symbol>
        <symbol id="i-file" viewBox="0 0 24 24"><path d="M6 2h8l5 5v15H6zM14 2v5h5" /></symbol>
      </defs>
    </svg>
  );
}

export function Icone({ nome, style }: { nome: string; style?: React.CSSProperties }) {
  return (
    <svg className="ic" style={style} aria-hidden="true">
      <use href={`#${nome}`} />
    </svg>
  );
}

export function Armacao({ style, className = 'gl' }: { style?: React.CSSProperties; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 220 90" style={style} aria-hidden="true">
      <use href="#g" />
    </svg>
  );
}

export function Tick({ itens }: { itens: string[] }) {
  return (
    <ul className="tick tick-b">
      {itens.map((item) => (
        <li key={item}>
          <Icone nome="i-check" />
          {item}
        </li>
      ))}
    </ul>
  );
}
