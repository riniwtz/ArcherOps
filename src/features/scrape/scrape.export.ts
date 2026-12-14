import { browser } from 'wxt/browser';

export type ExportFormat = 'json' | 'logs' | 'activity';

export async function openScrapeExport(id: string, format: ExportFormat) {
  const url = new URL(browser.runtime.getURL('/scrape-export.html'));
  url.search = new URLSearchParams({ id, format }).toString();
  await browser.tabs.create({ url: url.href });
}
