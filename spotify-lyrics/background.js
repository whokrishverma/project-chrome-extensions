// Hub: relays "now playing" state from the Spotify tab (reader) to the lyrics
// window on every other tab (overlays), fetches lyrics from LRCLIB (no CORS
// problems from the service worker), and handles the toolbar button / shortcut.

const SPOTIFY = 'https://open.spotify.com/';
const VIS_KEY = 'lfsVisible';

// ---------------- toggle (global: shows/hides in every tab) ----------------
async function toggle() {
  const cur = (await chrome.storage.local.get(VIS_KEY))[VIS_KEY];
  await chrome.storage.local.set({ [VIS_KEY]: !cur });
}
chrome.commands.onCommand.addListener((c) => { if (c === 'toggle-lyrics') toggle(); });

// ---------------- keep every tab equipped ----------------
// The panel lives inside web pages, so each tab needs the script. Besides the
// manifest, inject whenever the extension is installed/updated/started and
// whenever a tab is activated or finishes loading (covers tabs that were open
// before an update, restored sessions and tabs the browser had put to sleep).
const WEB = /^https?:/i;
async function ensureInjected(tabId, url) {
  if (!url || !WEB.test(url)) return; // browser-internal pages can't be scripted
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
  } catch (e) { /* restricted page (web store, PDF viewer, etc.) */ }
}
async function injectAll() {
  const tabs = await chrome.tabs.query({ url: ['http://*/*', 'https://*/*'] });
  for (const tab of tabs) {
    try {
      if (tab.url.startsWith(SPOTIFY)) {
        await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['hook.js'], world: 'MAIN' });
      }
    } catch (e) {}
    ensureInjected(tab.id, tab.url);
  }
}
chrome.runtime.onInstalled.addListener(injectAll);
chrome.runtime.onStartup.addListener(injectAll);
chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  try { const t = await chrome.tabs.get(tabId); ensureInjected(tabId, t.url); } catch (e) {}
});
chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
  if (info.status === 'complete') ensureInjected(tabId, tab.url);
});

// ---------------- state relay over long-lived ports ----------------
const ports = new Set();
const readers = new Map(); // port -> { np, pos }
let active = null;         // reader port currently driving the overlays
let pipOwner = null;       // port whose tab has the pop-out window open

const send = (p, m) => { try { p.postMessage(m); } catch (e) {} };
const broadcast = (m, except) => { for (const p of ports) if (p !== except) send(p, m); };
const snapshot = () => (active && readers.get(active)) || { np: null, pos: null };
function pushActive() {
  const s = snapshot();
  broadcast({ type: 'np', np: s.np });
  if (s.pos) broadcast({ type: 'pos', pos: s.pos });
}

chrome.runtime.onConnect.addListener((port) => {
  ports.add(port);
  const r = port.name === 'reader' ? { np: null, pos: null } : null;
  if (r) readers.set(port, r);

  const s = snapshot();
  send(port, { type: 'np', np: s.np });
  if (s.pos) send(port, { type: 'pos', pos: s.pos });
  if (pipOwner) send(port, { type: 'pip', on: true });

  port.onMessage.addListener((msg) => {
    if (msg.type === 'np' && r) {
      r.np = msg.np;
      if (!active || !readers.has(active)) active = port;
      if (active === port) broadcast({ type: 'np', np: msg.np });
    } else if (msg.type === 'pos' && r) {
      r.pos = msg.pos;
      if (msg.pos.playing && active !== port) { active = port; pushActive(); }
      else {
        if (!active) active = port;
        if (active === port) broadcast({ type: 'pos', pos: msg.pos });
      }
    } else if (msg.type === 'ctl') {
      // playback command from any tab's hover bar -> the Spotify tab that's driving the lyrics
      const target = (active && readers.has(active)) ? active : readers.keys().next().value;
      if (target) send(target, msg);
    } else if (msg.type === 'pip') {
      if (msg.on) pipOwner = port; else if (pipOwner === port) pipOwner = null;
      broadcast({ type: 'pip', on: !!pipOwner }, pipOwner);
    }
  });

  port.onDisconnect.addListener(() => {
    ports.delete(port);
    if (readers.delete(port) && active === port) {
      active = readers.keys().next().value || null;
      pushActive();
    }
    if (pipOwner === port) { pipOwner = null; broadcast({ type: 'pip', on: false }); }
  });
});

// ---------------- one-off requests ----------------
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg.type === 'lrclib') {
    lrclib(msg.track)
      .then((result) => reply({ ok: true, result }))
      .catch((e) => reply({ ok: false, error: String((e && e.message) || e) }));
    return true; // async
  }
  if (msg.type === 'openSpotify') {
    (async () => {
      const found = await chrome.tabs.query({ url: SPOTIFY + '*' });
      if (found.length) {
        await chrome.tabs.update(found[0].id, { active: true });
        await chrome.windows.update(found[0].windowId, { focused: true });
      } else {
        await chrome.tabs.create({ url: SPOTIFY });
      }
      reply({ ok: true });
    })();
    return true;
  }
});

// ---------------- LRCLIB (free, open lyrics database with synced lyrics) ----------------
function parseLrc(s) {
  const out = [];
  for (const raw of String(s).split(/\r?\n/)) {
    const stamps = [...raw.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    if (!stamps.length) continue;
    const text = raw.replace(/\[[^\]]*\]/g, '').trim();
    for (const m of stamps) out.push({ t: Math.round((+m[1] * 60 + +m[2]) * 1000), text });
  }
  return out.sort((a, b) => a.t - b.t);
}

function toResult(i) {
  if (i.instrumental) return { instrumental: true, lines: [], synced: false };
  if (i.syncedLyrics) {
    const lines = parseLrc(i.syncedLyrics);
    if (lines.length) return { lines, synced: true };
  }
  if (i.plainLyrics) {
    return { synced: false, lines: i.plainLyrics.split(/\r?\n/).map((x) => ({ t: 0, text: x.trim() })) };
  }
  return null;
}

const cleanTitle = (s) =>
  s.replace(/\s*[\(\[][^\)\]]*(remaster|live|version|edit|mono|stereo|deluxe|bonus|feat|with|from)[^\)\]]*[\)\]]/ig, '')
   .replace(/\s+-\s+.*(remaster|live|version|edit|mono|stereo|from|single).*$/i, '')
   .trim();

async function lrclib(t) {
  const first = (t.artists || '').split(',')[0].trim();
  const dur = t.duration || null;

  const J = async (path, params) => {
    const u = new URL('https://lrclib.net/api/' + path);
    for (const [k, v] of Object.entries(params)) if (v != null && v !== '') u.searchParams.set(k, v);
    const r = await fetch(u);
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('lrclib ' + r.status);
    return r.json();
  };

  const pick = (arr) => {
    const usable = (Array.isArray(arr) ? arr : [arr]).filter((i) => i && (i.syncedLyrics || i.plainLyrics || i.instrumental));
    if (!usable.length) return null;
    let pool = usable.map((i) => ({ i, d: dur && i.duration ? Math.abs(i.duration - dur) : 0, s: i.syncedLyrics ? 1 : 0 }));
    if (dur) pool = pool.filter((x) => x.d <= 6);
    if (!pool.length) return null;
    pool.sort((a, b) => (a.d > 2) - (b.d > 2) || b.s - a.s || a.d - b.d);
    return toResult(pool[0].i);
  };

  // 1) exact match
  if (dur && t.album) {
    const hit = pick(await J('get', { track_name: t.title, artist_name: first, album_name: t.album, duration: dur }));
    if (hit) return hit;
  }
  // 2) search by title + artist
  let hit = pick(await J('search', { track_name: t.title, artist_name: first }));
  if (hit) return hit;
  // 3) cleaned title (strip "- Remastered 2011", "(feat. …)")
  const ct = cleanTitle(t.title);
  if (ct && ct !== t.title) {
    hit = pick(await J('search', { track_name: ct, artist_name: first }));
    if (hit) return hit;
  }
  // 4) free-text
  return pick(await J('search', { q: `${ct || t.title} ${first}` }));
}
