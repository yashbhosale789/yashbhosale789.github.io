import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');

test('chat input is capped at 500 characters', () => {
  assert.match(html, /<input id="q"[^>]*maxlength="500"/);
});

test('decorative typed tagline is not a live region', () => {
  assert.doesNotMatch(html, /id="lines"[^>]*aria-live/);
});
