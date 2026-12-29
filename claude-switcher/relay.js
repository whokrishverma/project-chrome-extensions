// Passes usage numbers from the page to the extension.
async function save(org, usage) {
  const { usageByOrg = {} } = await chrome.storage.local.get('usageByOrg');
  usageByOrg[org] = usage;
  await chrome.storage.local.set({ usageByOrg });
}

window.addEventListener('message', e => {
  if (e.source !== window || !e.data) return;
  if (e.data.source === 'account-switcher') return save(e.data.org, e.data.usage);
  // Backup: Claude Usage Tracker, if installed, announces the same numbers on the page.
  const windows = e.data.type === 'claudeUsageTrackerStream' && e.data.messageLimit?.windows;
  if (!windows || !e.data.streamOrgId) return;
  const limit = w => w && {
    utilization: w.status === 'exceeded_limit' ? 100 : (w.utilization || 0) * 100,
    resets_at: w.resets_at ? new Date(w.resets_at * 1000).toISOString() : null
  };
  save(e.data.streamOrgId, { five_hour: limit(windows['5h']), seven_day: limit(windows['7d']), at: Date.now() });
});
