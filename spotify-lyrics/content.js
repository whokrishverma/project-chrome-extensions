// Runs on every tab.
//  - Overlay: the floating lyrics window (all tabs).
//  - Reader:  only on open.spotify.com — reads the player, finds lyrics and
//             publishes them (through background.js) to every overlay.
(() => {
  if (window.__lfsLoaded) {
    let live = false;
    try { live = !!window.__lfsLoaded(); } catch (e) {}
    if (live) return; // a working copy is already running in this page
  }
  window.__lfsLoaded = () => { try { return !!chrome.runtime.id; } catch (e) { return false; } };

  const isSpotify = location.hostname === 'open.spotify.com';
  const GEO_KEY = 'lfsPanel', VIS_KEY = 'lfsVisible', COVER_KEY = 'lfsShowCover', HEADER_KEY = 'lfsShowHeader', FONT_KEY = 'lfsFontPx', MINW_KEY = 'lfsMinW', MINH_KEY = 'lfsMinH', DOCK_KEY = 'lfsDockPos';
  const FONT = `-apple-system,BlinkMacSystemFont,"SF Pro Text","SF Pro Display","LFS Inter","Segoe UI",system-ui,Roboto,"Helvetica Neue",Arial,sans-serif`;

  const CSS = `
  :host{all:initial}
  *{box-sizing:border-box}
  .panel,.dock{--ease:cubic-bezier(.22,1,.36,1);--t2:rgba(255,255,255,.62);--t3:rgba(255,255,255,.34);
    --glass:rgba(30,30,32,.74);-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;font-family:${FONT}}

  /* ---------- panel ---------- */
  .panel{position:fixed;z-index:2147483647;display:flex;flex-direction:column;color:#fff;
    background:var(--glass);-webkit-backdrop-filter:blur(40px) saturate(180%);backdrop-filter:blur(40px) saturate(180%);
    border-radius:18px;overflow:hidden;
    box-shadow:0 30px 70px -12px rgba(0,0,0,.55),0 8px 22px rgba(0,0,0,.28);
    animation:lfsIn .34s var(--ease)}
  .panel::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:4;
    box-shadow:inset 0 0 0 .5px rgba(255,255,255,.18),inset 0 .5px 0 rgba(255,255,255,.12)}
  @keyframes lfsIn{from{opacity:0;transform:scale(.97)}to{opacity:1;transform:none}}
  .panel.pip{position:static;width:100vw!important;height:100vh!important;border-radius:0;box-shadow:none;background:#1c1c1e;animation:none}
  .panel.pip::after{display:none}
  .panel.dragging{user-select:none}

  /* ---------- header ---------- */
  .head{display:flex;align-items:center;gap:12px;padding:14px 12px 8px 14px;cursor:grab;user-select:none;touch-action:none;flex:none}
  .panel.dragging .head{cursor:grabbing}
  .panel.pip .head{cursor:default}
  .cover{width:40px;height:40px;border-radius:8px;background:rgba(255,255,255,.08);object-fit:cover;flex:none;
    box-shadow:0 2px 10px rgba(0,0,0,.35),0 0 0 .5px rgba(255,255,255,.1)}
  .cover:not([src]),.cover[src=""]{visibility:hidden}
  .panel.nocover .cover{display:none}
  .panel.nohead .head{display:none}
  .panel.nohead .scroll:not(.plain){cursor:grab}
  .meta{min-width:0;flex:1}
  .title{font-size:14px;font-weight:600;line-height:1.25;letter-spacing:-.011em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .artist{font-size:12.5px;font-weight:500;color:var(--t2);line-height:1.35;letter-spacing:-.006em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

  /* ---------- buttons (shared by header and hover bar) ---------- */
  .btn{all:unset;box-sizing:border-box;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;
    color:var(--t2);cursor:pointer;flex:none;transition:background .2s var(--ease),color .2s var(--ease),transform .2s var(--ease)}
  .btn:hover{color:#fff;background:rgba(255,255,255,.12)}
  .btn:active{transform:scale(.92);background:rgba(255,255,255,.18)}
  .btn:focus-visible{outline:2px solid rgba(255,255,255,.7);outline-offset:1px}
  .btn svg{width:14px;height:14px;display:block}
  .head .btn{background:rgba(255,255,255,.08)}
  .head .btn:hover{background:rgba(255,255,255,.16)}

  /* ---------- lyrics ---------- */
  .body{position:relative;flex:1;min-height:0;container-type:size}
  .scroll{position:absolute;inset:0;overflow-y:auto;scrollbar-width:none;padding:38cqh 24px 46cqh;
    -webkit-mask-image:linear-gradient(to bottom,transparent 0,#000 14%,#000 86%,transparent 100%);
    mask-image:linear-gradient(to bottom,transparent 0,#000 14%,#000 86%,transparent 100%)}
  .scroll::-webkit-scrollbar{display:none}
  .scroll.plain{padding:18px 24px 40px;-webkit-mask-image:none;mask-image:none}
  .line{font-weight:700;font-size:var(--fs,clamp(18px,7.2cqw,38px));line-height:1.22;letter-spacing:-.022em;margin:0 0 .55em;
    overflow-wrap:break-word;color:var(--t3);transform:scale(.94);transform-origin:left center;
    filter:blur(calc(var(--d,0) * .4px));
    transition:color .45s var(--ease),transform .55s var(--ease),filter .45s var(--ease)}
  .line.past{color:rgba(255,255,255,.26)}
  .line.now{color:#fff;transform:none;filter:none}
  .scroll:hover .line{filter:none}
  .scroll:not(.plain) .line:hover{color:rgba(255,255,255,.72)}
  .scroll:not(.plain) .line.now:hover{color:#fff}
  .scroll.plain .line{font-weight:500;font-size:var(--fsp,clamp(14px,5cqw,19px));line-height:1.4;letter-spacing:-.01em;
    color:rgba(255,255,255,.84);transform:none;filter:none;margin-bottom:.5em}
  .scroll.plain .line.gap{height:.7em;margin:0}
  .panel.dragging .line{transition:none;filter:none}

  /* ---------- status ---------- */
  .status{position:absolute;inset:0;display:none;flex-direction:column;gap:16px;align-items:center;justify-content:center;text-align:center;padding:28px;
    color:var(--t2);font-size:13.5px;font-weight:500;line-height:1.5;letter-spacing:-.006em;pointer-events:none}
  .status.loading .msg::before{content:"";display:inline-block;width:12px;height:12px;margin-right:10px;vertical-align:-2px;border-radius:50%;
    border:2px solid rgba(255,255,255,.22);border-top-color:#fff;animation:lfsSpin .8s linear infinite}
  @keyframes lfsSpin{to{transform:rotate(360deg)}}
  .open{all:unset;box-sizing:border-box;display:none;pointer-events:auto;cursor:pointer;background:#fff;color:#000;font-weight:600;font-size:13px;letter-spacing:-.006em;
    padding:8px 16px;border-radius:999px;transition:transform .2s var(--ease),opacity .2s}
  .open:hover{opacity:.88}
  .open:active{transform:scale(.96)}
  .open:focus-visible{outline:2px solid rgba(255,255,255,.7);outline-offset:2px}
  .status.action .open{display:block}

  /* ---------- resize handles ---------- */
  .rz{position:absolute;z-index:3;touch-action:none}
  .rz.n{top:0;left:16px;right:16px;height:10px;cursor:ns-resize}
  .rz.s{bottom:0;left:16px;right:22px;height:10px;cursor:ns-resize}
  .rz.e{right:0;top:16px;bottom:22px;width:10px;cursor:ew-resize}
  .rz.w{left:0;top:16px;bottom:16px;width:10px;cursor:ew-resize}
  .rz.ne{top:0;right:0;width:16px;height:16px;cursor:nesw-resize}
  .rz.nw{top:0;left:0;width:16px;height:16px;cursor:nwse-resize}
  .rz.sw{bottom:0;left:0;width:16px;height:16px;cursor:nesw-resize}
  .rz.se{bottom:0;right:0;width:24px;height:24px;cursor:nwse-resize}
  .rz.se::after{content:"";position:absolute;right:8px;bottom:8px;width:7px;height:7px;border-right:1.5px solid rgba(255,255,255,.22);border-bottom:1.5px solid rgba(255,255,255,.22);border-radius:0 0 3px 0;transition:border-color .2s}
  .rz.se:hover::after{border-color:rgba(255,255,255,.6)}
  .panel.pip .rz{display:none}

  /* ---------- hover control bar: a floating capsule beside the panel ---------- */
  .dock{position:fixed;left:0;top:0;z-index:2147483647;display:flex;pointer-events:none}
  .dock.show{pointer-events:auto}
  .dock[data-side="bottom"]{padding-top:10px}
  .dock[data-side="top"]{padding-bottom:10px}
  .dock[data-side="left"]{padding-right:10px}
  .dock[data-side="right"]{padding-left:10px}
  .pill{position:relative;display:flex;align-items:center;gap:2px;padding:5px;border-radius:999px;opacity:0;
    background:var(--glass);-webkit-backdrop-filter:blur(40px) saturate(180%);backdrop-filter:blur(40px) saturate(180%);
    box-shadow:0 18px 44px -10px rgba(0,0,0,.55),0 4px 14px rgba(0,0,0,.25);
    transition:opacity .22s var(--ease),transform .34s var(--ease)}
  .pill::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;box-shadow:inset 0 0 0 .5px rgba(255,255,255,.18)}
  .dock[data-o="v"] .pill{flex-direction:column}
  .dock[data-side="bottom"] .pill{transform:translateY(-8px) scale(.96)}
  .dock[data-side="top"] .pill{transform:translateY(8px) scale(.96)}
  .dock[data-side="left"] .pill{transform:translateX(8px) scale(.96)}
  .dock[data-side="right"] .pill{transform:translateX(-8px) scale(.96)}
  .dock.show .pill{opacity:1;transform:none}
  .dock .btn{width:34px;height:34px;color:rgba(255,255,255,.88)}
  .dock .btn svg{width:17px;height:17px}
  .dock .btn.seek svg{width:21px;height:21px}
  .dock .btn.play{width:40px;height:40px}
  .dock .btn.play svg{width:19px;height:19px}
  .dock .btn.quiet{color:var(--t2)}
  .dock .btn:hover{color:#fff}
  .dock .sep{flex:none;width:1px;height:16px;margin:0 5px;background:rgba(255,255,255,.14)}
  .dock[data-o="v"] .sep{width:16px;height:1px;margin:5px 0}
  .panel.pip ~ .dock{display:none}
  @media (prefers-reduced-motion:reduce){.panel,.pill,.line{animation:none!important;transition:none!important}}
  `;

  const ICON_PIP = '<svg viewBox="0 0 16 16" fill="none"><rect x="1.75" y="3" width="12.5" height="10" rx="2.25" stroke="currentColor" stroke-width="1.4"/><rect x="8" y="7.75" width="4.5" height="3.25" rx="1" fill="currentColor"/></svg>';
  const ICON_CLOSE = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4.25 4.25l7.5 7.5M11.75 4.25l-7.5 7.5"/></svg>';
  const ICON_PLAY = '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M5 3.1c0-.6.65-.96 1.15-.64l6.3 4.05c.45.29.45.97 0 1.26l-6.3 4.05c-.5.32-1.15-.04-1.15-.64z"/></svg>';
  const ICON_PAUSE = '<svg viewBox="0 0 16 16" fill="currentColor"><rect x="3.4" y="2.8" width="3.2" height="10.4" rx=".95"/><rect x="9.4" y="2.8" width="3.2" height="10.4" rx=".95"/></svg>';
  const ICON_PREV = '<svg viewBox="0 0 16 16" fill="currentColor"><rect x="2.5" y="3" width="1.9" height="10" rx=".95"/><path d="M13.5 3.7v8.6c0 .6-.65.96-1.15.64L5.9 8.64a.76.76 0 0 1 0-1.28l6.45-4.3c.5-.33 1.15.03 1.15.64z"/></svg>';
  const ICON_NEXT = '<svg viewBox="0 0 16 16" fill="currentColor"><rect x="11.6" y="3" width="1.9" height="10" rx=".95"/><path d="M2.5 3.7v8.6c0 .6.65.96 1.15.64l6.45-4.3a.76.76 0 0 0 0-1.28L3.65 3.06c-.5-.33-1.15.03-1.15.64z"/></svg>';
  const SEEK_ARC = '<path d="M12 5.5A7.5 7.5 0 1 0 19.5 13"/><path d="M12 2.2l3.4 3.3L12 8.8"/>';
  const SEEK_TXT = '<text x="12" y="15.9" font-size="7.2" font-weight="600" text-anchor="middle" fill="currentColor" stroke="none" style="letter-spacing:-.02em" font-family="-apple-system,BlinkMacSystemFont,&quot;SF Pro Text&quot;,&quot;LFS Inter&quot;,system-ui,sans-serif">10</text>';
  const SEEK_ATTR = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"';
  const ICON_FWD = `<svg ${SEEK_ATTR}>${SEEK_ARC}${SEEK_TXT}</svg>`;
  const ICON_BACK = `<svg ${SEEK_ATTR}><g transform="translate(24 0) scale(-1 1)">${SEEK_ARC}</g>${SEEK_TXT}</svg>`;

  // ---------- shared helpers ----------
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const alive = () => { try { return !!chrome.runtime.id; } catch (e) { return false; } };
  async function waitFor(fn, timeout) {
    const end = Date.now() + timeout;
    while (Date.now() < end) { if (fn()) return true; await sleep(250); }
    return !!fn();
  }
  const parseTime = (s) => {
    if (!s) return null;
    const p = s.trim().split(':').map(Number);
    return p.some(isNaN) ? null : p.reduce((a, b) => a * 60 + b, 0);
  };

  // ---------- connection to background hub ----------
  let port = null, wantPort = false, retryT;
  function post(msg) { try { if (port) port.postMessage(msg); } catch (e) {} }
  function connect() {
    if (!wantPort || port || !alive()) return;
    try { port = chrome.runtime.connect({ name: isSpotify ? 'reader' : 'overlay' }); } catch (e) { port = null; return; }
    port.onMessage.addListener(onBg);
    port.onDisconnect.addListener(() => {
      port = null;
      if (wantPort) retryT = setTimeout(connect, 800);
    });
    if (isSpotify) { R.sentAt = 0; if (R.cur) post({ type: 'np', np: R.cur }); }
  }
  function disconnect() {
    wantPort = false; clearTimeout(retryT);
    if (port) { try { port.disconnect(); } catch (e) {} port = null; }
  }

  // =====================================================================
  //                               OVERLAY
  // =====================================================================
  let visible = false, host, root, panel, scrollEl, statusEl, statusMsg, coverEl, titleEl, artistEl;
  let pipWin = null, pipElsewhere = false, dragging = false, showCover = true, showHeader = true, fontPx = 0;
  let MINW = 160, MINH = 120;
  let dockEl = null, dockPlay = null, dockPos = 'bottom', dockHideT = 0, playIconState = null;
  const setDock = (v) => { dockPos = ['top', 'bottom', 'left', 'right'].includes(v) ? v : 'bottom'; };
  function setMin(w, h) {
    const n = (v, lo, hi, d) => { v = Number(v); return v ? Math.min(hi, Math.max(lo, Math.round(v))) : d; };
    MINW = n(w, 100, 800, 160);
    MINH = n(h, 60, 800, 120);
  }
  // `saved` is the shared source of truth (synced across tabs, only changed by the user).
  // `geo` is what's drawn in THIS tab (saved, fitted to this tab's viewport, never written back).
  let saved = { x: null, y: 80, w: 340, h: 460, t: 0 };
  let geo = { x: 0, y: 80, w: 340, h: 460 };
  let np = null, renderedRev = null;
  let posMsg = { p: 0, at: performance.now(), playing: false };
  const ov = { lines: [], synced: false, els: [], active: -2, userScrollUntil: 0 };

  function onBg(msg) {
    if (msg.type === 'np') render(msg.np);
    else if (msg.type === 'pos') { posMsg = { p: msg.pos.p, at: performance.now(), playing: !!msg.pos.playing }; syncPlayIcon(); }
    else if (msg.type === 'ctl') { if (isSpotify) doControl(msg.cmd); }
    else if (msg.type === 'pip') { pipElsewhere = !!msg.on; applyDisplay(); }
  }
  const curPos = () => (posMsg.playing ? posMsg.p + (performance.now() - posMsg.at) / 1000 : posMsg.p);

  let fontBuf = null;
  async function loadFont() {
    try {
      if ([...document.fonts].some((f) => f.family.replace(/["']/g, '') === 'LFS Inter')) return;
      if (!fontBuf) fontBuf = await (await fetch(chrome.runtime.getURL('fonts/Inter.woff2'))).arrayBuffer();
      const ff = new FontFace('LFS Inter', fontBuf, { weight: '100 900' });
      await ff.load();
      document.fonts.add(ff);
    } catch (e) { /* falls back to the system font */ }
  }

  function build() {
    loadFont();
    host = document.createElement('div');
    host.id = 'lfs-host';
    root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `
      <style>${CSS}</style>
      <div class="panel" id="panel">
        <div class="head" id="head">
          <img class="cover" id="cover" alt="">
          <div class="meta"><div class="title" id="title">Lyrics</div><div class="artist" id="artist"></div></div>
          <button class="btn" id="pip" title="Pop out as floating window">${ICON_PIP}</button>
          <button class="btn" id="close" title="Close">${ICON_CLOSE}</button>
        </div>
        <div class="body">
          <div class="scroll" id="scroll"></div>
          <div class="status" id="status"><div class="msg" id="msg"></div><button class="open" id="open">Open Spotify</button></div>
        </div>
        <div class="rz n" data-d="n"></div><div class="rz s" data-d="s"></div><div class="rz e" data-d="e"></div><div class="rz w" data-d="w"></div><div class="rz ne" data-d="ne"></div><div class="rz nw" data-d="nw"></div><div class="rz sw" data-d="sw"></div><div class="rz se" data-d="se"></div>
      </div>
      <div class="dock" id="dock" data-o="h" data-side="bottom"><div class="pill">
        <button class="btn quiet" data-c="close" title="Close">${ICON_CLOSE}</button>
        <span class="sep"></span>
        <button class="btn" data-c="prev" title="Previous song">${ICON_PREV}</button>
        <button class="btn seek" data-c="back" title="Rewind 10 seconds">${ICON_BACK}</button>
        <button class="btn play" data-c="playpause" id="dockPlay" title="Play / pause"></button>
        <button class="btn seek" data-c="fwd" title="Forward 10 seconds">${ICON_FWD}</button>
        <button class="btn" data-c="next" title="Next song">${ICON_NEXT}</button>
      </div></div>`;
    const $ = (id) => root.getElementById(id);
    panel = $('panel'); scrollEl = $('scroll'); statusEl = $('status'); statusMsg = $('msg');
    coverEl = $('cover'); titleEl = $('title'); artistEl = $('artist');
    dockEl = $('dock'); dockPlay = $('dockPlay'); playIconState = null; syncPlayIcon();

    // hover control bar: appears while the pointer is over the panel or the bar itself
    dockEl.addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b) dockCmd(b.dataset.c); });
    [panel, dockEl].forEach((el) => {
      el.addEventListener('mouseenter', () => { clearTimeout(dockHideT); paintDock(); dockEl.classList.add('show'); });
      el.addEventListener('mouseleave', () => { clearTimeout(dockHideT); dockHideT = setTimeout(() => dockEl.classList.remove('show'), 220); });
    });

    $('close').onclick = () => {
      setVisible(false);
      try { chrome.storage.local.set({ [VIS_KEY]: false }); } catch (e) {}
    };
    $('pip').onclick = togglePip;
    $('open').onclick = () => { try { chrome.runtime.sendMessage({ type: 'openSpotify' }); } catch (e) {} };

    // drag (by the header)
    const head = $('head');
    const beginDrag = (el) => (e) => {
      if (e.target.closest('.btn,.open') || pipWin || e.button > 0) return;
      if (el !== head && showHeader) return;
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      beginGesture();
      const sx = e.clientX, sy = e.clientY, ox = geo.x, oy = geo.y;
      el.onpointermove = (ev) => {
        geo.x = clamp(ox + ev.clientX - sx, -(geo.w - 90), Math.max(0, innerWidth - 90));
        geo.y = clamp(oy + ev.clientY - sy, 0, Math.max(0, innerHeight - 50));
        paint();
      };
      el.onpointerup = el.onpointercancel = () => { el.onpointermove = el.onpointerup = el.onpointercancel = null; endGesture(); };
    };
    head.addEventListener('pointerdown', beginDrag(head));
    scrollEl.addEventListener('pointerdown', beginDrag(scrollEl)); // only acts while the header bar is hidden

    // resize (any edge or corner)
    root.querySelectorAll('.rz').forEach((el) => {
      el.addEventListener('pointerdown', (e) => {
        if (pipWin || e.button > 0) return;
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        beginGesture();
        const d = el.dataset.d, sx = e.clientX, sy = e.clientY, o = { ...geo };
        el.onpointermove = (ev) => {
          const dx = ev.clientX - sx, dy = ev.clientY - sy;
          let { x, y, w, h } = o;
          if (d.includes('e')) w = clamp(o.w + dx, MINW, Math.max(MINW, innerWidth - o.x));
          if (d.includes('w')) { const right = o.x + o.w; w = clamp(o.w - dx, MINW, Math.max(MINW, right)); x = right - w; }
          if (d.includes('s')) h = clamp(o.h + dy, MINH, Math.max(MINH, innerHeight - o.y));
          if (d.includes('n')) { const bottom = o.y + o.h; h = clamp(o.h - dy, MINH, Math.max(MINH, bottom)); y = bottom - h; }
          geo = { x, y, w, h };
          paint();
        };
        el.onpointerup = el.onpointercancel = () => { el.onpointermove = el.onpointerup = el.onpointercancel = null; endGesture(); };
      });
    });

    // pause auto-scroll while the user scrolls manually
    const hold = () => (ov.userScrollUntil = performance.now() + 3500);
    scrollEl.addEventListener('wheel', hold, { passive: true });
    scrollEl.addEventListener('touchmove', hold, { passive: true });

    window.addEventListener('resize', () => { if (!pipWin) fit(); });
    // keep the current line centred while the window is resized
    new ResizeObserver(() => { if (ov.active >= 0) centerOn(ov.active, false); }).observe(scrollEl);
    document.documentElement.appendChild(host);
    applyCover();
    fit();
    if (!saved.t) commit(); // pin the default so all tabs share it
    render(np);
  }

  function applyCover() {
    if (!panel) return;
    panel.classList.toggle('nocover', !showCover);
    panel.classList.toggle('nohead', !showHeader);
    if (fontPx > 0) {
      panel.style.setProperty('--fs', fontPx + 'px');
      panel.style.setProperty('--fsp', Math.round(fontPx * 0.75) + 'px');
    } else {
      panel.style.removeProperty('--fs');
      panel.style.removeProperty('--fsp');
    }
    panel.style.minWidth = MINW + 'px';
    panel.style.minHeight = MINH + 'px';
    if (!pipWin && !dragging) fit();
    paintDock();
    requestAnimationFrame(() => { if (ov.active >= 0) centerOn(ov.active, false); });
  }

  function paint() {
    if (!panel) return;
    panel.style.left = geo.x + 'px';
    panel.style.top = geo.y + 'px';
    panel.style.width = geo.w + 'px';
    panel.style.height = geo.h + 'px';
    paintDock();
  }

  // ---------- hover control bar ----------
  function syncPlayIcon() {
    if (!dockPlay) return;
    const p = !!posMsg.playing;
    if (p === playIconState) return;
    playIconState = p;
    dockPlay.innerHTML = p ? ICON_PAUSE : ICON_PLAY;
    dockPlay.title = p ? 'Pause' : 'Play';
  }
  function dockCmd(c) {
    if (c === 'close') {
      setVisible(false);
      try { chrome.storage.local.set({ [VIS_KEY]: false }); } catch (e) {}
      return;
    }
    if (c === 'playpause') { posMsg = { p: curPos(), at: performance.now(), playing: !posMsg.playing }; syncPlayIcon(); }
    post({ type: 'ctl', cmd: c });
  }
  // glue the bar to the chosen side of the panel; flip to the opposite side if there's no room
  function paintDock() {
    if (!dockEl || !panel) return;
    const horiz = dockPos === 'top' || dockPos === 'bottom';
    dockEl.dataset.o = horiz ? 'h' : 'v';
    const dw = dockEl.offsetWidth, dh = dockEl.offsetHeight;
    if (!dw || !dh) return;
    const room = { top: geo.y, bottom: innerHeight - (geo.y + geo.h), left: geo.x, right: innerWidth - (geo.x + geo.w) };
    const opp = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };
    let side = dockPos;
    const need = horiz ? dh : dw;
    if (room[side] < need && room[opp[side]] > room[side]) side = opp[side];
    dockEl.dataset.side = side;
    let x, y;
    if (horiz) {
      x = clamp(geo.x + geo.w / 2 - dw / 2, 0, Math.max(0, innerWidth - dw));
      y = side === 'top' ? geo.y - dh : geo.y + geo.h;
    } else {
      y = clamp(geo.y + geo.h / 2 - dh / 2, 0, Math.max(0, innerHeight - dh));
      x = side === 'left' ? geo.x - dw : geo.x + geo.w;
    }
    dockEl.style.left = Math.round(x) + 'px';
    dockEl.style.top = Math.round(y) + 'px';
  }
  // derive this tab's on-screen geometry from the shared one (never writes back)
  function fit() {
    const w = clamp(saved.w, MINW, Math.max(MINW, innerWidth - 8));
    const h = clamp(saved.h, MINH, Math.max(MINH, innerHeight - 8));
    const x0 = saved.x == null ? innerWidth - w - 24 : saved.x;
    geo = {
      w, h,
      x: clamp(x0, -(w - 90), Math.max(0, innerWidth - 90)),
      y: clamp(saved.y, 0, Math.max(0, innerHeight - 50)),
    };
    paint();
  }
  function beginGesture() { dragging = true; panel.classList.add('dragging'); }
  function endGesture() { dragging = false; panel.classList.remove('dragging'); commit(); }
  function commit() {
    saved = { ...geo, t: Date.now() };
    try { chrome.storage.local.set({ [GEO_KEY]: saved }); } catch (e) {}
  }
  // take a geometry change that came from another tab
  function adoptSaved(g) {
    if (!g || (g.t || 0) < (saved.t || 0)) return; // stale echo
    saved = { ...saved, ...g };
    if (!dragging && !pipWin) fit();
  }

  function applyDisplay() {
    if (host) host.style.display = visible && !pipElsewhere ? '' : 'none';
  }

  function setVisible(v) {
    if (v === visible && (!v || host)) return;
    visible = v;
    if (v) {
      if (!host) build();
      wantPort = true;
      connect();
      if (isSpotify) { R.seenKey = ''; R.loadedKey = ''; R.sentAt = 0; }
    } else {
      disconnect();
      if (pipWin) pipWin.close();
    }
    applyDisplay();
  }

  function setStatus(msg, loading, action) {
    if (!statusEl) return;
    statusMsg.textContent = msg || '';
    statusEl.style.display = msg ? 'flex' : 'none';
    statusEl.classList.toggle('loading', !!loading);
    statusEl.classList.toggle('action', !!action);
  }

  // ---------- picture-in-picture (OS-level floating window, stays on top of other apps) ----------
  async function togglePip() {
    if (pipWin) { pipWin.close(); return; }
    if (!window.documentPictureInPicture) { setStatus('Pop-out isn’t supported in this browser.'); return; }
    try {
      pipWin = await window.documentPictureInPicture.requestWindow({ width: geo.w, height: geo.h });
      pipWin.document.body.style.cssText = 'margin:0;background:#1c1c1e;overflow:hidden';
      if (fontBuf) { try { const ff = new pipWin.FontFace('LFS Inter', fontBuf, { weight: '100 900' }); ff.load().then(() => pipWin.document.fonts.add(ff)); } catch (e) {} }
      pipWin.document.body.appendChild(host);
      panel.classList.add('pip');
      post({ type: 'pip', on: true });
      pipWin.addEventListener('pagehide', () => {
        document.documentElement.appendChild(host);
        panel.classList.remove('pip');
        pipWin = null;
        post({ type: 'pip', on: false });
        fit();
      });
    } catch (e) {
      pipWin = null;
      setStatus('Couldn’t open the pop-out window (needs a secure https page).');
    }
  }

  // ---------- rendering lyrics ----------
  function clearLines() {
    ov.lines = []; ov.els = []; ov.active = -2;
    if (scrollEl) scrollEl.textContent = '';
  }

  function render(n) {
    np = n;
    if (!panel) return;
    if (!n) {
      renderedRev = null;
      titleEl.textContent = 'Lyrics'; artistEl.textContent = ''; coverEl.removeAttribute('src');
      clearLines();
      if (isSpotify) setStatus('Connecting…', true);
      else setStatus('Open Spotify in any tab and press play', false, true);
      return;
    }
    if (n.rev === renderedRev) return;
    renderedRev = n.rev;
    titleEl.textContent = n.title || 'Lyrics';
    artistEl.textContent = n.artists || '';
    if (n.cover) coverEl.src = n.cover; else coverEl.removeAttribute('src');

    clearLines();
    if (n.lines && n.lines.length) {
      ov.lines = n.lines; ov.synced = !!n.synced;
      scrollEl.classList.toggle('plain', !ov.synced);
      ov.els = n.lines.map((l) => {
        const d = document.createElement('div');
        d.className = 'line' + (ov.synced ? ' next' : '') + (!ov.synced && !l.text ? ' gap' : '');
        d.textContent = l.text || (ov.synced ? '♪' : '');
        scrollEl.appendChild(d);
        return d;
      });
      scrollEl.scrollTop = 0;
    }
    setStatus(n.status || '', n.loading);
  }

  function updateActive(p) {
    if (!ov.synced || !ov.lines.length || !scrollEl) return;
    const ms = p * 1000 + 150;
    let i = -1;
    for (let k = 0; k < ov.lines.length; k++) { if (ov.lines[k].t <= ms) i = k; else break; }
    if (i === ov.active) return;
    ov.active = i;
    ov.els.forEach((el, k) => {
      el.className = 'line ' + (k < i ? 'past' : k === i ? 'now' : 'next');
      el.style.setProperty('--d', Math.min(Math.abs(k - i), 5));
    });
    centerOn(i, true);
  }
  function centerOn(i, smooth) {
    if (performance.now() < ov.userScrollUntil) return;
    const el = ov.els[i];
    const top = el ? el.offsetTop - scrollEl.clientHeight / 2 + el.offsetHeight / 2 : 0;
    scrollEl.scrollTo({ top: Math.max(0, top), behavior: smooth ? 'smooth' : 'instant' });
  }

  // =====================================================================
  //                         READER (Spotify tab only)
  // =====================================================================
  const R = { seenKey: '', seenAt: 0, loadedKey: '', req: 0, cur: null, sentAt: 0, sentChange: -1, sentPlaying: null, rev: 0 };
  const sp = { auth: {}, captured: new Map() };
  const idWaiters = new Map();
  let idCounter = 0;

  if (isSpotify) {
    window.addEventListener('message', (e) => {
      if (e.source !== window || !e.data || e.data.source !== 'lfs') return;
      const { type, payload } = e.data;
      if (type === 'auth') sp.auth = { ...sp.auth, ...payload };
      if (type === 'lyrics') sp.captured.set(payload.trackId, payload.data);
      if (type === 'ids' && idWaiters.has(payload.reqId)) { idWaiters.get(payload.reqId)(payload.id); idWaiters.delete(payload.reqId); }
      if (type === 'seek' && idWaiters.has(payload.reqId)) { idWaiters.get(payload.reqId)(!!payload.ok); idWaiters.delete(payload.reqId); }
    });
    window.postMessage({ source: 'lfs-cs', type: 'hello' }, window.location.origin);
  }

  function pageId(t) {
    return new Promise((resolve) => {
      const reqId = ++idCounter;
      idWaiters.set(reqId, resolve);
      window.postMessage({ source: 'lfs-cs', type: 'ids', title: t.title, reqId }, window.location.origin);
      setTimeout(() => { if (idWaiters.delete(reqId)) resolve(null); }, 1500);
    });
  }
  function sessionToken() {
    try {
      const el = document.getElementById('session') || document.querySelector('script[data-testid="session"]');
      const j = JSON.parse(el.textContent);
      return j.accessToken ? 'Bearer ' + j.accessToken : null;
    } catch (e) { return null; }
  }
  const getToken = () => sp.auth.authorization || sessionToken();

  function readTrack() {
    const w = document.querySelector('[data-testid="now-playing-widget"]');
    const md = navigator.mediaSession && navigator.mediaSession.metadata;
    const title = (w?.querySelector('[data-testid="context-item-info-title"]')?.textContent || md?.title || '').trim();
    if (!title) return null;
    const artists = [...(w?.querySelectorAll('[data-testid="context-item-info-artist"]') || [])]
      .map((a) => a.textContent.trim()).filter(Boolean).join(', ') || md?.artist || '';
    const m = w?.querySelector('a[href*="/track/"]')?.getAttribute('href')?.match(/\/track\/([A-Za-z0-9]{22})/);
    const cover = w?.querySelector('img')?.src || md?.artwork?.[0]?.src || '';
    const duration = parseTime(document.querySelector('[data-testid="playback-duration"]')?.textContent);
    return { title, artists, id: m ? m[1] : null, cover, album: md?.album || '', duration };
  }

  // playback position: DOM timer text as anchor, interpolated between ticks
  const pos = { base: 0, baseT: performance.now(), lastDom: null, lastChange: 0, playing: false };
  function getPos() {
    const now = performance.now();
    const p = parseTime(document.querySelector('[data-testid="playback-position"]')?.textContent);
    if (p != null && p !== pos.lastDom) {
      const natural = pos.lastDom != null && p === pos.lastDom + 1;
      pos.base = p + (natural ? 0 : 0.3);
      pos.baseT = now;
      pos.lastDom = p;
      pos.lastChange = now;
    }
    const ps = navigator.mediaSession && navigator.mediaSession.playbackState;
    const playing = ps === 'playing' ? true : ps === 'paused' ? false : now - pos.lastChange < 1500;
    if (playing !== pos.playing) {
      if (pos.playing) pos.base += (now - pos.baseT) / 1000; // pausing: freeze
      pos.baseT = now;
      pos.playing = playing;
    }
    return pos.playing ? pos.base + (now - pos.baseT) / 1000 : pos.base;
  }

  // ---- playback controls (driven by the hover bar, executed on the Spotify tab) ----
  const tid = (id) => document.querySelector(`[data-testid="${id}"]`);
  function pageSeek(to) { // ask the page itself (MAIN world) to run Spotify's own "seekto" media handler
    return new Promise((resolve) => {
      const reqId = ++idCounter;
      idWaiters.set(reqId, resolve);
      window.postMessage({ source: 'lfs-cs', type: 'seek', to, reqId }, window.location.origin);
      setTimeout(() => { if (idWaiters.delete(reqId)) resolve(false); }, 600);
    });
  }
  function clickBar(frac) { // fallback: click the progress bar at the wanted spot
    const bar = tid('playback-progressbar');
    if (!bar) return;
    const r = bar.getBoundingClientRect();
    const x = r.left + r.width * clamp(frac, 0, 1), y = r.top + r.height / 2;
    const t = document.elementFromPoint(x, y) || bar;
    const o = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0, buttons: 1, view: window };
    const po = { ...o, pointerId: 1, pointerType: 'mouse', isPrimary: true };
    t.dispatchEvent(new PointerEvent('pointerdown', po));
    t.dispatchEvent(new MouseEvent('mousedown', o));
    t.dispatchEvent(new PointerEvent('pointermove', po));
    t.dispatchEvent(new MouseEvent('mousemove', o));
    t.dispatchEvent(new PointerEvent('pointerup', { ...po, buttons: 0 }));
    t.dispatchEvent(new MouseEvent('mouseup', { ...o, buttons: 0 }));
    t.dispatchEvent(new MouseEvent('click', { ...o, buttons: 0 }));
  }
  async function seekBy(d) {
    const dur = parseTime(tid('playback-duration')?.textContent);
    if (!dur) return;
    const target = clamp(getPos() + d, 0, Math.max(0, dur - 1));
    if (await pageSeek(target)) {
      await sleep(450);
      const now = parseTime(tid('playback-position')?.textContent);
      if (now != null && Math.abs(now - target) <= 3) return; // it worked
    }
    clickBar(target / dur);
  }
  function doControl(cmd) {
    if (cmd === 'playpause') tid('control-button-playpause')?.click();
    else if (cmd === 'next') tid('control-button-skip-forward')?.click();
    else if (cmd === 'prev') tid('control-button-skip-back')?.click();
    else if (cmd === 'fwd') seekBy(10);
    else if (cmd === 'back') seekBy(-10);
  }

  function publish(patch) {
    R.cur = { ...(R.cur || {}), ...patch, rev: `${Date.now()}.${++R.rev}` };
    post({ type: 'np', np: R.cur });
  }

  // ---- source 1: LRCLIB (via background; no auth, synced lyrics) ----
  async function fromLrclib(t) {
    const r = await chrome.runtime.sendMessage({
      type: 'lrclib',
      track: { title: t.title, artists: t.artists, album: t.album, duration: t.duration },
    });
    if (!r) throw new Error('no response');
    if (!r.ok) throw new Error(r.error);
    return r.result;
  }

  // ---- source 2: Spotify's own lyrics endpoint (fallback) ----
  async function searchId(t) {
    const token = getToken();
    if (!token) throw new Error('no-session');
    const first = t.artists.split(',')[0].trim();
    for (const q of [`track:${t.title} artist:${first}`, `${t.title} ${first}`]) {
      try {
        const r = await fetch(`https://api.spotify.com/v1/search?type=track&limit=5&q=${encodeURIComponent(q)}`,
          { headers: { authorization: token } });
        if (!r.ok) continue;
        const items = ((await r.json()).tracks || {}).items || [];
        const hit = items.find((i) => i.name.toLowerCase() === t.title.toLowerCase()) || items[0];
        if (hit) return hit.id;
      } catch (e) {}
    }
    return null;
  }

  function spotifyToResult(data) {
    const L = data && data.lyrics;
    const lines = ((L && L.lines) || []).map((l) => ({ t: Number(l.startTimeMs) || 0, text: (l.words || '').trim() }));
    return { lines, synced: !!L && (L.syncType === 'LINE_SYNCED' || lines.some((l) => l.t > 0)) };
  }

  async function fromSpotify(t) {
    await waitFor(getToken, 2500);
    const token = getToken();
    if (!token) throw new Error('no-session');
    const id = t.id || (await pageId(t)) || (await searchId(t));
    if (!id) return null;
    if (sp.captured.has(id)) return spotifyToResult(sp.captured.get(id));
    const base = `https://spclient.wg.spotify.com/color-lyrics/v2/track/${id}`;
    const qs = 'format=json&vocalRemoval=false&market=from_token';
    const urls = [`${base}?${qs}`];
    if (t.cover) urls.push(`${base}/image/${encodeURIComponent(t.cover)}?${qs}`);
    const headers = { 'app-platform': 'WebPlayer', ...sp.auth, authorization: token, accept: 'application/json' };
    for (const u of urls) {
      try {
        const r = await fetch(u, { headers });
        if (r.ok) return spotifyToResult(await r.json());
      } catch (e) {}
    }
    return null;
  }

  const hasText = (r) => !!r && r.lines.some((l) => l.text && l.text !== '♪');

  async function loadTrack(t) {
    const my = ++R.req;
    const base = { key: R.loadedKey, title: t.title, artists: t.artists, cover: t.cover };
    publish({ ...base, lines: [], synced: false, loading: true, status: 'Finding lyrics…' });

    let res = null, netErr = null;
    if (t.id && sp.captured.has(t.id)) res = spotifyToResult(sp.captured.get(t.id));
    if (!hasText(res)) {
      try { res = await fromLrclib(t); } catch (e) { netErr = e; console.warn('[lyrics-ext] lrclib', e); }
    }
    if (my !== R.req) return;
    if (!hasText(res) && !(res && res.instrumental)) {
      try { res = (await fromSpotify(t)) || res; } catch (e) { console.warn('[lyrics-ext] spotify', e); }
    }
    if (my !== R.req) return;

    if (hasText(res)) publish({ ...base, lines: res.lines, synced: res.synced, loading: false, status: '' });
    else if (res && res.instrumental) publish({ ...base, lines: [], loading: false, status: 'Instrumental' });
    else if (netErr) publish({ ...base, lines: [], loading: false, status: `Couldn’t load lyrics (${netErr.message})` });
    else publish({ ...base, lines: [], loading: false, status: 'No lyrics for this song' });
  }

  function readerTick() {
    const now = performance.now();
    const t = readTrack();
    const key = t ? `${t.title}|${t.artists}|${t.id || ''}` : '';
    if (key !== R.seenKey) { R.seenKey = key; R.seenAt = now; }
    if (key !== R.loadedKey && now - R.seenAt > 250) {
      R.loadedKey = key;
      if (t) loadTrack(t);
      else {
        R.req++;
        publish({ key: '', title: 'Lyrics', artists: '', cover: '', lines: [], synced: false, loading: false, status: 'Play something on Spotify' });
      }
    }
    const p = getPos();
    if (pos.lastChange !== R.sentChange || pos.playing !== R.sentPlaying || now - R.sentAt > 1000) {
      R.sentChange = pos.lastChange; R.sentPlaying = pos.playing; R.sentAt = now;
      post({ type: 'pos', pos: { p, playing: pos.playing } });
    }
  }

  // =====================================================================
  //                               BOOT
  // =====================================================================
  const loop = setInterval(() => {
    if (!alive()) { clearInterval(loop); disconnect(); if (host) host.remove(); return; }
    if (!visible || !host) return;
    if (isSpotify) readerTick();
    updateActive(curPos());
  }, 80);

  (async () => {
    try {
      const st = await chrome.storage.local.get([GEO_KEY, VIS_KEY, COVER_KEY, HEADER_KEY, FONT_KEY, MINW_KEY, MINH_KEY, DOCK_KEY]);
      if (st[GEO_KEY]) saved = { ...saved, ...st[GEO_KEY] };
      showCover = st[COVER_KEY] !== false;
      showHeader = st[HEADER_KEY] !== false;
      fontPx = Number(st[FONT_KEY]) || 0;
      setMin(st[MINW_KEY], st[MINH_KEY]);
      setDock(st[DOCK_KEY]);
      applyCover();
      setVisible(!!st[VIS_KEY]);
      // first run: pin the default position so every tab shares the exact same one
      if (!st[GEO_KEY] && panel) commit();
    } catch (e) {}
  })();

  chrome.storage.onChanged.addListener((ch, area) => {
    if (area !== 'local') return;
    if (ch[GEO_KEY] && ch[GEO_KEY].newValue) adoptSaved(ch[GEO_KEY].newValue);
    if (ch[COVER_KEY]) { showCover = ch[COVER_KEY].newValue !== false; applyCover(); }
    if (ch[HEADER_KEY]) { showHeader = ch[HEADER_KEY].newValue !== false; applyCover(); }
    if (ch[FONT_KEY]) { fontPx = Number(ch[FONT_KEY].newValue) || 0; applyCover(); }
    if (ch[MINW_KEY] || ch[MINH_KEY]) {
      setMin(ch[MINW_KEY] ? ch[MINW_KEY].newValue : MINW, ch[MINH_KEY] ? ch[MINH_KEY].newValue : MINH);
      applyCover();
    }
    if (ch[DOCK_KEY]) { setDock(ch[DOCK_KEY].newValue); applyCover(); }
    if (ch[VIS_KEY]) setVisible(!!ch[VIS_KEY].newValue);
  });

  // re-sync whenever this tab becomes the one you're looking at (covers frozen / restored tabs)
  const resync = async () => {
    if (document.visibilityState !== 'visible' || !alive()) return;
    try {
      const st = await chrome.storage.local.get([GEO_KEY, VIS_KEY, COVER_KEY, HEADER_KEY, FONT_KEY, MINW_KEY, MINH_KEY, DOCK_KEY]);
      adoptSaved(st[GEO_KEY]);
      showCover = st[COVER_KEY] !== false;
      showHeader = st[HEADER_KEY] !== false;
      fontPx = Number(st[FONT_KEY]) || 0;
      setMin(st[MINW_KEY], st[MINH_KEY]);
      setDock(st[DOCK_KEY]);
      applyCover();
      setVisible(!!st[VIS_KEY]);
    } catch (e) {}
  };
  document.addEventListener('visibilitychange', resync);
  window.addEventListener('pageshow', resync);
})();
