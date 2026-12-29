const $ = id => document.getElementById(id);
const say = text => { $('msg').textContent = text; };
const el = (tag, className, text = '') =>
  Object.assign(document.createElement(tag), { className, textContent: text });
const checkmark = '<svg class="check" viewBox="0 0 16 16" role="img" aria-label="Current account"><path d="M3 8.5l3.5 3.5L13 4.5"/></svg>';
let editing = false;
let usageError = '';
let showUsage = true;
let showWeek = true;

function until(iso) {
  const mins = Math.ceil((new Date(iso) - Date.now()) / 60000);
  const d = Math.floor(mins / 1440), h = Math.floor(mins / 60) % 24, m = mins % 60;
  return d ? d + 'd ' + h + 'h' : h ? h + 'h ' + m + 'm' : m + 'm';
}

function meter(label, limit) {
  const box = el('span', 'meter');
  const reset = limit.resets_at && new Date(limit.resets_at) <= Date.now();
  const used = reset ? 0 : Math.min(100, Math.round(limit.utilization));
  const when = reset ? 'has reset' : limit.resets_at ? 'resets in ' + until(limit.resets_at) : 'not started';
  const bar = el('span', 'bar');
  const fill = el('span', used >= 90 ? 'fill high' : 'fill');
  fill.style.width = used + '%';
  bar.append(fill);
  const head = el('span', 'line split');
  head.append(el('span', '', label + ' ' + used + '%'), el('span', '', when[0].toUpperCase() + when.slice(1)));
  box.append(head, bar);
  if (limit.resets_at) box.title = 'Reset time: ' + new Date(limit.resets_at).toLocaleString();
  return box;
}

function usageView(usage, isCurrent) {
  if (!usage) return [el('span', 'line', isCurrent ? usageError || 'Send a message in Claude to see usage' : 'Switch and send a message to see usage')];
  const out = [];
  if (usage.five_hour) out.push(meter('Session', usage.five_hour));
  if (showWeek && usage.seven_day) out.push(meter('Week', usage.seven_day));
  if (!usage.five_hour && !usage.seven_day) out.push(el('span', 'line', 'Send a message in Claude to see usage'));
  return out;
}

// The same data claude.ai's usage settings page reads. Unofficial, so it may change.
async function updateUsage() {
  if (!showUsage) return;
  const before = await load();
  const now = await getCookies();
  const id = findCurrent(before.accounts, before.activeId, now);
  const org = valueOf(now, 'lastActiveOrg');
  if (!id || !org) return;
  try {
    const res = await fetch('https://claude.ai/api/organizations/' + encodeURIComponent(org) + '/usage', { credentials: 'include' });
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    const { accounts } = await load();
    if (!accounts[id]) return;
    accounts[id].usage = { five_hour: data.five_hour, seven_day: data.seven_day, at: Date.now() };
    await chrome.storage.local.set({ accounts });
    usageError = '';
  } catch {
    usageError = 'Couldn’t load usage';
  }
  await render();
}

// Every delete asks twice. The third click does it; waiting a few seconds cancels.
function askTwice(button, action) {
  const label = button.textContent;
  let step = 0, timer;
  button.onclick = e => {
    if (e.detail > 1) return; // a double-click must not skip a question
    clearTimeout(timer);
    if (++step === 3) return run(action);
    button.textContent = step === 1 ? 'Delete?' : 'Really delete?';
    timer = setTimeout(() => { step = 0; button.textContent = label; }, 4000);
  };
}

async function render() {
  const { accounts, activeId } = await load();
  const now = await getCookies();
  const current = findCurrent(accounts, activeId, now);
  if (current && current !== activeId) await chrome.storage.local.set({ activeId: current });
  const signedIn = Boolean(valueOf(now, 'sessionKey'));
  const unsaved = signedIn && !current;

  $('status').textContent = current ? 'Signed in as ' + accounts[current].name
    : unsaved ? 'This account isn’t saved yet' : 'Not signed in';
  $('saveForm').hidden = !unsaved;

  const { usageByOrg = {} } = await chrome.storage.local.get('usageByOrg');
  // Use whichever reading is newer and actually has numbers.
  const latest = (a, isCurrent) => [a.usage, usageByOrg[valueOf(isCurrent ? now : a.cookies, 'lastActiveOrg')]]
    .filter(u => u && (u.five_hour || u.seven_day))
    .sort((x, y) => y.at - x.at)[0];

  const ids = await ordered(accounts);
  const rows = ids.map((id, index) => {
    const a = accounts[id];
    const row = el('div', 'row');
    row.draggable = !editing;
    row.ondragstart = e => e.dataTransfer.setData('text/plain', id);
    row.ondragover = e => { e.preventDefault(); row.classList.add('over'); };
    row.ondragleave = () => row.classList.remove('over');
    row.ondrop = e => {
      e.preventDefault();
      const from = ids.indexOf(e.dataTransfer.getData('text/plain'));
      if (from < 0) return;
      const next = [...ids];
      next.splice(index, 0, ...next.splice(from, 1));
      run(async () => { await chrome.storage.local.set({ order: next }); await render(); });
    };
    const pick = el('button', 'pick');
    const info = el('span', 'info');
    info.append(el('span', 'name', a.name), ...(showUsage ? usageView(latest(a, id === current), id === current) : []));
    pick.append(el('span', 'avatar', [...a.name][0].toUpperCase()), info);
    if (!editing) pick.insertAdjacentHTML('beforeend', id === current ? checkmark : '<span class="check"></span>');
    pick.onclick = () => {
      if (editing || id === current) return;
      if (unsaved) return say('Save this account first, so you don’t lose it.');
      choose(id);
    };
    if (!editing && index < 9) { // shortcut sits on the name line, clear of the usage bars
      const title = el('span', 'split');
      info.firstChild.replaceWith(title);
      title.append(el('span', 'name', a.name), el('span', 'key', '⌥' + (index + 1)));
    }
    row.append(pick);
    if (editing) {
      const del = el('button', 'remove', 'Remove');
      del.setAttribute('aria-label', 'Remove ' + a.name);
      askTwice(del, async () => {
        delete accounts[id];
        await chrome.storage.local.set({ accounts });
        await render();
      });
      row.append(del);
    }
    return row;
  });
  if (!rows.length) editing = false;
  $('weekRow').hidden = !showUsage;
  $('edit').hidden = !rows.length;
  $('edit').textContent = editing ? 'Done' : 'Edit';
  if (!rows.length) rows.push(el('p', 'empty', signedIn
    ? 'No saved accounts. Name this one below.'
    : 'No saved accounts. Sign in to claude.ai, then open this again.'));
  $('list').replaceChildren(...rows);
}

const run = fn => fn().catch(e => say('Something went wrong: ' + e.message));

const choose = id => run(async () => {
  say('Switching…');
  await switchTo(id);
  window.close();
});

document.addEventListener('keydown', e => {
  const n = /^Digit([1-9])$/.exec(e.code)?.[1];
  if (!n || !e.altKey || e.metaKey || e.ctrlKey) return;
  e.preventDefault();
  run(async () => {
    const { accounts, activeId } = await load();
    const current = findCurrent(accounts, activeId, await getCookies());
    const id = (await ordered(accounts))[n - 1];
    if (!id || id === current) return;
    if (!current && valueOf(await getCookies(), 'sessionKey')) return say('Save this account first, so you don’t lose it.');
    choose(id);
  });
});

$('saveForm').onsubmit = e => (e.preventDefault(), run(async () => {
  const name = $('name').value.trim();
  const cookies = await getCookies();
  if (!name) return say('Type a name first.');
  if (!valueOf(cookies, 'sessionKey')) return say('Sign in to claude.ai first.');
  const { accounts } = await load();
  accounts[name] = { name, cookies };
  await chrome.storage.local.set({ accounts, activeId: name });
  $('name').value = '';
  say('');
  await render();
  await updateUsage();
}));

$('edit').onclick = () => { editing = !editing; run(render); };

$('add').onclick = () => run(async () => {
  const { accounts } = await load();
  const session = valueOf(await getCookies(), 'sessionKey');
  await refreshActive();
  const fresh = (await load()).accounts;
  if (session && !Object.values(fresh).some(a => valueOf(a.cookies, 'sessionKey') === session)) {
    return say('Save this account first, so you don’t lose it.');
  }
  await clearCookies(); // removes it locally, without logging out on the server
  await chrome.storage.local.set({ activeId: null });
  await reloadClaude('https://claude.ai/login');
  window.close();
});

$('week').onchange = () => run(async () => {
  showWeek = $('week').checked;
  await chrome.storage.local.set({ showWeek });
  await render();
});

$('chatBar').onchange = () => run(async () => {
  await chrome.storage.local.set({ showBar: $('chatBar').checked });
});

$('usage').onchange = () => run(async () => {
  showUsage = $('usage').checked;
  await chrome.storage.local.set({ showUsage });
  await render();
  await updateUsage();
});

run(async () => {
  showUsage = (await chrome.storage.local.get('showUsage')).showUsage ?? true;
  $('usage').checked = showUsage;
  showWeek = (await chrome.storage.local.get('showWeek')).showWeek ?? true;
  $('week').checked = showWeek;
  $('chatBar').checked = (await chrome.storage.local.get('showBar')).showBar ?? true;
  await render();
  await updateUsage();
});
