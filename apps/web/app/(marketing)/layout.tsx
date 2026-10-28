import React from 'react';
import { Exo_2, Inter } from 'next/font/google';
import { SpriteIcones } from './_site/icones';
import './marketing.css';

const exo = Exo_2({ subsets: ['latin'], weight: ['800', '900'], style: ['italic', 'normal'], display: 'swap' });
const inter = Inter({ subsets: ['latin'], weight: ['400', '500', '600', '700'], display: 'swap' });

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="pv"
      style={
        {
          '--ff-d': `${exo.style.fontFamily}, "Arial Black", sans-serif`,
          '--ff': `${inter.style.fontFamily}, system-ui, sans-serif`,
          minHeight: '100vh',
        } as React.CSSProperties
      }
    >
      <SpriteIcones />
      {children}
    </div>
  );
}
