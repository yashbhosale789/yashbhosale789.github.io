import { askOrFallback } from './chat.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Static tagline (from the GitHub profile)
document.getElementById('lines').textContent = '> RAG systems that cite their sources, or abstain';

// Chat
const msgs = document.getElementById('msgs');
const form = document.getElementById('f');
const input = document.getElementById('q');
const sendBtn = form.querySelector('button');
const offlineEl = document.getElementById('offline');
const history = [];
let busy = false;

function bubble(cls, text) {
  const d = document.createElement('div');
  d.className = 'm ' + cls;
  d.textContent = text;
  msgs.appendChild(d);
  msgs.scrollTop = msgs.scrollHeight;
  return d;
}

async function ask(question) {
  const q = question.trim();
  if (!q || busy) return;
  busy = input.disabled = sendBtn.disabled = true;
  bubble('u', q);
  history.push({ role: 'user', content: q });
  const d = bubble('b', '…');
  msgs.setAttribute('aria-busy', 'true'); // screen readers announce the finished reply once, not every typed chunk
  const { text, offline } = await askOrFallback(history);
  offlineEl.hidden = !offline;
  if (reduced) {
    d.textContent = text;
  } else {
    for (let i = 1; i <= text.length; i += 2) { d.textContent = text.slice(0, i); msgs.scrollTop = msgs.scrollHeight; await sleep(12); }
    d.textContent = text;
  }
  msgs.removeAttribute('aria-busy');
  history.push({ role: 'assistant', content: text });
  busy = input.disabled = sendBtn.disabled = false;
  input.focus();
}

form.addEventListener('submit', e => { e.preventDefault(); const v = input.value; input.value = ''; ask(v); });
document.querySelectorAll('#chips button').forEach(b => b.addEventListener('click', () => ask(b.textContent)));
