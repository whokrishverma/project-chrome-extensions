// Shared by the popup and the keyboard shortcut.
// Cloudflare cookies belong to the browser, not the account, so leave them alone.
const isAccountCookie = c => !/^(cf_|__cf|_cf)/.test(c.name);
const getCookies = async () =>
  (await chrome.cookies.getAll({ domain: 'claude.ai' })).filter(isAccountCookie);
const valueOf = (cookies, name) => cookies.find(c => c.name === name)?.value;
const load = async () =>
  ({ accounts: {}, activeId: null, ...(await chrome.storage.local.get(['accounts', 'activeId'])) });
const urlFor = c => 'https://' + c.domain.replace(/^\./, '') + c.path;

async function clearCookies() {
  for (const c of await getCookies()) {
    await chrome.cookies.remove({ url: urlFor(c), name: c.name, storeId: c.storeId });
  }
}

async function restoreCookies(cookies) {
  for (const c of cookies) {
    const d = { url: urlFor(c), name: c.name, value: c.value, path: c.path,
      secure: c.secure, httpOnly: c.httpOnly, sameSite: c.sameSite, storeId: c.storeId };
    if (!c.hostOnly) d.domain = c.domain;
    if (!c.session) d.expirationDate = c.expirationDate;
    await chrome.cookies.set(d);
  }
}

// Keep the current account's saved copy fresh, since session cookies can change.
async function refreshActive() {
  const { accounts, activeId } = await load();
  const saved = accounts[activeId];
  const now = await getCookies();
  if (!saved || !valueOf(now, 'sessionKey')) return;
  const same = valueOf(now, 'sessionKey') === valueOf(saved.cookies, 'sessionKey') ||
    valueOf(now, 'lastActiveOrg') === valueOf(saved.cookies, 'lastActiveOrg');
  if (!same) return; // you signed in to something else by hand
  saved.cookies = now;
  await chrome.storage.local.set({ accounts });
}

async function reloadClaude(url) {
  const tabs = await chrome.tabs.query({ url: 'https://claude.ai/*' });
  if (!tabs.length) return chrome.tabs.create({ url });
  for (const t of tabs) await chrome.tabs.update(t.id, { url });
}

// Work out which saved account the browser is really signed in to.
function findCurrent(accounts, activeId, now) {
  const session = valueOf(now, 'sessionKey');
  if (!session) return null;
  const exact = Object.keys(accounts).find(id => valueOf(accounts[id].cookies, 'sessionKey') === session);
  if (exact) return exact;
  const last = accounts[activeId];
  return last && valueOf(last.cookies, 'lastActiveOrg') === valueOf(now, 'lastActiveOrg') ? activeId : null;
}

// Accounts in the order you arranged them; new ones go last.
async function ordered(accounts) {
  const { order = [] } = await chrome.storage.local.get('order');
  const known = order.filter(id => Object.hasOwn(accounts, id));
  return [...known, ...Object.keys(accounts).filter(id => !known.includes(id))];
}

async function switchTo(id) {
  await refreshActive();
  const { accounts } = await load();
  await clearCookies();
  await restoreCookies(accounts[id].cookies);
  await chrome.storage.local.set({ activeId: id });
  await reloadClaude('https://claude.ai/new');
}
