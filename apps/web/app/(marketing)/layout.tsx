import React from 'react';
import { Identidade } from '../_identidade/identidade';

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return <Identidade>{children}</Identidade>;
}
