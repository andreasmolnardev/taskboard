import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export function MobileHeaderActions({ children }: { children: ReactNode }) {
  const [container, setContainer] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setContainer(document.querySelector<HTMLElement>('header #mobile-header-actions'));
  }, []);

  if (!container) return null;
  return createPortal(children, container);
}
