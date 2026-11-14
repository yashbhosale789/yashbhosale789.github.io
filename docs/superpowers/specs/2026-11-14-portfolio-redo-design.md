# Portfolio redo: design

Date: 2026-11-14 · Reference prototype: [`2026-11-14-portfolio-prototype.html`](2026-11-14-portfolio-prototype.html) (open it in a browser; it is the visual and content source of truth)

## Intent

Yash is job hunting for **AI Engineer** roles and taking on RAG and agent builds. The current site (July 2025) presents Yash as an "SAP Full Stack Developer", uses a stock Bootstrap look, and is out of date. The new site must make a recruiter or client think "this person builds real AI systems" within seconds, and it should look distinctive ("really very cool").

## Goals

- Position as **AI Engineer first, SAP as an edge**: SAP AI Core / GenAI Hub work is proof of shipping AI in enterprises.
- Feature the recent RAG work (the same four repos pinned on GitHub), with real numbers from their READMEs.
- An **"Ask my portfolio" chat** that is a real LLM, answering questions about Yash.
- Work well on a phone (recruiters open links from LinkedIn on mobile).

## Non-goals

- Light theme, blog, analytics, CMS, multiple pages.
- The "agent trace" design (direction A): kept in reserve; not built now.
- Putting Yash's personal documents into the Personal Knowledge OS RAG project.

## Anti-goals (fail even if it works)

- The word **"freelance"** anywhere: page, meta tags, or chat answers. Use "Open to work" / "ready to work".
- Naming the current employer in any form, including "Confidential company".
- Invented metrics. Every number must come from a repo README.
- A chat that can be used as a free general-purpose LLM proxy, or that leaks the API key.

## Content (decided)

Exactly as in the prototype. Key facts:

- **Hero:** "AI Engineer · Bangalore · Open to work"; lede "I build retrieval and agent systems that hold up outside a demo, and I measure them before I tune them."; rotating typed lines from the GitHub profile ("RAG systems that cite their sources, or abstain", "Measured, not claimed: evals before opinions", ...). CTAs: See the work · Try my live RAG (https://yash-pkb-rag.duckdns.org) · Hire me.
- **Featured work:** Personal Knowledge OS (Recall@3 0.88, MRR 0.83, 236 PDFs, 2 GiB EC2, live), rag-eval-kit, multimodal-rag, rag-benchmarks (Naive 0.655 → Advanced 0.742 → Production 0.876 Recall@3). Each tile links to its repo.
- **Enterprise AI on SAP:** Similarity-Search, CSR-Agent, CAPM-RAG, Github-SOP-Agent-Advanced. **Archive:** Automatic-Number-Plate-Detection, Time-Series-Forecasting-Enhanced, Jarvis-An-Advanced-AI-ChatBot.
- **Experience:** AI Engineer, Jul 2026 – now (no company; bullets = the RAG work above) · Junior Consultant, Mindsprint, Jun 2024 – Jul 2026 (no ECC → S/4HANA line) · Team Head, CodeChamps (student tech club at SRM), Oct 2020 – May 2024 · B.Tech IT, SRM University, Chennai, 2020 – 2024 · Certifications as their own row (SAP Fiori Application Developer, SAP Generative AI Developer, Generative AI 101 – Udemy, Machine Learning – Coursera). SRM did not issue the SAP certs.
- **Stack:** four grouped pill tiles, no percentage bars.
- **Contact:** bhosaleyash789@gmail.com (the old site's `bhosalevash789` was a typo), LinkedIn, GitHub, Resume. © 2026.
- **Left out on purpose:** `adaptive-planview-agent` (may relate to current confidential work).

## Approaches considered (chat backend)

| | Approach | Trade-off |
|---|---|---|
| 1 | Public endpoint on the existing Personal Knowledge OS (EC2) with a portfolio corpus | Strongest proof of skill; **rejected by Yash**: no personal documents in that project |
| **2 ✓** | **Cloudflare Worker → Groq**, profile facts in the system prompt | Simple, free tier, independent of EC2; a generic chatbot rather than Yash's own RAG |
| 3 | Canned answers only | No backend, but a fake AI chat on an AI engineer's site looks worse than none |

**Chosen: 2.** The site itself stays plain HTML/CSS/JS on GitHub Pages; a framework or build step adds upkeep for a one-page, one-editor site.

## How it's built (decided)

**Site** (`index.html`, `styles.css`, `script.js`, rewritten):
- Drop Bootstrap, AOS, particles.js, Font Awesome and the 7 unused project modals. No new front-end dependencies.
- Dark bento-grid look per the prototype: CSS custom properties on `:root`, CSS grid that collapses to one column under ~860px, glow on hover.
- Chat UI calls the Worker. If the Worker fails (network, rate limit, 5xx), it falls back to the prototype's keyword answers and says so subtly ("offline mode").

**Worker** (in this repo under `worker/`, deployed with `wrangler`):
- `POST /chat` with `{ messages: [{role, content}] }`; returns the Groq reply (streaming preferred).
- System prompt = a profile file in `worker/` holding the site's facts plus the anti-goal rules: answer only about Yash, referring to Yash by name (no gendered pronouns unless Yash sets them); never name the employer; never say "freelance"; for hiring or rates, point to email; say "I don't know" rather than invent.
- Guards: CORS allowed only for `https://yashbhosale789.github.io` (plus localhost for dev); per-IP rate limit; cap message length, history length and `max_tokens`.
- `GROQ_API_KEY` stored as a Wrangler secret, never in the repo. Model name in `wrangler.toml` vars.

## Left to the builder

- Groq model (default: the one Personal Knowledge OS already uses, `openai/gpt-oss-120b`; drop to a smaller one if latency is poor), exact rate-limit numbers, streaming vs. single response.
- Favicon (a simple inline SVG monogram), `<meta>` description and Open Graph tags (text; image optional).
- `prefers-reduced-motion`: stop the typed-line loop and hover lift.
- Whether `script.js` keeps the smooth-scroll handler (CSS `scroll-behavior` already covers it; the old handler throws on `href="#"`).

## Decided after review

1. **Resume:** keep a "Resume" button in the contact/hire area using the existing Drive link (`https://drive.google.com/uc?export=download&id=1A-ObeTgT-4h-WNXKWDpQvekV2gcbJ2Ub`). Yash will update the file behind it.
2. **Accounts:** Yash has a Groq API key but **no Cloudflare account yet**. The plan must include the free signup, `wrangler login`, setting the secret and deploying, as steps Yash runs. Until the Worker is deployed, the site works with the canned-answer fallback.

## Verification

- Open the site locally and at a phone width (375px): all sections render, no horizontal scroll, every repo link resolves.
- `grep -i freelance` and `grep -i confidential` over the site and `worker/` return nothing user-visible.
- Chat: answers a question about the best project with real facts; refuses an off-topic request ("write me a poem"); falls back to canned answers when the Worker URL is unreachable; a request from another origin is rejected by CORS.
- Deployed: GitHub Pages serves the new page at https://yashbhosale789.github.io.
