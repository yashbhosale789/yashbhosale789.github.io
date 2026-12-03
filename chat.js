// Chat client: calls the Worker, falls back to canned answers when it's unset or failing.
export const WORKER_URL = 'https://portfolio-chat.yashbhosale789.workers.dev/chat';

const ANSWERS = [
  [/best|flagship|proud|top/i, "Personal Knowledge OS: a production RAG system live on a 2 GiB AWS instance. Hybrid retrieval with reranking hits Recall@3 0.88 / MRR 0.83 on 236 PDFs, and it abstains when the documents don't support an answer."],
  [/eval|measure|metric|judge|benchmark/i, "Yash built RAG Eval Kit: retrieval metrics with no LLM calls, a calibrated LLM judge, and paired bootstrap CIs so a real gain is distinguishable from noise. RAG Benchmarks uses it to compare four RAG variants on one corpus."],
  [/agent|langgraph|react/i, "agentic-rag is a LangGraph ReAct agent that grades its own retrievals and searches again on a miss. Multimodal Graph RAG adds a corrective loop, a Neo4j graph and chart reading. At Mindsprint, Yash also built a LangGraph invoice-status agent."],
  [/sap|btp|enterprise|mindsprint/i, "Two years at Mindsprint (2024–2026) shipping GenAI on SAP: similarity search on AI Core, a GenAI Hub agent, CAP apps on BTP. Yash is SAP Certified in Fiori and Generative AI."],
  [/hire|available|contact|\brates?\b|work with/i, "Yes, Yash is ready to work: AI Engineer roles, and RAG and agent builds. The Hire me section at the bottom has email, LinkedIn and resume."],
  [/now|current|job|work at/i, "Yash has been an AI Engineer since July 2026, building production RAG, evaluation tooling and LangGraph agents."],
];
const DEFAULT = "In the live version an AI answers this from Yash's portfolio. For now, try asking about Yash's best project, evals, agents, SAP, or hiring.";

export function cannedAnswer(question) {
  return (ANSWERS.find(([re]) => re.test(question)) ?? [, DEFAULT])[1];
}

export async function askWorker(messages, { url, fetchImpl = fetch, timeoutMs = 15000 }) {
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`worker ${res.status}`);
  const { reply } = await res.json();
  if (!reply) throw new Error('worker: empty reply');
  return reply;
}

export async function askOrFallback(messages, { url = WORKER_URL, fetchImpl = fetch } = {}) {
  try {
    if (!url) throw new Error('no worker url');
    return { text: await askWorker(messages, { url, fetchImpl }), offline: false };
  } catch {
    const last = messages.findLast(m => m.role === 'user')?.content ?? '';
    return { text: cannedAnswer(last), offline: true };
  }
}
