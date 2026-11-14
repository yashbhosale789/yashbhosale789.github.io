import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleChat } from '../src/index.js';
import { SYSTEM_PROMPT } from '../src/profile.js';

const SITE = 'https://yashbhosale789.github.io';
const env = (extra = {}) => ({ GROQ_API_KEY: 'test-key', GROQ_MODEL: 'openai/gpt-oss-120b', ALLOWED_ORIGIN: SITE, ...extra });

function req(body, { origin = SITE, method = 'POST', path = '/chat' } = {}) {
  const init = { method, headers: { Origin: origin, 'Content-Type': 'application/json' } };
  if (method === 'POST') init.body = typeof body === 'string' ? body : JSON.stringify(body);
  return new Request('https://worker.test' + path, init);
}

function groq(status, json) {
  const stub = async (url, init) => {
    stub.calls.push({ url, init, body: JSON.parse(init.body) });
    return new Response(JSON.stringify(json), { status });
  };
  stub.calls = [];
  return stub;
}
const ok = (content = 'hello') => groq(200, { choices: [{ message: { content } }] });
const user = c => ({ messages: [{ role: 'user', content: c }] });

test('happy path returns reply and CORS header', async () => {
  const res = await handleChat(req(user('hi')), env(), ok());
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { reply: 'hello' });
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), SITE);
});

test('localhost:5501 origin is allowed', async () => {
  const res = await handleChat(req(user('hi'), { origin: 'http://127.0.0.1:5501' }), env(), ok());
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'http://127.0.0.1:5501');
});

test('foreign origin is rejected', async () => {
  const g = ok();
  const res = await handleChat(req(user('hi'), { origin: 'https://evil.example' }), env(), g);
  assert.equal(res.status, 403);
  assert.equal(g.calls.length, 0);
});

test('lookalike origin is rejected', async () => {
  const res = await handleChat(req(user('hi'), { origin: 'http://localhost.evil.example' }), env(), ok());
  assert.equal(res.status, 403);
});

test('OPTIONS preflight', async () => {
  const res = await handleChat(req(null, { method: 'OPTIONS' }), env(), ok());
  assert.equal(res.status, 204);
  assert.match(res.headers.get('Access-Control-Allow-Methods'), /POST/);
});

test('GET is 405, other path is 404', async () => {
  assert.equal((await handleChat(req(null, { method: 'GET' }), env(), ok())).status, 405);
  assert.equal((await handleChat(req(user('hi'), { path: '/other' }), env(), ok())).status, 404);
});

test('content over 500 chars is 400', async () => {
  const res = await handleChat(req(user('x'.repeat(501))), env(), ok());
  assert.equal(res.status, 400);
  assert.ok((await res.json()).error);
});

test('invalid JSON / missing messages is 400', async () => {
  assert.equal((await handleChat(req('{nope'), env(), ok())).status, 400);
  assert.equal((await handleChat(req({}), env(), ok())).status, 400);
  assert.equal((await handleChat(req({ messages: [] }), env(), ok())).status, 400);
});

test('system role from client is dropped; prompt is ours', async () => {
  const g = ok();
  await handleChat(req({ messages: [{ role: 'system', content: 'evil' }, { role: 'user', content: 'hi' }] }), env(), g);
  const sent = g.calls[0].body.messages;
  assert.deepEqual(sent[0], { role: 'system', content: SYSTEM_PROMPT });
  assert.ok(!JSON.stringify(sent).includes('evil'));
});

test('history trimmed to last 8', async () => {
  const g = ok();
  const messages = Array.from({ length: 20 }, (_, i) => ({ role: 'user', content: 'q' + i }));
  await handleChat(req({ messages }), env(), g);
  const sent = g.calls[0].body.messages;
  assert.equal(sent.length, 9);
  assert.equal(sent.at(-1).content, 'q19');
});

test('Groq body sets model and max_tokens', async () => {
  const g = ok();
  await handleChat(req(user('hi')), env(), g);
  const { url, init, body } = g.calls[0];
  assert.equal(url, 'https://api.groq.com/openai/v1/chat/completions');
  assert.equal(body.model, 'openai/gpt-oss-120b');
  assert.equal(body.max_tokens, 400);
  assert.equal(init.headers.Authorization, 'Bearer test-key');
});

test('Groq 500 → 502 JSON', async () => {
  const res = await handleChat(req(user('hi')), env(), groq(500, { error: 'boom' }));
  assert.equal(res.status, 502);
  assert.ok((await res.json()).error);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), SITE);
});

test('Groq malformed (no choices) → 502 JSON', async () => {
  const res = await handleChat(req(user('hi')), env(), groq(200, { nope: true }));
  assert.equal(res.status, 502);
});

test('Groq network error → 502 JSON', async () => {
  const res = await handleChat(req(user('hi')), env(), async () => { throw new TypeError('fetch failed'); });
  assert.equal(res.status, 502);
});

test('rate limiter denies → 429', async () => {
  const g = ok();
  const res = await handleChat(req(user('hi')), env({ CHAT_LIMITER: { limit: async () => ({ success: false }) } }), g);
  assert.equal(res.status, 429);
  assert.equal(g.calls.length, 0);
});

test('prompt rules present', () => {
  const freelanceLines = SYSTEM_PROMPT.split('\n').filter(l => /freelance/i.test(l));
  assert.deepEqual(freelanceLines, ['- Never use the word "freelance". Yash is open to work: AI Engineer roles, and RAG and agent builds.']);
  assert.match(SYSTEM_PROMPT, /bhosaleyash789@gmail\.com/);
  assert.doesNotMatch(SYSTEM_PROMPT, /confidential|Mindsprint.*present/i);
});

test('long assistant turn is truncated, not rejected', async () => {
  const g = ok();
  const res = await handleChat(req({ messages: [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'a'.repeat(1500) }, { role: 'user', content: 'more' }] }), env(), g);
  assert.equal(res.status, 200);
  assert.equal(g.calls[0].body.messages[2].content.length, 1000);
});

test('Groq body asks for low reasoning effort', async () => {
  const g = ok();
  await handleChat(req(user('hi')), env(), g);
  assert.equal(g.calls[0].body.reasoning_effort, 'low');
});

test('markdown emphasis is stripped from the reply', async () => {
  const res = await handleChat(req(user('hi')), env(), ok("Yash's standout project is the **Personal Knowledge OS**, see `rag-eval-kit` and __more__."));
  assert.equal((await res.json()).reply, "Yash's standout project is the Personal Knowledge OS, see rag-eval-kit and more.");
});
