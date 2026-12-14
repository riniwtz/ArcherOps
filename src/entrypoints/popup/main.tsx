import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { storage, type StorageItemKey } from 'wxt/utils/storage';
import { Popup } from '@/app/popup/Popup';
import { coursesInputStorage } from '@/features/scrape/scrape.storage';
import { popupPreferencesStorage } from '@/features/scrape/popup/scrape.preferences';
import '@/assets/global.css';

async function migratePreference(key: StorageItemKey, legacyKey: string) {
  const legacyValue = window.localStorage.getItem(legacyKey);
  if (legacyValue === null) return;

  if ((await storage.getItem(key)) === null) {
    await storage.setItem(key, legacyValue);
  }
  window.localStorage.removeItem(legacyKey);
}

async function renderPopup() {
  const [, preferences] = await Promise.all([
    migratePreference(coursesInputStorage.key, 'scrape-courses').catch(console.error),
    popupPreferencesStorage.getValue().catch(() => structuredClone(popupPreferencesStorage.fallback)),
  ]);

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Popup preferences={preferences} />
    </StrictMode>,
  );
}

void renderPopup();
