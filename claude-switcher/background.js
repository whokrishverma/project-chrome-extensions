importScripts('core.js');

let busy = false;
chrome.runtime.onMessage.addListener(message => {
  if (!message.switchTo || busy) return;
  busy = true;
  (async () => {
    const { accounts, activeId } = await load();
    const now = await getCookies();
    const current = findCurrent(accounts, activeId, now);
    const id = (await ordered(accounts))[message.switchTo - 1];
    if (!id || id === current) return;
    // Never replace an account that hasn't been saved: flag the icon instead.
    if (!current && valueOf(now, 'sessionKey')) return chrome.action.setBadgeText({ text: '!' });
    await chrome.action.setBadgeText({ text: '' });
    await switchTo(id);
  })().catch(e => console.error(e)).finally(() => { busy = false; });
});
