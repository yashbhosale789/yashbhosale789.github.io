import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cannedAnswer, askWorker, askOrFallback } from '../chat.js';

test('canned: best project names Personal Knowledge OS', () => {
  assert.match(cannedAnswer("What's Yash's best project?"), /Personal Knowledge OS/);
});

test('canned: hiring answer says ready to work, never freelance', () => {
  const a = cannedAnswer('Can I hire Yash?');
  assert.match(a, /ready to work/i);
  assert.doesNotMatch(a, /freelance/i);
});

test('canned: unknown question gives the default', () => {
  assert.match(cannedAnswer('favourite colour?'), /best project, evals, agents, SAP, or hiring/);
});

test('canned: no gendered pronouns in any answer', () => {
  for (const q of ['best', 'eval', 'agent', 'sap', 'hire', 'current job', 'zzz']) {
    assert.doesNotMatch(cannedAnswer(q), /\b(he|him|his|she|her)\b/i);
  }
});

test('askWorker returns reply', async () => {
  const fetchImpl = async () => new Response(JSON.stringify({ reply: 'hi' }), { status: 200 });
  assert.equal(await askWorker([{ role: 'user', content: 'x' }], { url: 'https://w', fetchImpl }), 'hi');
});

test('askWorker throws on 429', async () => {
  const fetchImpl = async () => new Response('{"error":"rate"}', { status: 429 });
  await assert.rejects(askWorker([{ role: 'user', content: 'x' }], { url: 'https://w', fetchImpl }));
});

test('askOrFallback: empty url → canned, offline', async () => {
  const r = await askOrFallback([{ role: 'user', content: 'Can I hire Yash?' }], { url: '' });
  assert.equal(r.offline, true);
  assert.match(r.text, /ready to work/i);
});

test('askOrFallback: network error → canned, offline', async () => {
  const fetchImpl = async () => { throw new TypeError('fetch failed'); };
  const r = await askOrFallback([{ role: 'user', content: 'agents?' }], { url: 'https://w', fetchImpl });
  assert.equal(r.offline, true);
  assert.match(r.text, /LangGraph/);
});

test('askWorker times out instead of hanging', async () => {
  const fetchImpl = (url, init) => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason)));
  await assert.rejects(askWorker([{ role: 'user', content: 'x' }], { url: 'https://w', fetchImpl, timeoutMs: 50 }), { name: 'TimeoutError' });
});

test('chat.js source never contains "freelance"', async () => {
  const { readFile } = await import('node:fs/promises');
  assert.doesNotMatch(await readFile(new URL('../chat.js', import.meta.url), 'utf8'), /freelance/i);
});
