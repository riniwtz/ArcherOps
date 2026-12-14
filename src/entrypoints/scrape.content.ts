import { fetchSessionCache, hasFreshAcademicSessions } from '@/features/scrape/scrape.cache';
import type { ScrapeActionResponse, ScrapeMessage } from '@/features/scrape/scrape.types';

export default defineContentScript({
  matches: ['https://archershub.dlsu.edu.ph/*'],

  async main() {
    try {
      const authenticated = await browser.runtime.sendMessage({
        type: 'CHECK_SESSION',
      } satisfies ScrapeMessage);

      if (authenticated !== true || await hasFreshAcademicSessions()) return;

      const response: ScrapeActionResponse = await browser.runtime.sendMessage({
        type: 'SAVE_ACADEMIC_SESSIONS',
        cache: await fetchSessionCache(),
      } satisfies ScrapeMessage);
      if ('error' in response) throw new Error(response.error);
    } catch (error) {
      console.error('[ArcherOps] Could not load academic sessions:', error);
    }
  },
});
