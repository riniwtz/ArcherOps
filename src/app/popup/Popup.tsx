import { TerminalIcon } from 'lucide-react';
import { ScrapePanel } from '@/features/scrape/popup/ScrapePanel';
import './popup.css';

export function Popup() {
  return (
    <main className="flex h-full min-h-0 flex-col gap-3 px-4 py-3">
      <header className="flex shrink-0 items-center gap-3">
        <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary ring-1 ring-inset ring-primary/20">
          <TerminalIcon className="size-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 wrap-anywhere">
          <h1 className="text-lg leading-tight font-semibold tracking-tight">ArcherOps</h1>
        </div>
      </header>

      <ScrapePanel />
    </main>
  );
}
