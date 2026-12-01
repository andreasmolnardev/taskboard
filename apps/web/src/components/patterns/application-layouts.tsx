import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Separator } from '@/components/ui/separator';
import { PageHeading } from './page-heading';

const MASTER_WIDTH_KEY = 'taskboard-master-detail-width';
const DEFAULT_MASTER_WIDTH = 280;
const MIN_MASTER_WIDTH = 190;
const MAX_MASTER_WIDTH = 480;

function readSavedMasterWidth() {
  try {
    const raw = Number(localStorage.getItem(MASTER_WIDTH_KEY));
    if (Number.isFinite(raw) && raw >= MIN_MASTER_WIDTH && raw <= MAX_MASTER_WIDTH) return raw;
  } catch {
    // ignore storage errors in SSR/restricted environments
  }
  return DEFAULT_MASTER_WIDTH;
}

function clampMasterWidth(value: number) {
  return Math.max(MIN_MASTER_WIDTH, Math.min(MAX_MASTER_WIDTH, Math.round(value)));
}

export function PageLayout({
  title,
  actions,
  children,
  eyebrow = 'Workspace',
  description = '',
}: {
  title: string;
  description?: string;
  eyebrow?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return <div className="space-y-6"><PageHeading title={title} description={description} eyebrow={eyebrow} action={actions} />{children}</div>;
}

export function FeedLayout({ children, columns = 'single' }: { children: ReactNode; columns?: 'single' | 'two' | 'three' }) {
  const columnStyle = { single: 'grid-cols-1', two: 'grid-cols-1 md:grid-cols-2', three: 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3' }[columns];
  return <div className={`grid items-start gap-4 ${columnStyle}`}>{children}</div>;
}

export function DetailLayout({ main, aside, asideLabel = 'Related information' }: { main: ReactNode; aside?: ReactNode; asideLabel?: string }) {
  return <div className={`grid items-start gap-6 ${aside ? 'lg:grid-cols-[minmax(0,1fr)_20rem]' : ''}`}><main className="min-w-0">{main}</main>{aside && <aside aria-label={asideLabel} className="min-w-0">{aside}</aside>}</div>;
}

export function MasterDetailLayout({ master, detail, masterLabel = 'Items', detailLabel = 'Selected item' }: { master: ReactNode; detail?: ReactNode; masterLabel?: string; detailLabel?: string }) {
  const [masterWidth, setMasterWidth] = useState(readSavedMasterWidth);
  const [dragging, setDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const persistWidth = (next: number) => {
    const clamped = clampMasterWidth(next);
    setMasterWidth(clamped);
    try {
      localStorage.setItem(MASTER_WIDTH_KEY, String(clamped));
    } catch {
      // ignore storage errors
    }
  };

  const startResize = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = masterWidth;
    let latest = startWidth;
    setDragging(true);
    const onMove = (moveEvent: PointerEvent) => {
      latest = clampMasterWidth(startWidth + (moveEvent.clientX - startX));
      setMasterWidth(latest);
    };
    const onUp = () => {
      setDragging(false);
      persistWidth(latest);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div
      ref={containerRef}
      className={`master-detail-layout ${dragging ? 'is-resizing' : ''}`}
      style={{ '--master-width': `${masterWidth}px` } as CSSProperties}
    >
      <section aria-label={masterLabel} className="min-w-0">
        {master}
      </section>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize lists sidebar"
        aria-valuemin={MIN_MASTER_WIDTH}
        aria-valuemax={MAX_MASTER_WIDTH}
        aria-valuenow={masterWidth}
        tabIndex={0}
        className="master-detail-divider"
        onPointerDown={startResize}
        onKeyDown={(event) => {
          if (event.key === 'ArrowLeft') {
            event.preventDefault();
            persistWidth(masterWidth - 16);
          } else if (event.key === 'ArrowRight') {
            event.preventDefault();
            persistWidth(masterWidth + 16);
          }
        }}
      />
      <section aria-label={detailLabel} className="min-w-0">
        {detail ?? (
          <p className="grid min-h-48 place-items-center text-sm text-muted-foreground">
            Choose an item to see its details.
          </p>
        )}
      </section>
    </div>
  );
}

export function CollectionLayout({ header, children, footer }: { header: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return <section className="overflow-hidden rounded-xl border bg-card"><div className="p-4 sm:p-6">{header}</div><Separator />{children}{footer && <><Separator /><div className="p-4 sm:p-6">{footer}</div></>}</section>;
}

export function SettingsLayout({ sections, active, onSelect, children }: { sections: readonly { id: string; label: string }[]; active: string; onSelect: (id: string) => void; children: ReactNode }) {
  return <div className="grid gap-6 lg:grid-cols-[14rem_minmax(0,1fr)]"><nav aria-label="Settings sections" className="flex gap-2 overflow-x-auto lg:flex-col">{sections.map((section) => <button key={section.id} type="button" aria-current={active === section.id ? 'page' : undefined} onClick={() => onSelect(section.id)} className={`rounded-md px-3 py-2 text-left text-sm ${active === section.id ? 'bg-muted font-medium' : 'text-muted-foreground hover:bg-muted/60'}`}>{section.label}</button>)}</nav><section className="min-w-0">{children}</section></div>;
}

export function ManagementLayout({ toolbar, children, footer }: { toolbar?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return <div className="grid gap-4">{toolbar && <div className="flex flex-wrap items-center justify-between gap-3">{toolbar}</div>}<div className="min-w-0 overflow-hidden rounded-xl border bg-card">{children}</div>{footer && <footer className="flex flex-wrap items-center justify-between gap-3">{footer}</footer>}</div>;
}

export function ImmersiveLayout({ children, onExit, exitLabel = 'Exit full screen' }: { children: ReactNode; onExit?: () => void; exitLabel?: string }) {
  return <main className="fixed inset-0 z-50 overflow-auto bg-background p-4 sm:p-8">{onExit && <button type="button" className="absolute right-4 top-4 rounded-md p-2 text-sm text-muted-foreground hover:bg-muted" onClick={onExit}>{exitLabel}</button>}<div className="mx-auto min-h-full max-w-7xl">{children}</div></main>;
}

export function PersistentRegion({ children, label, placement = 'bottom' }: { children: ReactNode; label: string; placement?: 'inline' | 'bottom' | 'top' | 'floating' }) {
  const placementStyle = {
    inline: '',
    bottom: 'fixed inset-x-0 bottom-0 z-40 border-t bg-card shadow-lg',
    top: 'fixed inset-x-0 top-0 z-40 border-b bg-card shadow-lg',
    floating: 'fixed bottom-4 right-4 z-40 rounded-xl border bg-card shadow-xl',
  }[placement];
  return <aside aria-label={label} data-persistent-region className={placementStyle}>{children}</aside>;
}
