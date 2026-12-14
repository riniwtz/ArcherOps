import { CircleHelp } from 'lucide-react';
import { Tooltip } from 'radix-ui';
import { Button } from '@/components/ui/button';
import { ControlTip } from '@/components/ui/control-tip';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { ScrapePanel } from '@/features/scrape/popup/ScrapePanel';
import type { PopupPreferences } from '@/features/scrape/popup/scrape.preferences';
import './popup.css';

export function Popup({ preferences }: { preferences: PopupPreferences }) {
  return (
    <Tooltip.Provider delayDuration={350}>
      <main className="flex h-full min-h-0 flex-col gap-2.5 px-4 py-3">
        <header className="flex shrink-0 items-center gap-2.5">
          <img src={browser.runtime.getURL('/icon.png')} width={36} height={36} alt="" className="size-9 shrink-0" />
          <h1 className="min-w-0 text-lg leading-tight font-semibold tracking-tight">ArcherOps</h1>
          <Dialog>
            <ControlTip label="Learn how to extract courses and use logs and results">
              <DialogTrigger asChild>
                <Button className="ml-auto" variant="ghost" size="sm" aria-label="ArcherOps help">
                  <CircleHelp data-icon="inline-start" aria-hidden="true" /> Help
                </Button>
              </DialogTrigger>
            </ControlTip>
            <DialogContent className="help-dialog max-h-[calc(100vh-2rem)] overflow-y-auto" overlayClassName="help-dialog-overlay">
              <DialogHeader>
                <DialogTitle>How to use ArcherOps</DialogTitle>
                <DialogDescription>Sign in to ArchersHub in this browser first, then open ArcherOps.</DialogDescription>
              </DialogHeader>
              <dl className="grid gap-3 text-sm">
                <div><dt className="font-semibold">Extraction</dt><dd className="text-muted-foreground">Pick an academic session and enter one seven-character course code per line, or import a JSON array of course codes. Set how many requests should run at once, then choose Extract Courses and confirm. You can close the popup while the job runs.</dd></div>
                <div><dt className="font-semibold">Logs</dt><dd className="text-muted-foreground">Follow the current extraction, search its messages, or filter by status and time. Save all logs downloads the full log for the current extraction. Clear logs clears the current view.</dd></div>
                <div><dt className="font-semibold">Results</dt><dd className="text-muted-foreground">Search and filter saved runs. Select one to view successful courses and errors, preview the JSON, or save the JSON and logs.</dd></div>
              </dl>
            </DialogContent>
          </Dialog>
        </header>

        <ScrapePanel initialPreferences={preferences} />
      </main>
    </Tooltip.Provider>
  );
}
