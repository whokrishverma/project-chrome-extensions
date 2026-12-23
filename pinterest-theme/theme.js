// Applies the chosen theme as early as possible to avoid a white flash.
(() => {
  const STYLE_ID = "pinterest-unstick-theme";
  const SVG_ID = "pinterest-unstick-svg";
  const SVG_NS = "http://www.w3.org/2000/svg";
  let current = THEMES[0];
  let scanTimer = null;

  const isExact = () => current.kind === "dark-exact";
  const isDarkNow = () => current.kind === "dark-exact";

  // ---------- SVG colour filters used by the "Dark" theme ----------
  function ensureSvg() {
    if (document.getElementById(SVG_ID)) return;
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.id = SVG_ID;
    svg.setAttribute("width", "0");
    svg.setAttribute("height", "0");
    svg.setAttribute("aria-hidden", "true");
    svg.style.cssText = "position:absolute;width:0;height:0;pointer-events:none";
    for (const [id, values] of [["ps-dark", PS_F], ["ps-dark-inv", PS_INV]]) {
      const filter = document.createElementNS(SVG_NS, "filter");
      filter.id = id;
      filter.setAttribute("color-interpolation-filters", "sRGB");
      const m = document.createElementNS(SVG_NS, "feColorMatrix");
      m.setAttribute("type", "matrix");
      m.setAttribute("values", values);
      filter.appendChild(m);
      svg.appendChild(filter);
    }
    document.documentElement.appendChild(svg);
  }

  // ---------- colour helpers ----------
  function parseRgba(value) {
    const m = value && value.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const parts = m[1].split(/[ ,/]+/).filter(Boolean);
    const num = (s) => (String(s).endsWith("%") ? parseFloat(s) / 100 : Number(s));
    const [r, g, b] = parts.slice(0, 3).map(Number);
    const a = parts.length > 3 ? num(parts[3]) : 1;
    if ([r, g, b, a].some((n) => Number.isNaN(n))) return null;
    return { r, g, b, a };
  }

  const isScrimColor = (c) =>
    !!c && c.a >= 0.03 && c.a <= 0.95 && c.r <= 40 && c.g <= 40 && c.b <= 40;

  // Background colour of an element (or ::before/::after), including the colour a running
  // fade (transition or animation) is heading to, so we can act before the first frame.
  function bgOf(el, pseudo) {
    let c = parseRgba(getComputedStyle(el, pseudo || null).backgroundColor);
    if (c && c.a >= 0.03) return c;
    try {
      const anims = pseudo
        ? document.getAnimations().filter((a) => a.effect && a.effect.target === el && a.effect.pseudoElement === pseudo)
        : el.getAnimations().filter((a) => !a.effect || !a.effect.pseudoElement);
      for (const a of anims) {
        for (const k of a.effect.getKeyframes()) {
          if (!k.backgroundColor) continue;
          const p = parseRgba(k.backgroundColor);
          if (p && p.a >= 0.03) c = p;
        }
      }
    } catch (e) {}
    return c;
  }

  // ---------- make every Pinterest red the same source red (-> #E60122 after filter) ----------
  const RED_PROPS = ["background-color", "color", "fill", "stroke"];

  function isRed(value) {
    const c = parseRgba(value);
    if (!c || c.a < 0.9) return false;
    const R = c.r / 255, G = c.g / 255, B = c.b / 255;
    const max = Math.max(R, G, B), min = Math.min(R, G, B);
    const d = max - min;
    if (d === 0) return false;
    const l = (max + min) / 2;
    const s = d / (1 - Math.abs(2 * l - 1));
    let h;
    if (max === R) h = ((G - B) / d) % 6;
    else if (max === G) h = (B - R) / d + 2;
    else h = (R - G) / d + 4;
    h = (h * 60 + 360) % 360;
    return (h <= 14 || h >= 346) && s >= 0.5 && l >= 0.38 && l <= 0.65;
  }

  // Remember the original inline value so restoreAll() can undo any change.
  function setProp(el, prop, val) {
    let orig = {};
    try { orig = JSON.parse(el.getAttribute("data-ps-red") || "{}"); } catch (e) {}
    if (!(prop in orig)) orig[prop] = el.style.getPropertyValue(prop);
    el.style.setProperty(prop, val, "important");
    el.setAttribute("data-ps-red", JSON.stringify(orig));
  }

  function addToken(el, token) {
    const cur = (el.getAttribute("data-ps-scrim") || "").split(" ").filter(Boolean);
    if (!cur.includes(token)) { cur.push(token); el.setAttribute("data-ps-scrim", cur.join(" ")); }
  }

  // ---------- dim layers (search popup, board/pin hover, ...) ----------
  // Pinterest dims things with translucent BLACK. The dark filter would flip that to
  // translucent WHITE (a grey wash), so we flip it to translucent white BEFORE the filter.
  const fixedEls = new Set();
  const hoverSet = new Set();

  function fixScrim(el) {                       // full-screen layers: stay fixed once flipped
    const c = bgOf(el);
    if (!isScrimColor(c)) return;
    const r = el.getBoundingClientRect();
    if (r.width < innerWidth * 0.8 || r.height < innerHeight * 0.6) return;
    if (el.children.length === 0) addToken(el, "self");          // invert via CSS (keeps fades)
    else setProp(el, "background-color", `rgba(255,255,255,${c.a})`);
  }

  // A full-cover layer (fixed/absolute with all four insets = 0) whose RESTING colour is translucent
  // black is a dim layer even while it is hidden (display:none / opacity:0). Flip it now, so it is
  // already correct the instant Pinterest shows it.
  function flipRestingScrim(el, cs) {
    const c = parseRgba(cs.backgroundColor);
    if (!isScrimColor(c)) return;
    if (el.children.length === 0) addToken(el, "self");
    else {
      el.style.setProperty("--ps-a", String(c.a));
      el.setAttribute("data-ps-dim", "");
    }
  }
  const coversAll = (cs) =>
    (cs.position === "fixed" || cs.position === "absolute") &&
    cs.top === "0px" && cs.right === "0px" && cs.bottom === "0px" && cs.left === "0px";

  function evalOverlay(el, anchor) {
    const tag = el.tagName.toLowerCase();
    if (tag === "img" || tag === "video" || tag === "canvas" || tag === "svg") return;
    const own0 = getComputedStyle(el);
    if (coversAll(own0)) flipRestingScrim(el, own0);
    const r = el.getBoundingClientRect();
    if (r.width < 120 || r.height < 120) return;                 // ignore small badges/buttons
    if (getComputedStyle(el).position === "fixed") { fixedEls.add(el); fixScrim(el); return; }
    for (const p of ["::before", "::after"]) {
      if (isScrimColor(bgOf(el, p))) addToken(el, p.slice(2));
    }
    const c = bgOf(el);
    if (!isScrimColor(c)) return;
    if (el.children.length === 0) {
      addToken(el, "self");
    } else if (!hoverSet.has(el)) {
      el.setAttribute("data-ps-hov", el.style.getPropertyValue("background-color"));
      el.style.setProperty("background-color", `rgba(255,255,255,${c.a})`, "important");
      el.__psAnchor = anchor || el.parentElement || el;
      hoverSet.add(el);
    }
  }

  function cleanupHover() {
    for (const el of Array.from(hoverSet)) {
      const a = el.__psAnchor;
      if (el.isConnected && a && a.isConnected && a.matches(":hover")) continue;
      const orig = el.getAttribute("data-ps-hov");
      if (orig) el.style.setProperty("background-color", orig); else el.style.removeProperty("background-color");
      el.removeAttribute("data-ps-hov");
      hoverSet.delete(el);
    }
  }

  function hoverCheck(target, x, y) {
    if (!isDarkNow() || !(target instanceof Element)) return;
    let a = target;
    for (let i = 0; i < 8 && a.parentElement && a.parentElement !== document.body; i++) {
      const r = a.parentElement.getBoundingClientRect();
      if (r.width > 900 || r.height > 900) break;
      a = a.parentElement;
    }
    const list = [a, ...Array.from(a.querySelectorAll("*")).slice(0, 600)];
    for (const el of list) {
      const r = el.getBoundingClientRect();
      if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
      evalOverlay(el, a);
    }
  }

  // Runs right after the page changes and BEFORE the browser paints.
  function syncCheck(root) {
    if (!(root instanceof Element)) return;
    evalOverlay(root, root.parentElement);
    const kids = root.querySelectorAll("*");
    const n = Math.min(kids.length, 200);
    for (let i = 0; i < n; i++) evalOverlay(kids[i], root);
  }

  // ---------- profile picture ring: white -> theme red ----------
  // Big round profile pictures get a white ring (border / shadow / outline / white padding).
  // In the Dark theme that ring is recoloured to the theme red (#E60122 on screen).
  const IMG_SEL = 'img, video, canvas, picture, iframe, [style*="background-image"]:not(:has(img))';
  const AVATAR_RED = "#E60122";
  const whiteish = (c) => !!c && c.a >= 0.5 && c.r >= 230 && c.g >= 230 && c.b >= 230;

  function isCircle(cs, r) {
    const v = String(cs.borderTopLeftRadius || "0");
    const pct = v.endsWith("%") ? parseFloat(v) : (parseFloat(v) / Math.max(1, Math.min(r.width, r.height))) * 100;
    return pct >= 45;
  }

  function fixRing(el, isImg, circle) {
    // elements the page filter's inverse is applied to keep their colour as written;
    // everything else is run through the page filter, so it needs the pre-filter red.
    const color = el.matches(IMG_SEL) ? AVATAR_RED : PS_RED_SOURCE;
    const cs = getComputedStyle(el);
    for (const side of ["top", "right", "bottom", "left"]) {
      if (parseFloat(cs.getPropertyValue(`border-${side}-width`)) > 0 && whiteish(parseRgba(cs.getPropertyValue(`border-${side}-color`)))) {
        setProp(el, `border-${side}-color`, color);
      }
    }
    if (cs.boxShadow && cs.boxShadow !== "none") {
      let changed = false;
      const next = cs.boxShadow.replace(/rgba?\([^)]*\)/g, (m) => {
        const c = parseRgba(m);
        if (!whiteish(c)) return m;
        changed = true;
        return color.startsWith("#")
          ? `rgba(${parseInt(color.slice(1, 3), 16)}, ${parseInt(color.slice(3, 5), 16)}, ${parseInt(color.slice(5, 7), 16)}, ${c.a})`
          : m;
      });
      if (changed) setProp(el, "box-shadow", next);
    }
    if (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0 && whiteish(parseRgba(cs.outlineColor))) {
      setProp(el, "outline-color", color);
    }
    // a white round wrapper around the picture acts as a ring made of padding
    if (!isImg && circle && whiteish(parseRgba(cs.backgroundColor))) setProp(el, "background-color", color);
  }

  function fixAvatars() {
    for (const img of document.body.querySelectorAll("img")) {
      if (img.__psAv) continue;
      const r = img.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;               // not laid out yet: look again later
      img.__psAv = true;
      if (r.width < 64 || r.width > 400 || Math.abs(r.width - r.height) > r.width * 0.1) continue;
      if (!isCircle(getComputedStyle(img), r)) continue;
      let el = img;
      for (let i = 0; i < 4 && el && el !== document.body; i++, el = el.parentElement) {
        const rr = el.getBoundingClientRect();
        if (rr.width > r.width + 48 || rr.height > r.height + 48) break;
        const circle = el === img || isCircle(getComputedStyle(el), rr);
        if (circle) fixRing(el, el === img, circle);
      }
    }
  }

  // ---------- scan for reds + new fixed layers ----------
  function scan() {
    scanTimer = null;
    if (!isDarkNow() || !document.body) return;

    for (const el of fixedEls) {
      if (!el.isConnected) { fixedEls.delete(el); continue; }
      fixScrim(el);
    }

    for (const el of document.body.querySelectorAll("*")) {
      if (el.__psChecked) continue;
      el.__psChecked = true;
      const tag = el.tagName.toLowerCase();
      if (tag === "img" || tag === "video" || tag === "canvas" || tag === "script" || tag === "style") continue;
      const cs = getComputedStyle(el);
      if (cs.position === "fixed") { fixedEls.add(el); fixScrim(el); }
      if (coversAll(cs)) flipRestingScrim(el, cs);
      if (!isExact()) continue;
      const isSvg = el instanceof SVGElement;
      for (const prop of RED_PROPS) {
        if ((prop === "fill" || prop === "stroke") && !isSvg) continue;
        if (!isRed(cs.getPropertyValue(prop))) continue;
        if (prop === "color" && !isSvg && !Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
        setProp(el, prop, PS_RED_SOURCE);
        if (prop === "background-color") {
          const r = el.getBoundingClientRect();
          if (r.width >= 20 && r.height >= 20 && r.width <= 600 && r.height <= 200) el.setAttribute("data-ps-redbg", "");
        }
      }
    }
    if (isExact()) fixAvatars();
  }

  function restoreAll() {
    hoverSet.forEach((el) => { el.__psAnchor = null; });
    cleanupHover();
    document.querySelectorAll("[data-ps-scrim]").forEach((el) => el.removeAttribute("data-ps-scrim"));
    document.querySelectorAll("[data-ps-dim]").forEach((el) => { el.removeAttribute("data-ps-dim"); el.style.removeProperty("--ps-a"); });
    document.querySelectorAll("[data-ps-red]").forEach((el) => {
      try {
        const orig = JSON.parse(el.getAttribute("data-ps-red"));
        for (const prop in orig) {
          if (orig[prop]) el.style.setProperty(prop, orig[prop]);
          else el.style.removeProperty(prop);
        }
      } catch (e) {}
      el.removeAttribute("data-ps-red");
      el.removeAttribute("data-ps-redbg");
    });
    document.querySelectorAll("*").forEach((n) => { n.__psChecked = false; n.__psAv = false; });
  }

  function scheduleScan() {
    if (scanTimer || !isDarkNow()) return;
    scanTimer = setTimeout(scan, 200);
  }

  function apply(id) {
    const wasDark = isDarkNow();
    current = THEMES.find((t) => t.id === id) || THEMES[0];
    if (isExact()) ensureSvg();
    let el = document.getElementById(STYLE_ID);
    if (!el) {
      el = document.createElement("style");
      el.id = STYLE_ID;
      (document.head || document.documentElement).appendChild(el);
    }
    el.textContent = buildThemeCSS(current);
    if (wasDark && !isDarkNow()) restoreAll();
    if (isDarkNow()) {
      document.querySelectorAll("*").forEach((n) => { n.__psChecked = false; n.__psAv = false; });
      scheduleScan();
    }
  }

  // The chosen theme is kept in storage; the on/off switch decides whether it is applied.
  let chosenTheme = "default";
  let themesOn = true;
  let scrollbarOn = false;
  const SB_ID = "pinterest-unstick-scrollbar";

  // Dark scrollbar on its own, without the rest of the theme. scrollbar-color is inherited, so
  // setting it on every element covers the page scrollbar and all inner scrollers (feeds, popups,
  // menus, modals, text boxes). Skipped while a dark theme is active, because that theme already
  // styles scrollbars and its page filter would invert these colours.
  function updateScrollbar() {
    let el = document.getElementById(SB_ID);
    if (!(scrollbarOn && !isDarkNow())) { if (el) el.remove(); return; }
    if (!el) {
      el = document.createElement("style");
      el.id = SB_ID;
      (document.head || document.documentElement).appendChild(el);
    }
    el.textContent = "*, html, body { scrollbar-color: #5c5c5c #000000 !important; }";
  }

  // ---------- search bar border ----------
  // A theme's page filter changes every colour, so we paint the border with the colour that the
  // filter turns into the wanted one (the closest reachable colour, where it is out of range).
  const SEARCH_ID = "pinterest-unstick-searchborder";
  const SEARCH_COLOR = [0x0b, 0x43, 0x81];
  let searchBorderOn = false;
  let searchTimer = null;

  function inv3(m) {
    const cof = (r, s) => {
      const a = [0, 1, 2].filter((x) => x !== r), b = [0, 1, 2].filter((x) => x !== s);
      return m[a[0]][b[0]] * m[a[1]][b[1]] - m[a[0]][b[1]] * m[a[1]][b[0]];
    };
    const d = m[0][0] * cof(0, 0) - m[0][1] * cof(0, 1) + m[0][2] * cof(0, 2);
    return [0, 1, 2].map((i) => [0, 1, 2].map((j) => (((i + j) % 2 ? -1 : 1) * cof(j, i)) / d));
  }
  // The page filter of the current theme as { M (3x3), off (3) }, or null when there is none.
  function pageFilter() {
    if (current.kind === "dark-exact") {
      const v = PS_F.trim().split(/\s+/).map(Number);
      return { M: [0, 1, 2].map((i) => v.slice(i * 5, i * 5 + 3)), off: [0, 1, 2].map((i) => v[i * 5 + 4]) };
    }
    return null;
  }
  function searchBorderColor() {
    const t = SEARCH_COLOR.map((v) => v / 255);
    const F = pageFilter();
    let p = t;
    if (F) {
      const I = inv3(F.M);
      p = I.map((r) => r[0] * (t[0] - F.off[0]) + r[1] * (t[1] - F.off[1]) + r[2] * (t[2] - F.off[2]));
    }
    const [r, g, b] = p.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255));
    return `rgb(${r}, ${g}, ${b})`;
  }

  // Finds the rounded search "pill" around every search input and tags it.
  const SEARCH_INPUTS = [
    'input[type="search"]', 'input[name="searchBoxInput"]', 'input[id*="search" i]',
    'input[placeholder*="search" i]', 'input[aria-label*="search" i]',
    '[data-test-id*="search-box" i] input', '[role="search"] input[type="text"]'
  ].join(",");
  function findPill(input) {
    let el = input, best = null;
    for (let i = 0; i < 6 && el && el !== document.body; i++, el = el.parentElement) {
      const cs = getComputedStyle(el);
      const rad = Math.max(parseFloat(cs.borderTopLeftRadius) || 0, parseFloat(cs.borderTopRightRadius) || 0);
      const r = el.getBoundingClientRect();
      if (r.height > 90) break;
      if (rad >= 12 && r.height >= 28) best = el;
      if (best && el !== best) break;           // stop at the first rounded layer found
    }
    return best || input;
  }
  function scanSearch() {
    searchTimer = null;
    if (!searchBorderOn || !document.body) return;
    for (const input of document.querySelectorAll(SEARCH_INPUTS)) {
      if (input.type === "hidden" || input.type === "checkbox" || input.type === "radio") continue;
      const r = input.getBoundingClientRect();
      if (r.width < 40 || r.height < 10) continue;
      const pill = findPill(input);
      if (!pill.hasAttribute("data-ps-search")) pill.setAttribute("data-ps-search", "");
    }
  }
  function scheduleSearch() {
    if (searchTimer || !searchBorderOn) return;
    searchTimer = setTimeout(scanSearch, 250);
  }
  function updateSearchBorder() {
    let el = document.getElementById(SEARCH_ID);
    if (!searchBorderOn) {
      if (el) el.remove();
      document.querySelectorAll("[data-ps-search]").forEach((n) => n.removeAttribute("data-ps-search"));
      return;
    }
    if (!el) {
      el = document.createElement("style");
      el.id = SEARCH_ID;
      (document.head || document.documentElement).appendChild(el);
    }
    const c = searchBorderColor();
    el.textContent = `
      /* only while the search bar is active (clicked / typing), never at rest or on hover */
      [data-ps-search]:focus-within {
        border-color: ${c} !important;
        outline: 2px solid ${c} !important;
        outline-offset: -2px !important;
        box-shadow: none !important;
      }
    `;
    scanSearch();
  }
  new MutationObserver(scheduleSearch).observe(document.documentElement, { childList: true, subtree: true });
  addEventListener("focusin", scheduleSearch, true);

  const refresh = () => { apply(themesOn ? chosenTheme : "default"); updateScrollbar(); updateSearchBorder(); };
  chrome.storage.sync.get({ theme: "default", themesEnabled: true, scrollbarEnabled: false, searchBorderEnabled: false }, (r) => {
    chosenTheme = r.theme;
    themesOn = r.themesEnabled;
    scrollbarOn = r.scrollbarEnabled;
    searchBorderOn = r.searchBorderEnabled;
    refresh();
  });
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.theme) chosenTheme = changes.theme.newValue;
    if (changes.themesEnabled) themesOn = changes.themesEnabled.newValue;
    if (changes.scrollbarEnabled) scrollbarOn = changes.scrollbarEnabled.newValue;
    if (changes.searchBorderEnabled) searchBorderOn = changes.searchBorderEnabled.newValue;
    if (changes.theme || changes.themesEnabled || changes.scrollbarEnabled || changes.searchBorderEnabled) refresh();
  });

  // slow path: debounced scan
  new MutationObserver(scheduleScan).observe(document.documentElement, {
    childList: true, subtree: true, attributes: true, attributeFilter: ["class"]
  });
  addEventListener("focusin", scheduleScan, true);
  addEventListener("click", scheduleScan, true);

  // fast path: pre-paint checks (microtask after any DOM / class / style change)
  new MutationObserver((muts) => {
    if (!isDarkNow()) return;
    let budget = 300;
    for (const m of muts) {
      if (m.type === "childList") {
        for (const node of m.addedNodes) { if (node.nodeType === 1 && budget-- > 0) syncCheck(node); }
      } else if (m.target instanceof Element && budget-- > 0) {
        evalOverlay(m.target, m.target.parentElement);
      }
    }
  }).observe(document.documentElement, {
    childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style"]
  });

  // fades: fire at the very start of a transition / animation, before the first frame
  const onFade = (e) => {
    if (!isDarkNow() || !(e.target instanceof Element)) return;
    if (e.propertyName && !/background/.test(e.propertyName)) return;
    if (e.pseudoElement) {
      const r = e.target.getBoundingClientRect();
      if (r.width >= 120 && r.height >= 120 && isScrimColor(bgOf(e.target, e.pseudoElement))) addToken(e.target, e.pseudoElement.slice(2));
    } else {
      evalOverlay(e.target, e.target.parentElement);
    }
  };
  addEventListener("transitionrun", onFade, true);
  addEventListener("animationstart", onFade, true);

  // hover
  addEventListener("mouseover", (e) => {
    cleanupHover();
    const { target, clientX: x, clientY: y } = e;
    hoverCheck(target, x, y);
    setTimeout(() => hoverCheck(target, x, y), 120);
    setTimeout(() => hoverCheck(target, x, y), 320);
  }, true);
  addEventListener("mouseout", () => setTimeout(cleanupHover, 0), true);
})();
