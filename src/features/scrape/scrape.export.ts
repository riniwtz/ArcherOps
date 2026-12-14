import { browser } from 'wxt/browser';

export type ExportFormat = 'json' | 'logs' | 'activity';

export async function openScrapeExport(id: string, format: ExportFormat) {
  const url = new URL(browser.runtime.getURL('/scrape-export.html'));
  url.search = new URLSearchParams({ id, format }).toString();
  await browser.tabs.create({ url: url.href });
}

export async function downloadCourseCodes(codes: string[]) {
  const text = JSON.stringify(codes, null, 2) + '\n';
  await browser.downloads.download({
    url: `data:application/json;charset=utf-8,${encodeURIComponent(text)}`,
    filename: 'archerops-course-codes.json',
  });
}
