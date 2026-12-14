import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { storage, type StorageItemKey } from 'wxt/utils/storage';
import { Popup } from '@/app/popup/Popup';
import { coursesInputStorage } from '@/features/scrape/scrape.storage';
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
  await migratePreference(coursesInputStorage.key, 'scrape-courses').catch(console.error);

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Popup />
    </StrictMode>,
  );
}

void renderPopup();
