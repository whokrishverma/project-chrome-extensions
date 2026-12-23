const VIS_KEY = 'lfsVisible';
const COVER_KEY = 'lfsShowCover';
const HEADER_KEY = 'lfsShowHeader';
const FONT_KEY = 'lfsFontPx';
const MINW_KEY = 'lfsMinW';
const MINH_KEY = 'lfsMinH';
const DOCK_KEY = 'lfsDockPos';
const DEF_W = 160, DEF_H = 120;
const MIN = 12, MAX = 80;

const $ = (id) => document.getElementById(id);
const active = $('active'), cover = $('cover'), header = $('header');
const range = $('sizeRange'), num = $('sizeNum'), autoBtn = $('auto'), sizeRow = $('sizeRow');
const minW = $('minW'), minH = $('minH'), minReset = $('minReset');
const dockBtns = [...document.querySelectorAll('#dockSeg button')];

const lim = (v, lo, hi, d) => (Number(v) ? Math.min(hi, Math.max(lo, Math.round(Number(v)))) : d);
const clampPx = (n) => Math.min(MAX, Math.max(MIN, Math.round(n)));
const fill = (v) => range.style.setProperty('--p', ((v - MIN) / (MAX - MIN)) * 100 + '%');
const showDock = (v) => dockBtns.forEach((b) => b.classList.toggle('on', b.dataset.pos === (v || 'bottom')));

function showSize(px) {
  const v = Number(px) || 0;
  if (v > 0) { range.value = v; num.value = v; }
  fill(Number(range.value));
  autoBtn.classList.toggle('on', v === 0);
  range.classList.toggle('dim', v === 0);
  num.classList.toggle('dim', v === 0);
}

async function load() {
  const st = await chrome.storage.local.get([VIS_KEY, COVER_KEY, HEADER_KEY, FONT_KEY, MINW_KEY, MINH_KEY, DOCK_KEY]);
  active.checked = !!st[VIS_KEY];
  cover.checked = st[COVER_KEY] !== false;   // shown by default
  header.checked = st[HEADER_KEY] !== false;
  showSize(st[FONT_KEY]);
  minW.value = st[MINW_KEY] || DEF_W;
  minH.value = st[MINH_KEY] || DEF_H;
  showDock(st[DOCK_KEY]);
}

active.addEventListener('change', () => chrome.storage.local.set({ [VIS_KEY]: active.checked }));
cover.addEventListener('change', () => chrome.storage.local.set({ [COVER_KEY]: cover.checked }));
header.addEventListener('change', () => chrome.storage.local.set({ [HEADER_KEY]: header.checked }));

dockBtns.forEach((b) => b.addEventListener('click', () => chrome.storage.local.set({ [DOCK_KEY]: b.dataset.pos })));

range.addEventListener('input', () => { fill(Number(range.value)); chrome.storage.local.set({ [FONT_KEY]: Number(range.value) }); });
num.addEventListener('change', () => {
  if (num.value === '') return;
  const v = clampPx(Number(num.value));
  num.value = v;
  chrome.storage.local.set({ [FONT_KEY]: v });
});
autoBtn.addEventListener('click', () => chrome.storage.local.set({ [FONT_KEY]: 0 }));

minW.addEventListener('change', () => {
  const v = lim(minW.value, 100, 800, DEF_W);
  minW.value = v;
  chrome.storage.local.set({ [MINW_KEY]: v });
});
minH.addEventListener('change', () => {
  const v = lim(minH.value, 60, 800, DEF_H);
  minH.value = v;
  chrome.storage.local.set({ [MINH_KEY]: v });
});
minReset.addEventListener('click', () => {
  minW.value = DEF_W; minH.value = DEF_H;
  chrome.storage.local.remove([MINW_KEY, MINH_KEY]);
});

// stay in sync when the panel's ✕ button or the keyboard shortcut changes the state
chrome.storage.onChanged.addListener((ch, area) => {
  if (area !== 'local') return;
  if (ch[VIS_KEY]) active.checked = !!ch[VIS_KEY].newValue;
  if (ch[COVER_KEY]) cover.checked = ch[COVER_KEY].newValue !== false;
  if (ch[HEADER_KEY]) header.checked = ch[HEADER_KEY].newValue !== false;
  if (ch[FONT_KEY]) showSize(ch[FONT_KEY].newValue);
  if (ch[MINW_KEY]) minW.value = ch[MINW_KEY].newValue || DEF_W;
  if (ch[MINH_KEY]) minH.value = ch[MINH_KEY].newValue || DEF_H;
  if (ch[DOCK_KEY]) showDock(ch[DOCK_KEY].newValue);
});

load();
