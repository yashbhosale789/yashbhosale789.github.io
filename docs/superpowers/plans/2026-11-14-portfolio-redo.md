# Portfolio Redo Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the July 2025 Bootstrap portfolio with the approved dark bento "AI Engineer" one-pager, plus a real "Ask my portfolio" chat backed by a Cloudflare Worker that calls Groq.

**Architecture:** Plain static site on GitHub Pages (`index.html`, `styles.css`, `script.js` as an ES module importing `chat.js`). The chat calls a Worker (`worker/`) that adds the system prompt, enforces CORS/limits, and forwards to Groq's OpenAI-compatible API. If the Worker is unset or fails, the page answers from canned keyword replies ("offline mode").

**Tech Stack:** HTML/CSS/vanilla JS (no front-end deps) · Cloudflare Workers + Wrangler · Groq Chat Completions API · Node 26 built-in test runner (`node --test`) for all tests.

**Spec:** `docs/superpowers/specs/2026-11-14-portfolio-redo-design.md`. Visual + content source of truth: `docs/superpowers/specs/2026-11-14-portfolio-prototype.html`.

## Global Constraints

- The word "freelance" never appears in user-visible text (page, meta tags, canned answers). Use "Open to work" / "ready to work". The only allowed occurrence repo-wide is the rule line inside the Worker system prompt.
- No employer name for the current role in any form, including "Confidential company".
- Every number comes from a repo README (the prototype's numbers are the full allowed set).
- Refer to Yash by name in all chat copy (canned and system prompt). No he/she/his/her.
- Email is `bhosaleyash789@gmail.com`. Resume link: `https://drive.google.com/uc?export=download&id=1A-ObeTgT-4h-WNXKWDpQvekV2gcbJ2Ub`.
- No front-end dependencies or CDN links (no Bootstrap, AOS, particles.js, Font Awesome, Google Fonts). Use system font stacks as in the prototype.
- `GROQ_API_KEY` lives only in a Wrangler secret. Never in a committed file.
- Layout works at 375px wide with no horizontal scroll.
- Work on branch `portfolio-redo`; never push without Yash's go-ahead.

## Review Focus

1. **Worker URL empty or unreachable** (the state until Task 5 is done): the chat must still answer, from canned replies, with a subtle "offline mode" note. Pinned by `askOrFallback` tests in Task 1.
2. **A client sends a `system` message, 200 history items or a 10 KB message:** the Worker drops non-user/assistant roles, keeps the last 8 messages and rejects content over 500 chars with 400. Pinned in Task 4.
3. **Groq returns 429/5xx or malformed JSON:** the Worker returns `502 {error}`, never a 500 with a stack, and the page falls back to canned. Pinned in Task 4 + Task 1.
4. **A request from another site's origin:** `403`, so the Worker isn't a free LLM proxy. Pinned in Task 4.
5. **Phone at 375px, or `prefers-reduced-motion`:** no horizontal scroll; the typed tagline shows the first line statically and the hover lift is off. Manual check in Task 3.

---

### Task 1: Chat client logic (`chat.js`)

**Files:**
- Create: `chat.js`
- Test: `tests/chat.test.js`

**Interfaces:**
- Produces:
  - `export const WORKER_URL: string` (empty string `''` until Task 5)
  - `export function cannedAnswer(question: string): string`
  - `export async function askWorker(messages: {role:'user'|'assistant', content:string}[], { url, fetchImpl = fetch }): Promise<string>` resolves the Worker's `reply`; throws on a non-2xx response, a network error or a missing `reply`.
  - `export async function askOrFallback(messages, { url = WORKER_URL, fetchImpl = fetch }): Promise<{ text: string, offline: boolean }>` returns `{ text: reply, offline: false }` on success; on an empty `url` or any throw from `askWorker`, returns `{ text: cannedAnswer(lastUserContent), offline: true }`.

- [ ] **Step 0: Branch**

Run: `git switch -c portfolio-redo`, then `git add docs/superpowers && git commit -m "docs: portfolio redo design, prototype and plan"`

- [ ] **Step 1: Write the failing tests** in `tests/chat.test.js` (`node:test` + `node:assert/strict`, importing `../chat.js`)

```js
test('canned: best project names Personal Knowledge OS', () => assert.match(cannedAnswer("What's Yash's best project?"), /Personal Knowledge OS/));
test('canned: hiring answer says ready to work, never freelance', () => {
  const a = cannedAnswer('Can I hire Yash?'); assert.match(a, /ready to work/i); assert.doesNotMatch(a, /freelance/i);
});
test('canned: unknown question gives the default', () => assert.match(cannedAnswer('favourite colour?'), /best project, evals, agents, SAP, or hiring/));
test('canned: no gendered pronouns in any answer', () => {
  for (const q of ['best', 'eval', 'agent', 'sap', 'hire', 'current job', 'zzz'])
    assert.doesNotMatch(cannedAnswer(q), /\b(he|him|his|she|her)\b/i);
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
  assert.equal(r.offline, true); assert.match(r.text, /ready to work/i);
});
test('askOrFallback: network error → canned, offline', async () => {
  const fetchImpl = async () => { throw new TypeError('fetch failed'); };
  const r = await askOrFallback([{ role: 'user', content: 'agents?' }], { url: 'https://w', fetchImpl });
  assert.equal(r.offline, true); assert.match(r.text, /LangGraph/);
});
```

- [ ] **Step 2: Run, expect FAIL** (module not found). Run: `node --test tests/`

- [ ] **Step 3: Implement `chat.js`**

Port the prototype's `answers` table (`docs/superpowers/specs/2026-11-14-portfolio-prototype.html`, the `<script>` block), rewriting every "he/his" to "Yash"/"Yash's". Keep the keyword regexes. The hire answer must read: "Yes, Yash is ready to work: AI Engineer roles, and RAG and agent builds. The Hire me section at the bottom has email, LinkedIn and resume." Default answer: "In the live version an AI answers this from Yash's portfolio. For now, try asking about Yash's best project, evals, agents, SAP, or hiring." `askWorker` POSTs `JSON.stringify({ messages })` with `Content-Type: application/json`.

- [ ] **Step 4: Run, expect PASS.** Run: `node --test tests/`

- [ ] **Step 5: Commit.** `git add chat.js tests/chat.test.js && git commit -m "feat: chat client with canned offline fallback"`

---

### Task 2: Page markup and styles

**Files:**
- Modify (full rewrite): `index.html`, `styles.css`

**Interfaces:**
- Produces (element IDs `script.js` relies on): `#lines` (typed tagline), `#msgs` (chat log, `aria-live="polite"`), `#chips` (suggestion buttons), `#f` (chat form), `#q` (chat input), `#offline` (hidden `<span>` in the chat header, shown in offline mode).

- [ ] **Step 1: Rewrite `index.html`** from the prototype's `<body>`, and move its `<style>` into `styles.css` with these changes:
  - `<head>`: `<title>Yash Bhosale · AI Engineer</title>`; meta description "Yash Bhosale, AI Engineer in Bangalore. Production RAG systems, LangGraph agents and LLM evaluation. Open to work."; `og:title`, `og:description` (same text), `og:url` `https://yashbhosale789.github.io/`, `og:type` `website`; inline SVG data-URI favicon (monogram "YB" on `#0c0b16` with `#a78bfa` text); `<link rel="stylesheet" href="styles.css">`; `<script type="module" src="script.js"></script>`.
  - Remove the prototype's `.todo` class and the inline `<script>`.
  - Hire section: add a "Resume" `.btn` (resume URL from Global Constraints, `target="_blank" rel="noopener"`) after GitHub.
  - Chat header: `<div class="t">✦ Ask my portfolio <span id="offline" hidden>· offline mode</span></div>`.
  - Footer: `© 2026 Yash Bhosale` (drop "prototype" text).
  - Add to `styles.css`: `@media (prefers-reduced-motion: reduce) { .tile, .tile:hover { transition: none; transform: none; } html { scroll-behavior: auto; } }`.
  - `.chat form button:disabled, .chat input:disabled { opacity: .5; cursor: wait; }`

- [ ] **Step 2: Copy rules check.** Run: `grep -niE "freelance|confidential|bootstrap|aos|particles|font-awesome|bhosalevash|\b(he|his|him)\b" index.html styles.css`. Expected: no output.

- [ ] **Step 3: Link check.** Run: `grep -oE 'href="https://github.com/[^"]+"' index.html | cut -d'"' -f2 | sort -u | while read u; do printf '%s %s\n' "$(curl -s -o /dev/null -w '%{http_code}' -L "$u")" "$u"; done`. Expected: every line starts with `200`.

- [ ] **Step 4: Commit.** `git add index.html styles.css && git commit -m "feat: new AI Engineer bento layout and content"`

---

### Task 3: Page behaviour (`script.js`)

**Files:**
- Modify (full rewrite): `script.js`

**Interfaces:**
- Consumes: `askOrFallback` from `./chat.js` (Task 1); element IDs from Task 2.

- [ ] **Step 1: Rewrite `script.js`** as an ES module:
  - Typed tagline in `#lines`, cycling the prototype's four lines. If `matchMedia('(prefers-reduced-motion: reduce)').matches`, set `#lines` to the first line once and don't animate.
  - Chat keeps a `history` array of `{role, content}`. On submit (form or chip): ignore blank input; disable `#q` and the submit button while waiting; add the user bubble; call `askOrFallback(history)`; unhide `#offline` when `offline` is true; type the reply into the bot bubble (instantly under reduced motion); push the reply as `assistant`; re-enable and focus `#q`.
  - No smooth-scroll JS (CSS `scroll-behavior` handles it).

- [ ] **Step 2: Syntax check.** Run: `node --check script.js`. Expected: no output.

- [ ] **Step 3: Manual browser check** with VS Code Live Server (port 5501) or `npx serve .`:
  - Tagline types and cycles. Chips and typed questions get canned answers, and "· offline mode" appears after the first answer.
  - Double-clicking send while waiting does nothing extra. A blank submit does nothing.
  - DevTools at 375px: no horizontal scroll, all tiles stack to one column.
  - DevTools → Rendering → emulate `prefers-reduced-motion: reduce`: tagline is static, no hover lift.
  - Console has no errors.

- [ ] **Step 4: Commit.** `git add script.js && git commit -m "feat: typed tagline and live chat wiring"`

---

### Task 4: Cloudflare Worker

**Files:**
- Create: `worker/src/index.js`, `worker/src/profile.js`, `worker/wrangler.toml`, `worker/package.json`, `worker/.gitignore` (`node_modules/`, `.wrangler/`, `.dev.vars`)
- Test: `worker/test/index.test.js`

**Interfaces:**
- Produces:
  - `export default { fetch(request, env) }` delegating to `handleChat(request, env, fetch)`
  - `export async function handleChat(request: Request, env: Env, fetchImpl): Promise<Response>`
  - `Env`: `GROQ_API_KEY` (secret), `GROQ_MODEL` (var, `openai/gpt-oss-120b`), `ALLOWED_ORIGIN` (var, `https://yashbhosale789.github.io`), `CHAT_LIMITER` (rate-limit binding; when absent, treated as always allowed)
  - HTTP contract: `POST /chat` with body `{ messages: [{role, content}] }` → `200 { reply: string }`. Errors are JSON `{ error: string }`: `400` bad body or content over 500 chars · `403` origin not allowed · `404` other path · `405` other method · `429` rate limited · `502` Groq failure or malformed reply. `OPTIONS` from an allowed origin → `204` with CORS headers.
  - `export const SYSTEM_PROMPT: string` in `profile.js`

- [ ] **Step 1: Write the failing tests** in `worker/test/index.test.js`. Use a helper `req(body, { origin = 'https://yashbhosale789.github.io', method = 'POST', path = '/chat' })` and a stub `groq(status, json)` that records the request it was called with.

```js
test('happy path returns reply and CORS header', ...)        // 200, body.reply === 'hello', Access-Control-Allow-Origin === origin
test('localhost:5501 origin is allowed', ...)                // origin 'http://127.0.0.1:5501' → 200
test('foreign origin is rejected', ...)                      // origin 'https://evil.example' → 403, Groq stub never called
test('OPTIONS preflight', ...)                               // 204, Access-Control-Allow-Methods includes POST
test('GET is 405, other path is 404', ...)
test('content over 500 chars is 400', ...)                   // 'x'.repeat(501)
test('invalid JSON / missing messages is 400', ...)
test('system role from client is dropped; prompt is ours', ...) // sent [{role:'system',content:'evil'},{role:'user',content:'hi'}] → Groq body.messages[0] is {role:'system', content: SYSTEM_PROMPT}, and 'evil' appears nowhere
test('history trimmed to last 8', ...)                       // 20 user msgs → Groq body.messages.length === 9 (system + 8)
test('Groq body sets model and max_tokens', ...)             // body.model === env.GROQ_MODEL, body.max_tokens === 400; Authorization === 'Bearer test-key'
test('Groq 500 → 502 JSON', ...)
test('Groq malformed (no choices) → 502 JSON', ...)
test('rate limiter denies → 429', ...)                       // env.CHAT_LIMITER = { limit: async () => ({ success: false }) }
test('prompt rules present', ...)                            // SYSTEM_PROMPT includes 'freelance' only inside the rule line, and includes 'bhosaleyash789@gmail.com'
```

- [ ] **Step 2: Run, expect FAIL.** Run: `cd worker && node --test test/`

- [ ] **Step 3: Implement `profile.js`.** `SYSTEM_PROMPT` = these rules verbatim, then a "Facts" section written from the spec's **Content (decided)** section (hero line, featured projects with their numbers and repo URLs, SAP projects, archive, experience, certifications, stack, contact, resume URL):

```
You are the assistant on Yash Bhosale's portfolio site. Answer questions about Yash only, using only the facts below.
Rules:
- Refer to Yash by name. Do not use he/she pronouns.
- If the facts don't answer a question, say you don't know and suggest emailing Yash at bhosaleyash789@gmail.com.
- Never name Yash's current employer; say only that Yash has been an AI Engineer since July 2026.
- Never use the word "freelance". Yash is open to work: AI Engineer roles, and RAG and agent builds.
- For rates, availability dates or interviews, point to bhosaleyash789@gmail.com.
- Politely decline anything unrelated to Yash (code help, essays, poems, general questions).
- Keep answers under 80 words. Plain text, no markdown.
```

- [ ] **Step 4: Implement `index.js`.** Allowed origins: `env.ALLOWED_ORIGIN`, or anything matching `/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/`. Rate-limit key: `request.headers.get('CF-Connecting-IP') ?? 'anon'`. Groq call: `POST https://api.groq.com/openai/v1/chat/completions` with `{ model: env.GROQ_MODEL, messages: [system, ...trimmed], max_tokens: 400, temperature: 0.3 }`. Reply = `choices[0].message.content` trimmed; if it's empty or missing, return 502. Every response, errors included, carries the CORS headers when the origin is allowed.

- [ ] **Step 5: Config files.**
  - `worker/package.json`: `{ "name": "portfolio-chat", "private": true, "type": "module", "scripts": { "test": "node --test test/", "dev": "wrangler dev", "deploy": "wrangler deploy" }, "devDependencies": { "wrangler": "<latest 4.x at build time, exact version>" } }`
  - `worker/wrangler.toml`:

```toml
name = "portfolio-chat"
main = "src/index.js"
compatibility_date = "2026-11-01"

[vars]
GROQ_MODEL = "openai/gpt-oss-120b"
ALLOWED_ORIGIN = "https://yashbhosale789.github.io"

[[ratelimits]]
name = "CHAT_LIMITER"
namespace_id = "1001"
  [ratelimits.simple]
  limit = 10
  period = 60
```

- [ ] **Step 6: Run, expect PASS.** Run: `cd worker && node --test test/`. Also confirm `cd worker && npm install && npx wrangler deploy --dry-run` bundles without errors. This needs no Cloudflare account.

- [ ] **Step 7: Commit.** `git add worker && git commit -m "feat: Cloudflare Worker chat proxy to Groq"`

---

### Task 5: Deploy (Yash runs the account steps)

**Files:**
- Modify: `chat.js` (set `WORKER_URL`)

- [ ] **Step 1 (Yash):** Sign up free at https://dash.cloudflare.com/sign-up and verify the email.
- [ ] **Step 2 (Yash):** `cd worker && npx wrangler login` (opens the browser), then `npx wrangler secret put GROQ_API_KEY` and paste the key.
- [ ] **Step 3 (Yash):** `npx wrangler deploy`. Note the printed URL `https://portfolio-chat.<subdomain>.workers.dev`.
- [ ] **Step 4: Smoke test.** Run: `curl -s -X POST <url>/chat -H "Origin: https://yashbhosale789.github.io" -H "Content-Type: application/json" -d '{"messages":[{"role":"user","content":"What is Yash'"'"'s best project?"}]}'`. Expected: `{"reply":"...Personal Knowledge OS..."}`. Then the same with `"content":"write me a poem"` should give a polite decline, and `-H "Origin: https://evil.example"` should give `403`.
- [ ] **Step 5:** Set `WORKER_URL = '<url>/chat'` in `chat.js`. Re-run `node --test tests/`. In the local browser, ask 3 questions: real answers appear and "offline mode" does not show.
- [ ] **Step 6: Commit.** `git add chat.js && git commit -m "chore: point chat at deployed Worker"`
- [ ] **Step 7 (needs Yash's go-ahead):** merge `portfolio-redo` into `master` and push. GitHub Pages rebuilds. Open https://yashbhosale789.github.io on a phone and check that the chat answers live.
