// The AI brain: one function, three interchangeable providers, with retries and model fallback.
//
// Time is the scarce resource in a live demo, so every call runs under ONE total budget
// (LLM_BUDGET_MS) shared by all attempts, and each attempt has its own cap (LLM_TIMEOUT_MS).
// Retries and model fallback are for server-side trouble (overload 5xx, quota 429, wrong model name 404).
// A timeout is NOT that: the same path will be just as slow on the next try, so we stop at once.
import { getLlm, PROVIDER_LABELS } from './settings.js';
import { buildSystemPrompt, buildUserMessage } from './prompt.js';
import { sanitize } from './schema.js';
import { callAnthropic } from './providers/anthropic.js';
import { callGemini, listGeminiModels, pickGeminiModels } from './providers/gemini.js';
import { callOpenAI } from './providers/openai.js';

const CALLERS = { anthropic: callAnthropic, gemini: callGemini, openai: callOpenAI };

// Backup models tried if the main one is overloaded (503), out of quota (429) or not found (404).
const FALLBACK_MODELS = {
  gemini: ['gemini-2.5-flash', 'gemini-2.5-flash-lite'],
  anthropic: [],
  openai: [],
};

const RETRY_DELAY_MS = Number(process.env.LLM_RETRY_DELAY_MS ?? 500);
const ATTEMPT_TIMEOUT_MS = Number(process.env.LLM_TIMEOUT_MS ?? 6000); // one request
const TOTAL_BUDGET_MS = Number(process.env.LLM_BUDGET_MS ?? 8000);     // everything, retries included
const MIN_ATTEMPT_MS = 1000; // not worth starting a new request with less than this left

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isTimeout = (e) => e?.name === 'TimeoutError' || e?.name === 'AbortError';
const isNetwork = (e) => e instanceof TypeError; // fetch failed before any HTTP answer

const seconds = (ms) => Math.max(1, Math.round(ms / 1000));

// The code cannot tell "slow model" from "request never arrived", so the message says so honestly.
function timeoutError(llm, waitedMs) {
  const label = PROVIDER_LABELS[llm.provider] || llm.provider;
  return Object.assign(
    new Error(`${label} gave no answer in ${seconds(waitedMs)} s (a slow network or a slow model; try another network)`),
    { transient: true, timedOut: true },
  );
}

function networkError(llm, err) {
  const label = PROVIDER_LABELS[llm.provider] || llm.provider;
  const why = err.cause?.code || err.cause?.message || err.message;
  return Object.assign(new Error(`${label}: could not reach the API (${why})`), { transient: true, networkError: true });
}

/**
 * Turn a spoken sentence into structured actions + a spoken reply.
 * Returns null when no LLM is configured. Throws a readable Error if every attempt fails.
 * Error.transient = true when the failure is temporary (overload, quota, timeout, network).
 * `llm` can be passed to test a key before saving it.
 */
export async function extractIntent(text, ctx, snapshot, llm = getLlm()) {
  if (!llm) return null;
  const started = Date.now();
  const deadline = started + TOTAL_BUDGET_MS;
  const system = buildSystemPrompt(ctx);
  const user = buildUserMessage(text, snapshot);

  const plan = [
    { model: llm.model, attempts: 2 },
    ...(FALLBACK_MODELS[llm.provider] || []).filter((m) => m !== llm.model).map((model) => ({ model, attempts: 1 })),
  ];
  const tried = new Set();
  let lastError;

  // Time left for one more request, capped per attempt. Throws when the budget is spent.
  // If an earlier attempt already failed with a real error (say a 503), that is the better thing to report.
  const attemptMs = () => {
    const left = deadline - Date.now();
    if (left < MIN_ATTEMPT_MS) throw lastError ?? timeoutError(llm, Date.now() - started);
    return Math.min(ATTEMPT_TIMEOUT_MS, left);
  };

  // Try each model in the plan. Returns a result, or null if every model failed softly.
  async function run(models) {
    for (const { model, attempts } of models) {
      tried.add(model);
      for (let i = 0; i < attempts; i++) {
        const ms = attemptMs(); // throws when the total budget is spent
        try {
          const raw = await CALLERS[llm.provider]({ apiKey: llm.apiKey, model, system, user, signal: AbortSignal.timeout(ms) });
          return { parsed: sanitize(raw), provider: llm.provider, model, latencyMs: Date.now() - started };
        } catch (err) {
          lastError = err;
          if (isTimeout(err)) throw timeoutError(llm, Date.now() - started); // no retry, no other model
          if (err.status === 401 || err.status === 403 || err.status === 400) throw err; // retrying won't help
          if (err.status === 404 || err.status === 429) break;    // try the next model
          if (isNetwork(err)) {
            // A dropped connection may work on a second try, but another model name won't help.
            if (i < attempts - 1 && deadline - Date.now() > MIN_ATTEMPT_MS) { await sleep(RETRY_DELAY_MS); continue; }
            throw networkError(llm, err);
          }
          if (!(err.status >= 500)) throw err;                    // unknown failure: do not hide it
          if (i < attempts - 1) await sleep(RETRY_DELAY_MS);
        }
      }
    }
    return null;
  }

  let result = await run(plan);

  // Every known name was "not found": ask Google which models this key can really use.
  if (!result && llm.provider === 'gemini' && lastError?.status === 404) {
    let names;
    try {
      names = await listGeminiModels({ apiKey: llm.apiKey, signal: AbortSignal.timeout(attemptMs()) });
    } catch (err) {
      if (isTimeout(err)) throw timeoutError(llm, Date.now() - started);
      if (isNetwork(err)) throw networkError(llm, err);
      throw err;
    }
    const available = pickGeminiModels(names);
    const fresh = available.filter((m) => !tried.has(m)).map((model) => ({ model, attempts: 1 }));
    if (!fresh.length) {
      throw Object.assign(new Error('Gemini: no usable Flash model is available for this key. Set GEMINI_MODEL in server/.env to a model listed in AI Studio.'), { status: 404 });
    }
    result = await run(fresh);
  }
  if (result) return result;
  throw lastError;
}
