import React from 'react';
import { Identidade } from '../_identidade/identidade';

export default function EmpresasLayout({ children }: { children: React.ReactNode }) {
  return <Identidade>{children}</Identidade>;
}
