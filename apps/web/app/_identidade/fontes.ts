import type React from 'react';
import { Exo_2, Inter } from 'next/font/google';

const exo = Exo_2({ subsets: ['latin'], weight: ['800', '900'], style: ['italic', 'normal'], display: 'swap' });
const inter = Inter({ subsets: ['latin'], weight: ['400', '500', '600', '700'], display: 'swap' });

// Variaveis de fonte da identidade: --ff-d (titulos, Exo 2) e --ff (texto, Inter).
export const varsFontes = {
  '--ff-d': `${exo.style.fontFamily}, "Arial Black", sans-serif`,
  '--ff': `${inter.style.fontFamily}, system-ui, sans-serif`,
} as React.CSSProperties;
