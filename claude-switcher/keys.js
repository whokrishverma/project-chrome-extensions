// Option + number on claude.ai switches to the account in that position.
window.addEventListener('keydown', e => {
  const n = /^Digit([1-9])$/.exec(e.code)?.[1];
  if (!n || !e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || e.repeat) return;
  e.preventDefault(); // otherwise a Mac types a symbol
  e.stopPropagation();
  chrome.runtime.sendMessage({ switchTo: Number(n) });
}, true);
