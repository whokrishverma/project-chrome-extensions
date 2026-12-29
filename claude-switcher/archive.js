// A notepad for upcoming features. Saved in this browser.
const starterIdeas = [
  'same chat multiple accounts to extend tokens',
  'billion of tokens or a single chat but using all the accounts tokens together like a pool',
  'account switcher in claude\'s menu',
  'session and reset and more data in claude search bar and chat title bar',
  'add settings page. restructure the pop up'
];
const getIdeas = async () => (await chrome.storage.local.get('ideas')).ideas ?? starterIdeas;

async function showIdeas(ideas) {
  $('ideas').replaceChildren(...ideas.map((text, index) => {
    const row = el('div', 'row');
    const del = el('button', 'remove', '✕');
    del.setAttribute('aria-label', 'Delete ' + text);
    askTwice(del, () => saveIdeas(ideas.filter((_, i) => i !== index)));
    row.append(el('span', 'idea', text), del);
    return row;
  }));
}

async function saveIdeas(ideas) {
  await chrome.storage.local.set({ ideas });
  await showIdeas(ideas);
}

function showArchive(open) {
  $('main').hidden = open;
  $('archive').hidden = !open;
}

$('openArchive').onclick = () => run(async () => { await showIdeas(await getIdeas()); showArchive(true); });
$('back').onclick = () => showArchive(false);
$('ideaForm').onsubmit = e => {
  e.preventDefault();
  const text = $('idea').value.trim();
  if (!text) return;
  $('idea').value = '';
  run(async () => saveIdeas([...await getIdeas(), text]));
};
