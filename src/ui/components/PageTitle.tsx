import type { ReactNode } from 'react';
import { F } from '../tokens';
import { Txt } from './Txt';

/** The big title at the top of Journey and circle screens. */
export function PageTitle({ children }: { children: ReactNode }) {
  return (
    <Txt v="title" style={{ marginTop: 6, fontFamily: F.extrabold, fontSize: 34, lineHeight: 40, letterSpacing: -1.1 }} accessibilityRole="header">
      {children}
    </Txt>
  );
}
