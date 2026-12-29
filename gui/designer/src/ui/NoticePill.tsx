// The one-line notice a bar shows: a polite live region (`<output>`), so it is
// announced. Callers pass a localized catalog string, never document content.

import type { ReactNode } from 'react';

export function NoticePill({ children }: { readonly children: ReactNode }) {
  return (
    <output className="shrink-0 rounded-md border border-border bg-warn-bg px-2 py-px text-sm whitespace-nowrap text-warn-text">
      {children}
    </output>
  );
}
