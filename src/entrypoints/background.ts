import { saveSessionCache } from '@/features/scrape/scrape.cache';
import { cancelScrape, refreshScrapeLists, removeScrapeResult, restoreInterruptedScrape, startScrape } from '@/features/scrape/scrape.job';
import { scrapeJobStorage } from '@/features/scrape/scrape.storage';
import type { ScrapeMessage } from '@/features/scrape/scrape.types';
import { hasSession } from '@/lib/auth-check';

export default defineBackground(() => {
  const ready = restoreInterruptedScrape();
  void ready.catch((error) => console.error('[ArcherOps] Could not restore extraction state:', error));

  browser.runtime.onMessage.addListener((message: ScrapeMessage, sender, sendResponse) => {
    if (message?.type === 'CHECK_SESSION') {
      void hasSession(sender.tab?.id).then(sendResponse, (error) => {
        console.error('[ArcherOps] Could not check ArchersHub authentication:', error);
        sendResponse(false);
      });
      return true;
    }

    const handleScrapeMessage = async () => {
      await ready;
      switch (message?.type) {
        case 'SAVE_ACADEMIC_SESSIONS':
          await saveSessionCache(message.cache);
          return { ok: true };
        case 'GET_SCRAPE_JOB':
          return { job: await scrapeJobStorage.getValue() };
        case 'START_SCRAPE':
          return startScrape(message);
        case 'CANCEL_SCRAPE':
          return cancelScrape(message.id);
        case 'REMOVE_SCRAPE_RESULT':
          return removeScrapeResult(message.id);
        case 'REFRESH_SCRAPE_CACHE':
          return refreshScrapeLists(message.selectedAcademicSession);
      }
    };

    if (message?.type === 'SAVE_ACADEMIC_SESSIONS' || message?.type === 'GET_SCRAPE_JOB' || message?.type === 'START_SCRAPE'
      || message?.type === 'CANCEL_SCRAPE' || message?.type === 'REFRESH_SCRAPE_CACHE' || message?.type === 'REMOVE_SCRAPE_RESULT') {
      void handleScrapeMessage().then(sendResponse, (error) => {
        console.error('[ArcherOps] Scrape operation failed:', error);
        sendResponse({ error: 'Could not access the scrape state. Try again.' });
      });
      return true;
    }
  });
});
