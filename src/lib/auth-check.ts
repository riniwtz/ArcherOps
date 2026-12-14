import { browser } from 'wxt/browser';

export const ARCHERSHUB_SESSION_COOKIE = '__Secure-SID';

export async function hasSession(tabId?: number): Promise<boolean> {
  const store = tabId === undefined
    ? undefined
    : (await browser.cookies.getAllCookieStores()).find(({ tabIds }) => tabIds.includes(tabId));

  const cookie = await browser.cookies.get({
    url: 'https://archershub.dlsu.edu.ph/CourseFinder/GetAllDropDownList/',
    name: ARCHERSHUB_SESSION_COOKIE,
    storeId: store?.id,
  });

  return Boolean(cookie?.value);
}
