// Session usage and time left, shown along the bottom of the message box.
(() => {
  const SESSION = 5 * 60 * 60 * 1000; // the session window is five hours
  // Peak hours as widely reported: weekdays, 5 to 11 AM US Pacific time.
  // If Anthropic changes them, edit these two numbers.
  const PEAK_START = 5, PEAK_END = 11;
  const pacific = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles',
    weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });

  // Minutes of peak time left, or 0 outside peak hours.
  function peakLeft() {
    const t = Object.fromEntries(pacific.formatToParts(new Date()).map(p => [p.type, p.value]));
    const hour = Number(t.hour);
    if (t.weekday === 'Sat' || t.weekday === 'Sun' || hour < PEAK_START || hour >= PEAK_END) return 0;
    return (PEAK_END - hour) * 60 - Number(t.minute);
  }

  const bar = document.createElement('div');
  bar.id = 'switcher-usage';
  bar.innerHTML = `
    <style>
      #switcher-usage { display:flex; align-items:center; width:100%; flex:none; box-sizing:border-box;
        font-size:12px; line-height:16px; white-space:nowrap; font-variant-numeric:tabular-nums; cursor:default; }
      #switcher-usage[hidden] { display:none; }
      #switcher-usage .su-label { color:#9b9b9b; }
      #switcher-usage b { font-weight:400; color:#4b87d9; }
      #switcher-usage .su-track { position:relative; width:126px; height:6px; margin-left:19px; border-radius:3px;
        background:rgba(128,128,128,.34); }
      #switcher-usage .su-fill { position:absolute; inset:0 auto 0 0; border-radius:3px; background:#e8a33d; }
      #switcher-usage .su-fill.high { background:#e5534b; }
      #switcher-usage .su-now { position:absolute; top:-3px; width:2px; height:12px; margin-left:-1px;
        border-radius:1px; background:currentColor; }
      #switcher-usage .su-peak { margin-left:14px; color:#ff453a; font-weight:700; }
      #switcher-usage .su-reset { margin-left:auto; padding-left:12px; }
    </style>
    <span class="su-label">Session: <b class="su-used"></b></span>
    <span class="su-track"><span class="su-fill"></span><span class="su-now"></span></span>
    <span class="su-peak" hidden>PEAK</span>
    <span class="su-label su-reset">Reset in: <b class="su-left"></b></span>`;
  const part = name => bar.querySelector('.su-' + name);

  let limit = null, limitOrg = null, show = true;
  const orgId = () => document.cookie.match(/(?:^|; )lastActiveOrg=([^;]+)/)?.[1];

  function left(ms) {
    const mins = Math.ceil(ms / 60000);
    const h = Math.floor(mins / 60), m = mins % 60;
    return h ? h + 'h ' + m + 'm' : m + 'm';
  }

  function draw() {
    bar.hidden = !show || !limit || limitOrg !== orgId();
    if (bar.hidden) return;
    const end = limit.resets_at ? new Date(limit.resets_at).getTime() : 0;
    const remaining = Math.max(0, end - Date.now());
    const used = end && !remaining ? 0 : Math.max(0, Math.min(100, Math.round(limit.utilization || 0)));
    part('used').textContent = used + '%';
    part('fill').style.width = used + '%';
    part('fill').classList.toggle('high', used >= 90);
    part('left').textContent = remaining ? left(remaining) : end ? 'has reset' : 'not started';
    // The white line marks how much of the five hours has passed.
    part('now').hidden = !remaining;
    part('now').style.left = Math.max(0, Math.min(100, (1 - remaining / SESSION) * 100)) + '%';
    const peak = peakLeft();
    part('peak').hidden = !peak;
    part('peak').title = peak ? 'Peak hours until ' +
      new Date(Date.now() + peak * 60000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) +
      '. Your session limit can run out faster.' : '';
    bar.title = end ? 'Resets at ' + new Date(end).toLocaleString() : '';
  }

  // The message box is the first rounded, filled element around the text field.
  function findBox() {
    let node = document.querySelector('[data-testid="chat-input"], div.ProseMirror[contenteditable="true"]');
    for (; node && node !== document.body; node = node.parentElement) {
      const s = getComputedStyle(node);
      if (parseFloat(s.borderTopLeftRadius) >= 12 &&
          (s.backgroundColor !== 'rgba(0, 0, 0, 0)' || s.boxShadow !== 'none')) return node;
    }
    return null;
  }

  function place() {
    if (bar.isConnected) return;
    const box = findBox();
    if (!box) return;
    box.append(bar);
    const s = getComputedStyle(box);
    if (s.display.includes('flex') && s.flexDirection === 'row') box.style.flexWrap = 'wrap';
    // Keep the same spacing from the edges whatever padding the box has.
    bar.style.marginTop = '2px';
    bar.style.marginBottom = 7 - parseFloat(s.paddingBottom) + 'px';
    bar.style.paddingLeft = '0';
    bar.style.marginLeft = 13 - parseFloat(s.paddingLeft) + 'px';
    bar.style.width = 'calc(100% + ' + (parseFloat(s.paddingLeft) + parseFloat(s.paddingRight) - 36) + 'px)';
    draw();
  }

  function take(org, five) {
    if (!org || !five) return;
    limit = five;
    limitOrg = org;
    draw();
  }

  async function refresh() {
    const org = orgId();
    if (!show || !org || document.hidden) return;
    try {
      const res = await fetch('/api/organizations/' + encodeURIComponent(org) + '/usage', { credentials: 'include' });
      if (res.ok) take(org, (await res.json()).five_hour);
    } catch { /* keep the last numbers; the next try may work */ }
  }

  // capture.js posts new numbers as soon as a reply reports them.
  window.addEventListener('message', e => {
    if (e.source === window && e.data?.source === 'account-switcher') take(e.data.org, e.data.usage?.five_hour);
  });
  // The popup's "Show in Chat Box" switch turns this bar on and off.
  chrome.storage.onChanged.addListener(changes => {
    if (!changes.showBar) return;
    show = changes.showBar.newValue ?? true;
    draw();
    refresh();
  });

  async function start() {
    const saved = await chrome.storage.local.get(['showBar', 'usageByOrg']);
    show = saved.showBar ?? true;
    take(orgId(), saved.usageByOrg?.[orgId()]?.five_hour);
    let queued = false;
    new MutationObserver(() => {
      if (queued || bar.isConnected) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; place(); });
    }).observe(document.body, { childList: true, subtree: true });
    place();
    refresh();
    setInterval(() => { place(); draw(); }, 15000);
    setInterval(refresh, 60000);
    document.addEventListener('visibilitychange', refresh);
  }
  start();
})();
