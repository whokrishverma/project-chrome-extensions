// Pinterest Unstick: turns sticky page headers into normal scrolling content.
(() => {
  const ATTR = "data-unstick-orig";
  let enabled = true;
  let scheduled = false;

  // Keep the top search bar and left nav sticky; they are small and useful.
  function isCoreNav(el, rect) {
    const atTop = rect.top <= 2 && rect.height <= 100 && rect.width > window.innerWidth * 0.5;
    const atLeft = rect.left <= 2 && rect.width <= 110 && rect.height > window.innerHeight * 0.5;
    return atTop || atLeft;
  }

  function unstick() {
    if (!enabled) return;
    const all = document.querySelectorAll("div, header, section, nav");
    for (const el of all) {
      if (el.hasAttribute(ATTR)) continue;
      const cs = getComputedStyle(el);
      if (cs.position !== "sticky") continue;
      const rect = el.getBoundingClientRect();
      if (isCoreNav(el, rect)) continue;
      el.setAttribute(ATTR, el.style.getPropertyValue("position") || "none");
      el.style.setProperty("position", "static", "important");
    }
  }

  function restore() {
    document.querySelectorAll(`[${ATTR}]`).forEach((el) => {
      const orig = el.getAttribute(ATTR);
      if (orig === "none") el.style.removeProperty("position");
      else el.style.setProperty("position", orig);
      el.removeAttribute(ATTR);
    });
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(() => { scheduled = false; unstick(); }, 150);
  }

  // Pinterest is a single-page app, so keep watching for new content.
  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener("resize", schedule);

  chrome.storage.sync.get({ enabled: true }, (r) => {
    enabled = r.enabled;
    if (enabled) unstick();
  });

  chrome.storage.onChanged.addListener((changes) => {
    if (changes.enabled) {
      enabled = changes.enabled.newValue;
      enabled ? unstick() : restore();
    }
  });
})();
