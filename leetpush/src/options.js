const els = {
  token: document.getElementById("token"),
  toggleToken: document.getElementById("toggleToken"),
  owner: document.getElementById("owner"),
  repo: document.getElementById("repo"),
  branch: document.getElementById("branch"),
  groupByDifficulty: document.getElementById("groupByDifficulty"),
  readableFolders: document.getElementById("readableFolders"),
  autoSyncEnabled: document.getElementById("autoSyncEnabled"),
  preview: document.getElementById("preview"),
  status: document.getElementById("status"),
  saveBtn: document.getElementById("save"),
  testBtn: document.getElementById("test"),
};

const ICONS = {
  ok: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.5"/></svg>',
  err: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="6.25"/><path d="M8 4.75v3.9M8 11.2v.01"/></svg>',
  pending: '<span class="spinner" aria-hidden="true"></span>',
};

async function load() {
  const defaults = {
    token: "",
    owner: "",
    repo: "",
    branch: "main",
    groupByDifficulty: false,
    readableFolders: true,
    autoSyncEnabled: true,
  };
  const stored = await chrome.storage.sync.get(defaults);
  els.token.value = stored.token;
  els.owner.value = stored.owner;
  els.repo.value = stored.repo;
  els.branch.value = stored.branch;
  els.groupByDifficulty.checked = stored.groupByDifficulty;
  els.readableFolders.checked = stored.readableFolders;
  els.autoSyncEnabled.checked = stored.autoSyncEnabled;
  renderPreview();
}

// Accepts messy input: full URLs, "owner/repo", ".git" suffix, stray spaces.
function normalizeRepo(owner, repo) {
  let o = owner.trim();
  let r = repo.trim();
  const url = r.match(/github\.com[/:]([^/\s]+)\/([^/\s#?]+)/i);
  if (url) {
    o = url[1];
    r = url[2];
  } else if (r.includes("/")) {
    const parts = r.split("/").filter(Boolean);
    if (parts.length >= 2) {
      o = parts[0];
      r = parts[1];
    }
  }
  o = o.replace(/^https?:\/\/github\.com\//i, "").split("/")[0].trim();
  r = r.replace(/\.git$/i, "").trim();
  return { owner: o, repo: r };
}

async function save() {
  const { owner, repo } = normalizeRepo(els.owner.value, els.repo.value);
  els.owner.value = owner;
  els.repo.value = repo;
  await chrome.storage.sync.set({
    token: els.token.value.trim(),
    owner,
    repo,
    branch: els.branch.value.trim() || "main",
    groupByDifficulty: els.groupByDifficulty.checked,
    readableFolders: els.readableFolders.checked,
    autoSyncEnabled: els.autoSyncEnabled.checked,
  });
}

function renderPreview() {
  const group = els.groupByDifficulty.checked ? "Easy/" : "";
  const name = els.readableFolders.checked
    ? "1961: Check If String Is a Prefix of Array"
    : "check-if-string-is-a-prefix-of-array";
  els.preview.innerHTML =
    `<b>${group}${name}/</b>\n` +
    `  solution.java\n` +
    `  README.md`;
}

let hideTimer;
function setStatus(text, kind, { autoHide = false } = {}) {
  clearTimeout(hideTimer);
  els.status.className = `status show ${kind}`;
  els.status.innerHTML = `<span class="status-icon">${ICONS[kind]}</span><span class="status-text"></span>`;
  els.status.querySelector(".status-text").textContent = text;
  if (autoHide) hideTimer = setTimeout(() => (els.status.className = "status"), 3000);
}

els.saveBtn.addEventListener("click", async () => {
  await save();
  setStatus("Changes saved.", "ok", { autoHide: true });
});

els.testBtn.addEventListener("click", async () => {
  els.testBtn.disabled = true;
  setStatus("Testing connection…", "pending");
  await save();
  chrome.runtime.sendMessage({ type: "MANUAL_SYNC_TEST" }, (res) => {
    els.testBtn.disabled = false;
    if (res && res.ok) {
      setStatus(`Connected as ${res.login}. Solutions will be pushed to ${res.target}${res.note || ""}.`, "ok");
    } else {
      setStatus(res?.error || "Connection failed.", "err");
    }
  });
});

els.toggleToken.addEventListener("click", () => {
  const show = els.token.type === "password";
  els.token.type = show ? "text" : "password";
  els.toggleToken.textContent = show ? "Hide" : "Show";
});

els.groupByDifficulty.addEventListener("change", renderPreview);
els.readableFolders.addEventListener("change", renderPreview);

load();
