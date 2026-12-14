import { browser, type Browser } from 'wxt/browser';
import { readScrapeLogs, readScrapeResult, readScrapeSummary } from '@/features/scrape/scrape.results';
import { scrapeJobStorage } from '@/features/scrape/scrape.storage';
import '@/assets/global.css';

const params = new URLSearchParams(location.search);
const id = params.get('id');
const format = params.get('format');
const status = document.querySelector<HTMLParagraphElement>('#status')!;
const retry = document.querySelector<HTMLButtonElement>('#retry')!;

async function readExport() {
  if (!id || (format !== 'json' && format !== 'logs' && format !== 'activity')) return null;
  const summary = await readScrapeSummary(id);
  if (!summary && format !== 'activity') return null;

  const date = new Date(summary?.finishedAt ?? Date.now()).toISOString().replace(/[:.]/g, '-');
  const filename = `archerops-extraction-${date}`;
  if (format === 'json') {
    const json = await readScrapeResult(id);
    return json === null ? null : { text: json, filename: `${filename}.json`, type: 'application/json' };
  }

  let logs = await readScrapeLogs(id);
  if (format === 'activity' && !logs.length) {
    const job = await scrapeJobStorage.getValue();
    if (job?.id !== id || !job.logs?.length) return null;
    logs = job.logs;
  }
  const text = logs.map(({ at, level, message }) => `${new Date(at).toISOString()} [${level.toUpperCase()}] ${message}`).join('\n');
  return { text: text ? `${text}\n` : '', filename: `${filename}.log`, type: 'text/plain;charset=utf-8' };
}

function waitForDownload(id: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const settle = (state?: string, reason?: string) => {
      if (state !== 'complete' && state !== 'interrupted') return;
      browser.downloads.onChanged.removeListener(changed);
      if (state === 'complete') resolve();
      else reject(new Error(reason ?? 'Download interrupted'));
    };
    const changed = (delta: Browser.downloads.DownloadDelta) => {
      if (delta.id === id) settle(delta.state?.current, delta.error?.current);
    };
    browser.downloads.onChanged.addListener(changed);
    // A small file can finish before the download promise provides its ID.
    void browser.downloads.search({ id }).then(([download]) => {
      settle(download?.state ?? 'interrupted', download?.error);
    }, (error) => {
      browser.downloads.onChanged.removeListener(changed);
      reject(error);
    });
  });
}

async function saveFile() {
  retry.hidden = true;
  status.textContent = 'Preparing file…';
  try {
    const file = await readExport();
    if (!file) {
      status.textContent = 'This extraction file is unavailable.';
      return;
    }

    // This tab owns the Blob until the download finishes, even when opening the chooser closes the popup.
    const url = URL.createObjectURL(new Blob([file.text], { type: file.type }));
    try {
      status.textContent = format === 'activity' ? 'Saving logs…' : 'Choose where to save the file.';
      const downloadId = await browser.downloads.download({ url, filename: file.filename, saveAs: format !== 'activity' });
      await waitForDownload(downloadId);
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch (error) {
    console.error('[ArcherOps] Could not save the extraction file:', error);
    status.textContent = format === 'activity' ? 'Could not save the logs. Choose Try again.' : 'Save interrupted. Choose Try again to reopen the file picker.';
    retry.hidden = false;
    return;
  }

  status.textContent = 'File saved.';
  const tab = await browser.tabs.getCurrent().catch(() => undefined);
  if (tab?.id !== undefined) void browser.tabs.remove(tab.id).catch(() => {});
}

retry.addEventListener('click', () => void saveFile());
void saveFile();
