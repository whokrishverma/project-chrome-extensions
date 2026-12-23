// Isolated-world content script. Injects inject.js into the page context,
// listens for the messages it posts, enriches them with problem metadata
// (fetched from LeetCode's GraphQL API), and forwards everything to the
// background service worker for the actual GitHub sync.

(function () {
  console.log("[LeetPush] content script loaded on", location.href);

  const script = document.createElement("script");
  script.src = chrome.runtime.getURL("src/inject.js");
  script.onload = function () {
    this.remove();
  };
  (document.head || document.documentElement).appendChild(script);

  window.addEventListener("message", async (event) => {
    if (event.source !== window) return;
    const msg = event.data;
    if (!msg || msg.source !== "leetpush-inject") return;

    if (msg.type === "ACCEPTED_SUBMISSION") {
      console.log("[LeetPush] content-script received ACCEPTED_SUBMISSION", msg.payload);
      try {
        const meta = await fetchProblemMetadata(msg.payload.slug);
        console.log("[LeetPush] fetched problem metadata", meta);
        chrome.runtime.sendMessage(
          { type: "SYNC_SOLUTION", payload: { ...msg.payload, ...meta } },
          (res) => {
            if (chrome.runtime.lastError) {
              console.error("[LeetPush] sendMessage error", chrome.runtime.lastError.message);
              showToast({
                kind: "err",
                title: "Can’t reach LeetPush",
                message: "Reload this page to reconnect the extension.",
                duration: 8000,
              });
              return;
            }
            console.log("[LeetPush] background responded", res);
            const quoted = `“${meta.title}”`;
            if (!res || !res.ok) {
              showToast({
                kind: "err",
                title: "Sync failed",
                message: String((res && res.error) || "Unknown error.").slice(0, 220),
                duration: 8000,
              });
            } else if (res.result === "skipped") {
              showToast({
                kind: "info",
                title: "Auto-sync is off",
                message: "Turn it on in LeetPush settings to push accepted solutions.",
                duration: 5000,
              });
            } else if (res.result === "unchanged") {
              showToast({ kind: "ok", title: "Already up to date", message: quoted });
            } else {
              showToast({ kind: "ok", title: "Synced to GitHub", message: quoted });
            }
          }
        );
      } catch (err) {
        console.error("[LeetPush] failed to gather metadata", err);
        const stale = /context invalidated/i.test(String(err && err.message));
        showToast({
          kind: "err",
          title: stale ? "Can’t reach LeetPush" : "Couldn’t read problem details",
          message: stale ? "Reload this page to reconnect the extension." : String(err.message || err),
          duration: 8000,
        });
      }
    }
  });

  async function fetchProblemMetadata(slug) {
    const query = {
      query: `
        query questionData($titleSlug: String!) {
          question(titleSlug: $titleSlug) {
            questionId
            questionFrontendId
            title
            titleSlug
            difficulty
            content
            topicTags { name }
          }
        }
      `,
      variables: { titleSlug: slug },
    };

    const res = await fetch("https://leetcode.com/graphql", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(query),
    });
    const json = await res.json();
    const q = json.data.question;
    return {
      questionNumber: q.questionFrontendId,
      title: q.title,
      titleSlug: q.titleSlug,
      difficulty: q.difficulty,
      contentHtml: q.content,
      tags: q.topicTags.map((t) => t.name),
    };
  }

  // On-page toast. Styled to match the extension's popup and settings
  // (charcoal surface, status-colored edge). Always dark so it reads on
  // both LeetCode themes. Inline !important styles keep the host page's
  // CSS from interfering.
  const TOAST_COLORS = { ok: "#4cc38a", err: "#f47067", info: "#ffa116" };

  function applyStyles(el, styles) {
    for (const [prop, value] of Object.entries(styles)) el.style.setProperty(prop, value, "important");
  }

  function showToast({ kind = "ok", title, message, duration = 3500 }) {
    const font = '"Geist", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

    const el = document.createElement("div");
    el.setAttribute("role", kind === "err" ? "alert" : "status");
    applyStyles(el, {
      all: "initial",
      position: "fixed",
      top: "16px",
      right: "16px",
      "z-index": "2147483647",
      display: "flex",
      "max-width": "380px",
      overflow: "hidden",
      background: "#1e2128",
      border: "1px solid #2b2f38",
      "border-radius": "8px",
      "box-shadow": "0 10px 30px rgba(0,0,0,.35)",
      "font-family": font,
      opacity: "0",
      transform: "translateY(-6px)",
      transition: "opacity .2s ease, transform .2s ease",
      "pointer-events": "none",
    });

    const edge = document.createElement("div");
    applyStyles(edge, { width: "3px", "flex-shrink": "0", background: TOAST_COLORS[kind] || TOAST_COLORS.ok });

    const body = document.createElement("div");
    applyStyles(body, { padding: "10px 14px 11px 12px", "min-width": "0" });

    const heading = document.createElement("div");
    heading.textContent = title;
    applyStyles(heading, {
      color: "#e9ebf0",
      "font-size": "13px",
      "font-weight": "600",
      "line-height": "1.4",
    });

    const text = document.createElement("div");
    text.textContent = message;
    applyStyles(text, {
      "margin-top": "2px",
      color: "#9aa1ad",
      "font-size": "12.5px",
      "line-height": "1.45",
      "overflow-wrap": "anywhere",
    });

    body.append(heading, text);
    el.append(edge, body);

    // Attach to <html> rather than <body>: some sites apply a CSS transform
    // to <body>, which breaks position:fixed for its children.
    document.documentElement.appendChild(el);
    requestAnimationFrame(() => {
      el.style.setProperty("opacity", "1", "important");
      el.style.setProperty("transform", "translateY(0)", "important");
    });
    setTimeout(() => {
      el.style.setProperty("opacity", "0", "important");
      setTimeout(() => el.remove(), 250);
    }, duration);
    console.log("[LeetPush] toast shown:", title, "-", message);
  }
})();
