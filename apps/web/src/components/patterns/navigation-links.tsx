import type { ComponentType } from 'react';
import { Button } from '@/components/ui/button';

export type NavigationStyle = 'sidebar' | 'topbar' | 'rail' | 'bottom';

export function NavigationLinks({
  items,
  activeId,
  layout,
  onNavigate,
  label,
}: {
  items: Array<{ id: string; label: string; icon: ComponentType<{ className?: string }> }>;
  activeId: string;
  layout: NavigationStyle;
  onNavigate: (id: string) => void;
  label: string;
}) {
  const horizontal = layout === 'topbar' || layout === 'bottom';
  return (
    <nav aria-label={label} className={horizontal ? 'flex items-center gap-1' : 'grid gap-1'}>
      {items.map(({ id, label: itemLabel, icon: Icon }) => {
        const isActive = activeId === id;
        return (
          <Button
            key={id}
            variant={isActive ? 'secondary' : 'ghost'}
            size={layout === 'rail' ? 'icon' : layout === 'topbar' ? 'sm' : 'default'}
            className={
              layout === 'bottom'
                ? 'min-w-0 flex-1 flex-col gap-1 py-2 text-[10px]'
                : layout === 'rail'
                  ? isActive
                    ? 'relative justify-center px-0 bg-[color-mix(in_srgb,var(--primary)_18%,transparent)] text-[var(--primary)] hover:bg-[color-mix(in_srgb,var(--primary)_24%,transparent)] hover:text-[var(--primary)] before:absolute before:-left-1.5 before:top-1/2 before:h-5 before:w-1 before:-translate-y-1/2 before:rounded-r-full before:bg-[var(--primary)]'
                    : 'justify-center px-0 text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                  : horizontal
                    ? 'gap-2'
                    : 'justify-start gap-3 font-medium'
            }
            aria-current={isActive ? 'page' : undefined}
            aria-label={itemLabel}
            title={itemLabel}
            onClick={() => onNavigate(id)}
          >
            <Icon className="size-4" />
            <span className={layout === 'rail' || layout === 'bottom' ? 'sr-only' : ''}>
              {itemLabel}
            </span>
          </Button>
        );
      })}
    </nav>
  );
}
