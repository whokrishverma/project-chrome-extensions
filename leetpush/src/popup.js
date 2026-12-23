const ICON_EXTERNAL =
  '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 3.5H4A1.5 1.5 0 0 0 2.5 5v7A1.5 1.5 0 0 0 4 13.5h7a1.5 1.5 0 0 0 1.5-1.5V9.5M9 2.5h4.5V7M13.5 2.5l-6 6"/></svg>';

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str ?? "";
  return div.innerHTML;
}

function timeAgo(ts) {
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 14) return `${d} d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

async function render() {
  const settings = await chrome.storage.sync.get({
    token: "",
    owner: "",
    repo: "",
    branch: "main",
    autoSyncEnabled: true,
  });
  const { syncHistory = [], lastError } = await chrome.storage.local.get(["syncHistory", "lastError"]);
  chrome.action.setBadgeText({ text: "" });

  const configured = Boolean(settings.token && settings.owner && settings.repo);

  // Status pill
  const pill = document.getElementById("state");
  if (!configured) {
    pill.className = "pill";
    pill.textContent = "Not set up";
  } else if (settings.autoSyncEnabled) {
    pill.className = "pill pill-on";
    pill.textContent = "Auto-sync on";
  } else {
    pill.className = "pill";
    pill.textContent = "Auto-sync off";
  }

  // Target repository
  const target = document.getElementById("target");
  if (configured) {
    const slug = `${settings.owner}/${settings.repo}`;
    target.hidden = false;
    target.innerHTML = `
      <a href="https://github.com/${encodeURI(slug)}" target="_blank" rel="noopener" title="Open ${escapeHtml(slug)} on GitHub">
        <span>${escapeHtml(slug)}</span>${ICON_EXTERNAL}
      </a>
      <span class="branch">${escapeHtml(settings.branch || "main")}</span>`;
  } else {
    target.hidden = true;
  }

  // Last failure
  const notice = document.getElementById("notice");
  if (lastError) {
    const what = lastError.title ? `“${escapeHtml(lastError.title)}”, ` : "";
    notice.hidden = false;
    notice.innerHTML = `
      <strong>Last sync failed</strong>
      <span class="when">${what}${timeAgo(lastError.timestamp)}</span>
      <p>${escapeHtml(lastError.message)}</p>`;
  } else {
    notice.hidden = true;
  }

  // Main area
  const main = document.getElementById("main");
  if (!configured) {
    main.innerHTML = `
      <section class="state">
        <h2>Connect a GitHub repository</h2>
        <p>Add a token and pick a repository. After that, every accepted solution is pushed automatically.</p>
        <button id="setup" class="btn btn-primary" type="button">Set up LeetPush</button>
      </section>`;
    document.getElementById("setup").addEventListener("click", () => chrome.runtime.openOptionsPage());
  } else if (syncHistory.length === 0) {
    main.innerHTML = `
      <section class="state">
        <h2>No solutions synced yet</h2>
        <p>Submit a solution on LeetCode. Once it’s accepted, it shows up here and in your repository.</p>
        <a class="btn" href="https://leetcode.com/problemset/" target="_blank" rel="noopener">Open LeetCode</a>
      </section>`;
  } else {
    const items = syncHistory
      .slice(0, 8)
      .map((item) => {
        const diff = ["Easy", "Medium", "Hard"].includes(item.difficulty) ? item.difficulty : "";
        return `
        <li>
          <a class="entry" href="https://leetcode.com/problems/${encodeURIComponent(item.slug)}/" target="_blank" rel="noopener">
            <span class="node ${diff}" aria-hidden="true"></span>
            <span class="entry-main">
              <span class="entry-title">${escapeHtml(item.title)}</span>
              <span class="entry-meta">
                <span class="lang">${escapeHtml(item.lang || "")}</span>
                <span>${timeAgo(item.timestamp)}</span>
              </span>
            </span>
            <span class="diff ${diff}">${diff || "–"}</span>
          </a>
        </li>`;
      })
      .join("");
    main.innerHTML = `
      <div class="log-head"><span>Recent</span><span>${syncHistory.length} synced</span></div>
      <ol class="log">${items}</ol>`;
  }
}

document.getElementById("openOptions").addEventListener("click", () => chrome.runtime.openOptionsPage());
document.getElementById("version").textContent = `v${chrome.runtime.getManifest().version}`;

render();
