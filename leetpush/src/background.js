// MV3 service worker. Receives accepted-submission payloads from the
// content script and pushes them to GitHub via the Contents API.

const LANG_EXT = {
  python: "py",
  python3: "py",
  pythondata: "py",
  java: "java",
  "c++": "cpp",
  cpp: "cpp",
  c: "c",
  "c#": "cs",
  csharp: "cs",
  javascript: "js",
  typescript: "ts",
  php: "php",
  swift: "swift",
  kotlin: "kt",
  dart: "dart",
  golang: "go",
  go: "go",
  ruby: "rb",
  scala: "scala",
  rust: "rs",
  racket: "rkt",
  erlang: "erl",
  elixir: "ex",
  bash: "sh",
  mysql: "sql",
  mssql: "sql",
  oraclesql: "sql",
  postgresql: "sql",
};

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "SYNC_SOLUTION") {
    console.log("[LeetPush] background received SYNC_SOLUTION", message.payload);
    handleSync(message.payload)
      .then((result) => {
        console.log("[LeetPush] sync finished for", message.payload.title, result);
        sendResponse({ ok: true, result });
      })
      .catch(async (err) => {
        console.error("[LeetPush] sync failed", err);
        await recordFailure(message.payload, err);
        sendResponse({ ok: false, error: String(err.message || err) });
      });
    return true; // keep the message channel open for the async response
  }
  if (message.type === "MANUAL_SYNC_TEST") {
    testConnection()
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: String(err.message || err) }));
    return true;
  }
});

// ---------------------------------------------------------------- settings

// Accepts messy input (full URLs, "owner/repo", ".git" suffix, stray spaces).
function normalizeRepoSettings({ owner = "", repo = "" }) {
  let o = String(owner).trim();
  let r = String(repo).trim();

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

async function getSettings() {
  const defaults = {
    token: "",
    owner: "",
    repo: "",
    autoSyncEnabled: true,
    branch: "main",
    groupByDifficulty: false,
    readableFolders: true,
  };
  const stored = await chrome.storage.sync.get(defaults);
  stored.token = (stored.token || "").trim();
  return { ...stored, ...normalizeRepoSettings(stored) };
}

// -------------------------------------------------------------------- sync

// "1961: Check If String Is a Prefix of Array". Characters that can't live
// in a file name (or would add a path level) are removed or replaced.
function buildFolderName(payload) {
  const title = String(payload.title || payload.titleSlug)
    .replace(/[\/\\]/g, "-")
    .replace(/[?*"<>|]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100)
    .replace(/[. ]+$/, "");
  return payload.questionNumber ? `${payload.questionNumber}: ${title}` : title;
}

async function handleSync(payload) {
  const settings = await getSettings();
  if (!settings.autoSyncEnabled) {
    console.warn("[LeetPush] auto-sync is turned OFF in settings — skipping.");
    return "skipped";
  }
  if (!settings.token || !settings.owner || !settings.repo) {
    throw new Error("GitHub is not configured yet. Open the extension settings.");
  }

  const ext = LANG_EXT[payload.lang?.toLowerCase()] || "txt";
  const folderName = settings.readableFolders
    ? buildFolderName(payload)
    : payload.titleSlug;
  const folder = `${settings.groupByDifficulty ? payload.difficulty + "/" : ""}${folderName}`;
  const solutionPath = `${folder}/solution.${ext}`;
  const readmePath = `${folder}/README.md`;

  // Verify repo access and pick a branch that actually exists.
  settings.resolvedBranch = await resolveBranch(settings);

  const a = await putFile(settings, solutionPath, payload.code, "solution", payload.title);
  const b = await putFile(settings, readmePath, buildReadme(payload), "problem statement", payload.title);

  const changed = a !== "unchanged" || b !== "unchanged";
  if (changed) await recordStat(payload);
  await chrome.storage.local.remove("lastError");
  notifySynced(payload, changed);
  return changed ? "synced" : "unchanged";
}

function notifySynced(payload, changed) {
  chrome.notifications.create(`leetpush-${payload.submissionId}`, {
    type: "basic",
    iconUrl: "icons/icon128.png",
    title: "LeetPush",
    message: changed
      ? `Synced “${payload.title}” to GitHub`
      : `“${payload.title}” is already up to date on GitHub`,
    priority: 1,
  });
  chrome.action.setBadgeText({ text: "✓" });
  chrome.action.setBadgeBackgroundColor({ color: "#2ea043" });
  setTimeout(() => chrome.action.setBadgeText({ text: "" }), 4000);
}

async function recordFailure(payload, err) {
  const message = String(err.message || err);
  await chrome.storage.local.set({
    lastError: { title: payload?.title || "", message, timestamp: Date.now() },
  });
  chrome.notifications.create(`leetpush-fail-${Date.now()}`, {
    type: "basic",
    iconUrl: "icons/icon128.png",
    title: "Sync failed",
    message: message.slice(0, 250),
    priority: 2,
  });
  chrome.action.setBadgeText({ text: "!" });
  chrome.action.setBadgeBackgroundColor({ color: "#f85149" });
}

async function recordStat(payload) {
  const { syncHistory = [] } = await chrome.storage.local.get("syncHistory");
  // Move a re-synced problem to the top instead of listing it twice.
  const filtered = syncHistory.filter((h) => h.slug !== payload.titleSlug);
  filtered.unshift({
    title: payload.title,
    slug: payload.titleSlug,
    difficulty: payload.difficulty,
    lang: payload.lang,
    timestamp: Date.now(),
  });
  await chrome.storage.local.set({
    syncHistory: filtered.slice(0, 50),
    lastSynced: { title: payload.title, timestamp: Date.now() },
  });
}

// ------------------------------------------------------------------ README

function buildReadme(payload) {
  const lines = [
    `# ${payload.questionNumber ? payload.questionNumber + ". " : ""}${payload.title}`,
    "",
    `- **Difficulty:** ${payload.difficulty}`,
    payload.tags?.length ? `- **Tags:** ${payload.tags.join(", ")}` : "",
    payload.lang ? `- **Language:** ${payload.lang}` : "",
    payload.runtime ? `- **Runtime:** ${payload.runtime}` : "",
    payload.memory ? `- **Memory:** ${formatMemory(payload.memory)}` : "",
    `- **Solved:** ${new Date().toISOString().slice(0, 10)}`,
    "",
    "## Problem",
    "",
    htmlToMarkdown(payload.contentHtml || ""),
    "",
    `[View on LeetCode](https://leetcode.com/problems/${payload.titleSlug}/)`,
    "",
  ];
  return lines.filter((l, i) => l !== "" || lines[i - 1] !== "").join("\n");
}

function formatMemory(m) {
  return typeof m === "number" ? `${(m / 1e6).toFixed(2)} MB` : String(m);
}

function decodeEntities(s) {
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&le;/g, "≤")
    .replace(/&ge;/g, "≥")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, "&");
}

function htmlToMarkdown(html) {
  // Service workers have no DOM, so convert with regexes. Code blocks are
  // stashed first so later tag-stripping can't touch their contents.
  const blocks = [];
  let s = html.replace(/\r/g, "").replace(/<pre[^>]*>([\s\S]*?)<\/pre>/gi, (_, inner) => {
    blocks.push("```\n" + decodeEntities(inner.replace(/<[^>]+>/g, "")).trim() + "\n```");
    return `\n\n\u0000${blocks.length - 1}\u0000\n\n`;
  });
  s = s
    .replace(/<img[^>]*src="([^"]+)"[^>]*>/gi, "\n\n![]($1)\n\n")
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, "`$1`")
    .replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, "**$2**")
    .replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, "*$2*")
    .replace(/<sup[^>]*>([\s\S]*?)<\/sup>/gi, "^$1")
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|ul|ol|h[1-6])>/gi, "\n\n")
    .replace(/<[^>]+>/g, "");
  s = decodeEntities(s).replace(/\u0000(\d+)\u0000/g, (_, i) => blocks[Number(i)]);
  return s.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

// ------------------------------------------------------------------ GitHub

function ghHeaders(token) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// fetch with a couple of retries for network blips, 429 and 5xx.
async function ghFetch(url, options, retries = 2) {
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await fetch(url, options);
    } catch (e) {
      if (attempt >= retries) throw new Error(`Network error: ${e.message}`);
      await sleep(500 * (attempt + 1));
      continue;
    }
    if ((res.status === 429 || res.status >= 500) && attempt < retries) {
      await sleep(700 * (attempt + 1));
      continue;
    }
    return res;
  }
}

function explainGitHubError(status, path, detail) {
  const hints = {
    401: "Token rejected. It may have expired; create a new one and paste it in settings.",
    403: "Token can't write to this repo. Give it Contents: Read and write (or you may be rate limited).",
    404: "Repo or branch not found, or the token has no access to it.",
    409: "Conflict while writing the file. Try submitting again.",
    422: "GitHub rejected the request. Check the branch name in settings.",
  };
  return `GitHub ${status}: ${hints[status] || detail.slice(0, 150)} [${path}]`;
}

// Checks the repo is reachable with this token and returns the branch to use.
// Falls back to the repo's default branch if the configured one doesn't exist
// (returns undefined for an empty repo so GitHub creates the first commit).
async function resolveBranch(settings) {
  const headers = ghHeaders(settings.token);
  const base = `https://api.github.com/repos/${settings.owner}/${settings.repo}`;

  const repoRes = await ghFetch(base, { headers });
  if (repoRes.status === 404) {
    throw new Error(
      `Repo "${settings.owner}/${settings.repo}" not found. Check owner/repo spelling and that the token has access to it.`
    );
  }
  if (repoRes.status === 401) throw new Error("Token rejected (401). It may have expired; paste a new one in settings.");
  if (!repoRes.ok) throw new Error(`Could not read repo (${repoRes.status}).`);
  const repo = await repoRes.json();

  if (repo.permissions && repo.permissions.push === false) {
    throw new Error("Token has no write access to this repo. Set Contents to Read and write.");
  }

  const wanted = settings.branch || "main";
  const brRes = await ghFetch(`${base}/branches/${encodeURIComponent(wanted)}`, { headers });
  if (brRes.ok) return wanted;

  const defRes = await ghFetch(`${base}/branches/${encodeURIComponent(repo.default_branch)}`, { headers });
  if (defRes.ok) {
    console.warn(`[LeetPush] branch "${wanted}" not found, using "${repo.default_branch}" instead.`);
    return repo.default_branch;
  }
  console.warn("[LeetPush] repo appears empty; creating first commit on default branch.");
  return undefined;
}

// Returns "created" | "updated" | "unchanged".
async function putFile(settings, path, content, what, title) {
  const apiUrl = `https://api.github.com/repos/${settings.owner}/${settings.repo}/contents/${path.split("/").map(encodeURIComponent).join("/")}`;
  const headers = ghHeaders(settings.token);
  const branch = settings.resolvedBranch; // undefined => repo default branch

  for (let attempt = 0; attempt < 2; attempt++) {
    // Look up the existing file: we need its sha to update, and its content
    // so we can skip identical files instead of making empty commits.
    let sha;
    const getRes = await ghFetch(
      `${apiUrl}${branch ? `?ref=${encodeURIComponent(branch)}` : ""}`,
      { headers }
    );
    if (getRes.status === 200) {
      const data = await getRes.json();
      sha = data.sha;
      if (data.content && normalizeNewlines(b64DecodeUnicode(data.content)) === normalizeNewlines(content)) {
        return "unchanged";
      }
    } else if (getRes.status !== 404) {
      const text = await getRes.text();
      throw new Error(explainGitHubError(getRes.status, path, text));
    }

    const body = {
      message: `LeetPush: ${sha ? "update" : "add"} ${what} for ${title}`,
      content: b64EncodeUnicode(content),
    };
    if (branch) body.branch = branch;
    if (sha) body.sha = sha;

    const putRes = await ghFetch(apiUrl, { method: "PUT", headers, body: JSON.stringify(body) });
    if (putRes.ok) return sha ? "updated" : "created";

    const errText = await putRes.text();
    if (putRes.status === 409 && attempt === 0) continue; // stale sha: re-read and retry once
    console.error(`[LeetPush] GitHub API error (${putRes.status}) for ${path}:`, errText);
    throw new Error(explainGitHubError(putRes.status, path, errText));
  }
}

const normalizeNewlines = (s) => String(s).replace(/\r\n/g, "\n");

function b64EncodeUnicode(str) {
  return btoa(unescape(encodeURIComponent(str)));
}

function b64DecodeUnicode(b64) {
  try {
    return decodeURIComponent(escape(atob(b64.replace(/\s/g, ""))));
  } catch {
    return null;
  }
}

async function testConnection() {
  const settings = await getSettings();
  if (!settings.token) return { ok: false, error: "No token saved yet." };
  const res = await ghFetch("https://api.github.com/user", { headers: ghHeaders(settings.token) });
  if (res.status === 401) return { ok: false, error: "Token rejected (401). It may be wrong or expired." };
  if (!res.ok) return { ok: false, error: `GitHub responded with ${res.status}` };
  const user = await res.json();

  if (!settings.owner || !settings.repo) {
    return { ok: false, error: "Token works, but owner/repo are not saved yet." };
  }
  try {
    const branch = await resolveBranch(settings);
    const note =
      branch && branch !== (settings.branch || "main") ? ` (using branch "${branch}")` : "";
    return {
      ok: true,
      login: user.login,
      target: `${settings.owner}/${settings.repo}`,
      note,
      username: `${user.login} → ${settings.owner}/${settings.repo}${note}`,
    };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
}
