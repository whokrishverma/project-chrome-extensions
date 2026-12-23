// Popup controller. Reads and writes the same chrome.storage.sync keys the page scripts listen to.

const TOGGLES = [
  { id: "on",             key: "enabled",             fallback: true  },
  { id: "scrollbarOn",    key: "scrollbarEnabled",    fallback: false },
  { id: "searchBorderOn", key: "searchBorderEnabled", fallback: false },
  { id: "themesOn",       key: "themesEnabled",       fallback: true  }
];

const themeSection = document.getElementById("themeSection");
const themeInputs = () => themeSection.querySelectorAll("input[type=radio]");

function setThemesAvailable(isOn) {
  themeSection.classList.toggle("off", !isOn);
  themeSection.setAttribute("aria-disabled", String(!isOn));
  themeInputs().forEach((i) => { i.disabled = !isOn; });
}

for (const { id, key, fallback } of TOGGLES) {
  const input = document.getElementById(id);
  chrome.storage.sync.get({ [key]: fallback }, (r) => {
    input.checked = r[key];
    if (id === "themesOn") setThemesAvailable(r[key]);
  });
  input.addEventListener("change", () => {
    chrome.storage.sync.set({ [key]: input.checked });
    if (id === "themesOn") setThemesAvailable(input.checked);
  });
}

// ---------- theme picker ----------
function renderThemes(current) {
  const wrap = document.getElementById("themes");
  wrap.innerHTML = "";
  for (const t of THEMES) {
    const label = document.createElement("label");
    label.className = "theme";

    const input = document.createElement("input");
    input.type = "radio";
    input.name = "theme";
    input.value = t.id;
    input.checked = t.id === current;
    input.addEventListener("change", () => chrome.storage.sync.set({ theme: t.id }));

    const item = document.createElement("span");
    item.className = "seg-item";
    const dot = document.createElement("span");
    dot.className = "dot";
    dot.style.background = t.swatch[0];
    item.append(dot, t.name);

    label.append(input, item);
    wrap.appendChild(label);
  }
  setThemesAvailable(document.getElementById("themesOn").checked);
}
chrome.storage.sync.get({ theme: "default" }, (r) => renderThemes(r.theme));

// ---------- version ----------
document.getElementById("version").textContent = "v" + chrome.runtime.getManifest().version;
