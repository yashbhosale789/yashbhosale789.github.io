import { SYSTEM_PROMPT } from './profile.js';

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const MAX_CONTENT = 500;
const MAX_ASSISTANT = 1000; // model replies can run long; trim instead of rejecting the visitor's next turn
const MAX_HISTORY = 8;
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

export async function handleChat(request, env, fetchImpl) {
  const origin = request.headers.get('Origin') ?? '';
  const allowed = origin === env.ALLOWED_ORIGIN || LOCAL_ORIGIN.test(origin);
  const cors = allowed ? corsHeaders(origin) : {};
  const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...cors } });

  if (new URL(request.url).pathname !== '/chat') return json(404, { error: 'not found' });
  if (!allowed) return json(403, { error: 'origin not allowed' });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') return json(405, { error: 'method not allowed' });

  if (env.CHAT_LIMITER) {
    const { success } = await env.CHAT_LIMITER.limit({ key: request.headers.get('CF-Connecting-IP') ?? 'anon' });
    if (!success) return json(429, { error: 'too many requests, try again in a minute' });
  }

  let body;
  try { body = await request.json(); } catch { return json(400, { error: 'invalid JSON' }); }
  if (!Array.isArray(body?.messages)) return json(400, { error: 'messages must be an array' });
  // Only user/assistant turns from the client; the system prompt is always ours.
  const history = body.messages
    .filter(m => (m?.role === 'user' || m?.role === 'assistant') && typeof m.content === 'string')
    .slice(-MAX_HISTORY)
    .map(({ role, content }) => ({ role, content: role === 'assistant' ? content.slice(0, MAX_ASSISTANT) : content }));
  if (!history.length) return json(400, { error: 'no messages' });
  if (history.some(m => m.role === 'user' && m.content.length > MAX_CONTENT)) return json(400, { error: `messages are limited to ${MAX_CONTENT} characters` });

  try {
    const res = await fetchImpl(GROQ_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: env.GROQ_MODEL, messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...history], max_tokens: 400, temperature: 0.3, reasoning_effort: 'low' }),
    });
    if (!res.ok) return json(502, { error: `upstream ${res.status}` });
    // The chat renders plain text, so drop markdown emphasis the model adds despite the prompt.
    const reply = (await res.json())?.choices?.[0]?.message?.content?.replace(/\*\*|__|`/g, '').trim();
    if (!reply) return json(502, { error: 'empty upstream reply' });
    return json(200, { reply });
  } catch {
    return json(502, { error: 'upstream unreachable' });
  }
}

export default {
  fetch: (request, env) => handleChat(request, env, fetch),
};
