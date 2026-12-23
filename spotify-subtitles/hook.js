// Runs inside the Spotify page (MAIN world). Watches the player's own requests
// so we can reuse its session for the lyrics endpoint and read lyrics responses.
(() => {
  if (window.__lfsHooked) return;
  window.__lfsHooked = true;

  const KEEP = ['authorization', 'client-token', 'app-platform', 'spotify-app-version'];
  const store = {};
  const send = (type, payload) =>
    window.postMessage({ source: 'lfs', type, payload }, window.location.origin);

  const toObj = (h) => {
    const o = {};
    if (!h) return o;
    try {
      if (typeof Headers !== 'undefined' && h instanceof Headers) h.forEach((v, k) => (o[k.toLowerCase()] = v));
      else if (Array.isArray(h)) h.forEach(([k, v]) => (o[String(k).toLowerCase()] = v));
      else Object.keys(h).forEach((k) => (o[k.toLowerCase()] = h[k]));
    } catch (e) {}
    return o;
  };

  // remember Spotify's own media-session handlers so the extension can ask the page to seek
  const msHandlers = {};
  try {
    const ms = navigator.mediaSession;
    const origSet = ms.setActionHandler.bind(ms);
    ms.setActionHandler = function (action, handler) { msHandlers[action] = handler; return origSet(action, handler); };
  } catch (e) {}

  const origFetch = window.fetch;
  window.fetch = function (input, init) {
    const p = origFetch.apply(this, arguments);
    try {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : (input && input.url) || '';

      if (/spotify\.com/.test(url)) {
        const h = { ...toObj(input && input.headers), ...toObj(init && init.headers) };
        let changed = false;
        KEEP.forEach((k) => {
          if (!h[k] || store[k] === h[k]) return;
          if (k === 'authorization' && !/^Bearer /i.test(h[k])) return;
          store[k] = h[k]; changed = true;
        });
        if (changed && store.authorization) send('auth', { ...store });
      }

      const m = url.match(/color-lyrics\/v2\/track\/([A-Za-z0-9]{22})/);
      if (m) {
        p.then((r) => {
          if (r && r.ok) r.clone().json().then((data) => send('lyrics', { trackId: m[1], data })).catch(() => {});
        }).catch(() => {});
      }
    } catch (e) {}
    return p;
  };

  // also catch XHR-based requests
  try {
    const open = XMLHttpRequest.prototype.open;
    const setH = XMLHttpRequest.prototype.setRequestHeader;
    XMLHttpRequest.prototype.open = function (m, u) { this.__lfsUrl = String(u); return open.apply(this, arguments); };
    XMLHttpRequest.prototype.setRequestHeader = function (k, v) {
      try {
        const lk = String(k).toLowerCase();
        if (KEEP.includes(lk) && /spotify\.com/.test(this.__lfsUrl || '') && store[lk] !== v) {
          if (lk !== 'authorization' || /^Bearer /i.test(v)) {
            store[lk] = v;
            if (store.authorization) send('auth', { ...store });
          }
        }
      } catch (e) {}
      return setH.apply(this, arguments);
    };
  } catch (e) {}

  // ---- find the current track id from Spotify's own React props ----
  const URI = /spotify:track:([A-Za-z0-9]{22})/;
  const HREF = /\/track\/([A-Za-z0-9]{22})/;
  function scan(o, title, out, depth, seen) {
    if (!o || typeof o !== 'object' || depth > 5 || seen.has(o)) return;
    if (o instanceof Node || o === window) return;
    seen.add(o);
    let keys;
    try { keys = Object.keys(o).slice(0, 60); } catch (e) { return; }
    let id = null, name = null;
    for (const k of keys) {
      let v; try { v = o[k]; } catch (e) { continue; }
      if (typeof v === 'string') {
        if (!id) { const m = v.match(URI) || (k === 'href' || k === 'url' ? v.match(HREF) : null); if (m) id = m[1]; }
        if (k === 'name' || k === 'title') name = v;
      }
    }
    if (id) out.push({ id, score: name && title && name.toLowerCase() === title.toLowerCase() ? 2 : 1 });
    for (const k of keys) {
      let v; try { v = o[k]; } catch (e) { continue; }
      if (v && typeof v === 'object') scan(v, title, out, depth + 1, seen);
    }
  }
  function findTrackId(title) {
    const w = document.querySelector('[data-testid="now-playing-widget"]');
    if (!w) return null;
    const els = [w, ...Array.from(w.querySelectorAll('*')).slice(0, 120)];
    const out = [], seen = new WeakSet();
    for (const el of els) {
      const key = Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
      if (!key) continue;
      let f = el[key], hops = 0;
      while (f && hops++ < 30) {
        scan(f.memoizedProps, title, out, 0, seen);
        if (f.memoizedProps && f.memoizedProps.children) scan(f.memoizedProps.children, title, out, 3, seen);
        f = f.return;
      }
      if (out.some((x) => x.score === 2)) break;
    }
    out.sort((a, b) => b.score - a.score);
    return out.length ? out[0].id : null;
  }

  window.addEventListener('message', (e) => {
    if (e.source !== window || !e.data || e.data.source !== 'lfs-cs') return;
    if (e.data.type === 'hello' && store.authorization) send('auth', { ...store });
    if (e.data.type === 'seek') {
      let ok = false;
      try {
        if (typeof msHandlers.seekto === 'function') { msHandlers.seekto({ action: 'seekto', seekTime: e.data.to }); ok = true; }
      } catch (err) {}
      send('seek', { reqId: e.data.reqId, ok });
    }
    if (e.data.type === 'ids') {
      let id = null;
      try { id = findTrackId(e.data.title); } catch (err) {}
      send('ids', { reqId: e.data.reqId, id });
    }
  });
})();
