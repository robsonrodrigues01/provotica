import React from 'react';
import { varsFontes } from './fontes';
import { SpriteIcones } from './icones';
import './provotica.css';

// Moldura da identidade visual da Provotica (site e telas de acesso): fontes, icones e o escopo .pv.
export function Identidade({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="pv"
      style={{ ...varsFontes, minHeight: '100vh' }}
    >
      <SpriteIcones />
      {children}
    </div>
  );
}
