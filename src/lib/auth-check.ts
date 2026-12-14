import { browser } from 'wxt/browser';

export async function hasSession(tabId?: number): Promise<boolean> {
  const store = tabId === undefined
    ? undefined
    : (await browser.cookies.getAllCookieStores()).find(({ tabIds }) => tabIds.includes(tabId));

  const cookie = await browser.cookies.get({
    url: 'https://archershub.dlsu.edu.ph/CourseFinder/GetAllDropDownList/',
    name: '__Secure-SID',
    storeId: store?.id,
  });

  return Boolean(cookie?.value);
}
